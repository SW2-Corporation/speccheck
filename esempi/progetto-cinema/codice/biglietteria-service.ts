// BiglietteriaService di design.md: acquisto e annullamento dei biglietti.

import { randomUUID } from "node:crypto";
import type { PaymentGatewayAdapter, SmsNotificationAdapter } from "./adattatori.ts";
import type { AuthService } from "./auth-service.ts";
import type { Biglietto } from "./modello.ts";
import type { ProiezioniService } from "./proiezioni-service.ts";

/** Ore prima dell'inizio della proiezione entro cui si può annullare un biglietto (spec.md). */
export const ORE_ANNULLAMENTO = 2;

export interface Dipendenze {
  readonly auth: AuthService;
  readonly proiezioni: ProiezioniService;
  readonly pagamenti: PaymentGatewayAdapter;
  readonly sms: SmsNotificationAdapter;
}

export class BiglietteriaService {
  readonly #dipendenze: Dipendenze;
  readonly #biglietti: Biglietto[];
  /** Poltrone bloccate da un acquisto in corso, come proiezione/poltrona (design.md, BiglietteriaService). */
  readonly #bloccate = new Set<string>();

  constructor(dipendenze: Dipendenze, biglietti: Biglietto[]) {
    this.#dipendenze = dipendenze;
    this.#biglietti = biglietti;
  }

  // @req RF-3
  /** Prezzo base del biglietto per una poltrona libera e non bloccata da un altro acquisto. */
  prezzoBase(proiezioneId: string, poltrona: string): number {
    if (this.#bloccate.has(`${proiezioneId}/${poltrona}`) || !this.#dipendenze.proiezioni.poltronaLibera(proiezioneId, poltrona)) {
      throw new Error("La poltrona non è disponibile");
    }
    return this.#dipendenze.proiezioni.proiezione(proiezioneId).prezzoBase;
  }

  // @req RF-4
  /**
   * Blocca la poltrona, addebita il prezzo base, registra il biglietto e invia il codice via SMS.
   * Il blocco precede l'addebito: due acquisti insieme della stessa poltrona non riescono entrambi.
   */
  async acquista(token: string, proiezioneId: string, poltrona: string): Promise<Biglietto> {
    const { auth, pagamenti, sms } = this.#dipendenze;
    const sessione = auth.sessioneAttiva(token);
    const importo = this.prezzoBase(proiezioneId, poltrona);
    const chiave = `${proiezioneId}/${poltrona}`;
    this.#bloccate.add(chiave);
    let biglietto: Biglietto;
    try {
      if (!(await pagamenti.addebita(sessione.spettatoreId, importo))) {
        throw new Error("Il pagamento non è riuscito");
      }
      biglietto = {
        codice: randomUUID(),
        spettatoreId: sessione.spettatoreId,
        proiezioneId,
        poltrona,
        importo,
        stato: "valido",
      };
      this.#biglietti.push(biglietto);
    } finally {
      // registrato il biglietto, la poltrona resta occupata; con il pagamento rifiutato torna libera
      this.#bloccate.delete(chiave);
    }
    await sms.inviaCodice(auth.spettatore(sessione.spettatoreId).telefono, biglietto.codice);
    return biglietto;
  }

  // @req RF-5
  /** Annulla un biglietto fino a ORE_ANNULLAMENTO ore prima della proiezione e chiede lo storno. */
  async annulla(token: string, codice: string, ora: Date): Promise<void> {
    const sessione = this.#dipendenze.auth.sessioneAttiva(token);
    const biglietto = this.#biglietti.find((b) => b.codice === codice && b.spettatoreId === sessione.spettatoreId);
    if (biglietto === undefined || biglietto.stato !== "valido") throw new Error("Biglietto non annullabile");
    const inizio = this.#dipendenze.proiezioni.proiezione(biglietto.proiezioneId).inizio;
    if (inizio.getTime() - ora.getTime() < ORE_ANNULLAMENTO * 60 * 60 * 1000) {
      throw new Error(`Annullamento possibile fino a ${ORE_ANNULLAMENTO} ore prima della proiezione`);
    }
    biglietto.stato = "annullato";
    await this.#dipendenze.pagamenti.storna(sessione.spettatoreId, biglietto.importo);
  }
}

// BiglietteriaService di design.md: acquisto e annullamento dei biglietti.
// Il codice segue il change gestione-biglietteria, non i casi d'uso: ne riproduce le discrepanze note
// (codice inviato via SMS, nessun codice sconto, annullamento senza caso d'uso). Vedi ../discrepanze.md.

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

  constructor(dipendenze: Dipendenze, biglietti: Biglietto[]) {
    this.#dipendenze = dipendenze;
    this.#biglietti = biglietti;
  }

  /** Prezzo base del biglietto per una poltrona libera. */
  prezzoBase(proiezioneId: string, poltrona: string): number {
    if (!this.#dipendenze.proiezioni.poltronaLibera(proiezioneId, poltrona)) {
      throw new Error("La poltrona non è disponibile");
    }
    return this.#dipendenze.proiezioni.proiezione(proiezioneId).prezzoBase;
  }

  /** Addebita il prezzo base, registra il biglietto e invia il codice via SMS. */
  async acquista(token: string, proiezioneId: string, poltrona: string): Promise<Biglietto> {
    const { auth, pagamenti, sms } = this.#dipendenze;
    const sessione = auth.sessioneAttiva(token);
    const importo = this.prezzoBase(proiezioneId, poltrona);
    if (!(await pagamenti.addebita(sessione.spettatoreId, importo))) {
      throw new Error("Il pagamento non è riuscito");
    }
    const biglietto: Biglietto = {
      codice: randomUUID(),
      spettatoreId: sessione.spettatoreId,
      proiezioneId,
      poltrona,
      importo,
      stato: "valido",
    };
    this.#biglietti.push(biglietto);
    await sms.inviaCodice(auth.spettatore(sessione.spettatoreId).telefono, biglietto.codice);
    return biglietto;
  }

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

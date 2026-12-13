// Memoria della Verifica di un change tra i due tool (decisione 04): per ogni cartella del progetto e change ricorda la
// preparazione, cioè le richieste (anche quelle non partite per RF-58) e le segnalazioni della lettura, i giudizi
// accettati, i giudizi non ottenuti con il motivo (RF-57) e le risposte contate per caso d'uso (RF-56). Solo memoria:
// se OpenCode si riavvia tra i due tool, o lo stesso change si prepara di nuovo, la verifica riparte da zero.

import type { Giudizio, LetturaPronta } from "./confronto.ts";

/** Verifica di un change preparata e non ancora registrata. */
export interface VerificaInCorso {
  readonly lettura: LetturaPronta;
  readonly accettati: Map<string, Giudizio>;
  /** Motivo del giudizio non ottenuto, per caso d'uso (RF-57). */
  readonly nonOttenuti: Map<string, string>;
  readonly tentativi: Map<string, number>;
}

export class MemoriaVerifiche {
  readonly #inCorso = new Map<string, VerificaInCorso>();

  /** Ricorda la preparazione del change nel progetto; sostituisce quella in corso, che riparte da zero. */
  ricorda(progetto: string, lettura: LetturaPronta): void {
    this.#inCorso.set(chiave(progetto, lettura.change), {
      lettura,
      accettati: new Map(),
      nonOttenuti: new Map(),
      tentativi: new Map(),
    });
  }

  /** Verifica in corso del change nel progetto, o `undefined` se non è stato preparato. */
  verifica(progetto: string, change: string): VerificaInCorso | undefined {
    return this.#inCorso.get(chiave(progetto, change));
  }

  /** Numero della risposta appena ricevuta per il caso d'uso (1 la prima), o `undefined` senza la sua richiesta. */
  nuovoTentativo(progetto: string, change: string, casoDUso: string): number | undefined {
    const verifica = this.verifica(progetto, change);
    if (!verifica?.lettura.richieste.some((r) => r.casoDUso === casoDUso)) return undefined;
    const numero = (verifica.tentativi.get(casoDUso) ?? 0) + 1;
    verifica.tentativi.set(casoDUso, numero);
    return numero;
  }

  /** Dimentica il change del progetto, dopo che la verifica è registrata. */
  dimentica(progetto: string, change: string): void {
    this.#inCorso.delete(chiave(progetto, change));
  }
}

function chiave(progetto: string, change: string): string {
  return JSON.stringify([progetto, change]);
}

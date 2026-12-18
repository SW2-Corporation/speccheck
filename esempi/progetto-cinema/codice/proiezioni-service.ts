// ProiezioniService di design.md: proiezioni programmate e poltrone libere.

import type { AuthService } from "./auth-service.ts";
import type { Biglietto, Proiezione } from "./modello.ts";

export interface ProiezioneDisponibile {
  readonly proiezione: Proiezione;
  readonly poltroneLibere: number;
}

export class ProiezioniService {
  readonly #auth: AuthService;
  readonly #proiezioni: readonly Proiezione[];
  readonly #biglietti: () => readonly Biglietto[];

  constructor(auth: AuthService, proiezioni: readonly Proiezione[], biglietti: () => readonly Biglietto[]) {
    this.#auth = auth;
    this.#proiezioni = proiezioni;
    this.#biglietti = biglietti;
  }

  proiezione(id: string): Proiezione {
    const proiezione = this.#proiezioni.find((p) => p.id === id);
    if (proiezione === undefined) throw new Error(`Proiezione ${id} inesistente`);
    return proiezione;
  }

  poltronaLibera(proiezioneId: string, poltrona: string): boolean {
    return (
      this.proiezione(proiezioneId).poltrone.includes(poltrona) &&
      !this.#biglietti().some((b) => b.stato === "valido" && b.proiezioneId === proiezioneId && b.poltrona === poltrona)
    );
  }

  // @req RF-2
  /** Proiezioni non ancora iniziate, con il numero di poltrone libere. Solo per lo Spettatore autenticato (spec.md). */
  elenca(token: string, ora: Date): ProiezioneDisponibile[] {
    this.#auth.sessioneAttiva(token);
    return this.#proiezioni
      .filter((p) => p.inizio > ora)
      .map((proiezione) => ({
        proiezione,
        poltroneLibere: proiezione.poltrone.filter((poltrona) => this.poltronaLibera(proiezione.id, poltrona)).length,
      }));
  }
}

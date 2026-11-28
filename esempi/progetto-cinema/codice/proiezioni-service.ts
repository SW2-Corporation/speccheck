// ProiezioniService di design.md: proiezioni programmate e poltrone libere.

import type { Biglietto, Proiezione } from "./modello.ts";

export interface ProiezioneDisponibile {
  readonly proiezione: Proiezione;
  readonly poltroneLibere: number;
}

export class ProiezioniService {
  readonly #proiezioni: readonly Proiezione[];
  readonly #biglietti: () => readonly Biglietto[];

  constructor(proiezioni: readonly Proiezione[], biglietti: () => readonly Biglietto[]) {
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

  /** Proiezioni non ancora iniziate, con il numero di poltrone libere. */
  elenca(ora: Date): ProiezioneDisponibile[] {
    return this.#proiezioni
      .filter((p) => p.inizio > ora)
      .map((proiezione) => ({
        proiezione,
        poltroneLibere: proiezione.poltrone.filter((poltrona) => this.poltronaLibera(proiezione.id, poltrona)).length,
      }));
  }
}

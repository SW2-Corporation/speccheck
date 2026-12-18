// AuthService di design.md: verifica email e hash della password ed emette il token di sessione.

import { createHash, randomUUID } from "node:crypto";
import type { Sessione, Spettatore } from "./modello.ts";

export function hashPassword(password: string): string {
  return createHash("sha256").update(password).digest("hex");
}

export class AuthService {
  readonly #spettatori: readonly Spettatore[];
  readonly #sessioni = new Map<string, Sessione>();

  constructor(spettatori: readonly Spettatore[]) {
    this.#spettatori = spettatori;
  }

  // @req RF-1
  /** Avvia una sessione solo se le credenziali corrispondono a un account registrato. */
  accedi(email: string, password: string): Sessione {
    const spettatore = this.#spettatori.find((s) => s.email === email && s.hashPassword === hashPassword(password));
    if (spettatore === undefined) throw new Error("Credenziali non valide");
    const sessione = { token: randomUUID(), spettatoreId: spettatore.id };
    this.#sessioni.set(sessione.token, sessione);
    return sessione;
  }

  sessioneAttiva(token: string): Sessione {
    const sessione = this.#sessioni.get(token);
    if (sessione === undefined) throw new Error("Sessione non attiva");
    return sessione;
  }

  spettatore(id: string): Spettatore {
    const spettatore = this.#spettatori.find((s) => s.id === id);
    if (spettatore === undefined) throw new Error(`Spettatore ${id} inesistente`);
    return spettatore;
  }
}

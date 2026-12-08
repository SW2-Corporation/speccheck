// Esito di un caso d'uso (RF-42) con la regola dell'assunzione A9, calcolato senza il modello (vincolo CV-3).
// Fa parte della Verifica di un change (decisione 04: «calcola esiti e discrepanze») e parte da un giudizio di
// rispondenza già accettato.

import type { ESITI_CASO_D_USO } from "./verifiche.ts";

export type EsitoCasoDUso = (typeof ESITI_CASO_D_USO)[number];

/** Esiti di un elemento delle specifiche collegato a un caso d'uso (RF-52). */
export const ESITI_ELEMENTO = ["coerente", "incoerente", "non pertinente", "non determinabile"] as const;
export type EsitoElementoCollegato = (typeof ESITI_ELEMENTO)[number];

/** Giudizio di rispondenza accettato: esito di ogni elemento collegato (RF-52) e passi o scenari non riportati (RF-53). */
export interface GiudizioRispondenza {
  readonly esitiElementi: readonly EsitoElementoCollegato[];
  readonly nonRiportati: readonly string[];
}

/**
 * Esito di un caso d'uso con la prima regola di A9 che vale (RF-42). `collegati` è il numero di elementi delle
 * specifiche collegati al caso d'uso; `giudizio` manca se il giudizio di rispondenza non è stato ottenuto
 * (RF-57, RF-58). Senza elementi collegati il giudizio non serve.
 */
export function esitoCasoDUso(collegati: number, giudizio?: GiudizioRispondenza): EsitoCasoDUso {
  // regole 1 e 2: il giudizio è necessario solo se ci sono elementi collegati
  if (collegati === 0) return "non coperto";
  if (!giudizio) return "non giudicato";
  const esiti = giudizio.esitiElementi;
  if (esiti.includes("incoerente")) return "incoerente";
  if (esiti.every((e) => e === "non pertinente")) return "non coperto";
  if (!esiti.includes("coerente")) return "non determinabile";
  if (giudizio.nonRiportati.length) return "parzialmente coperto";
  return "coperto";
}

// Segnalazioni della lettura degli ingressi nella verifica registrata. Fa parte della Verifica di un change
// (decisione 04): «Nel registro le discrepanze degli ingressi hanno gravità media. Errori, ingressi mancanti e change
// senza casi d'uso sono avvisi», come nella tabella delle segnalazioni dell'Analisi dei Requisiti (A16).
// Funzione pura: riceve il risultato della Lettura degli ingressi e dà le voci nel formato del Registro (decisione 02).

import type { TipoDiIngresso } from "./configurazione.ts";
import type { IngressiLettiCompleti } from "./ingressi.ts";
import type { Discrepanza } from "./verifiche.ts";

export interface SegnalazioniLettura {
  readonly discrepanze: readonly Discrepanza[];
  readonly avvisi: readonly string[];
}

/** Nome del tipo di ingresso nei messaggi, che sono in italiano (RV-16). */
const NOME_INGRESSO: Readonly<Record<TipoDiIngresso, string>> = {
  casiDUso: "casi d'uso",
  openspec: "OpenSpec",
  codice: "codice",
};

/**
 * Discrepanze (RF-31–RF-34, RF-131, RF-158, gravità media) e avvisi (RF-29, RF-30, RF-132) della lettura, nell'ordine in cui la
 * lettura li restituisce, quindi uguali a ogni verifica (RQ-1).
 */
export function segnalazioniLettura(
  ingressi: Pick<IngressiLettiCompleti, "discrepanze" | "errori" | "mancanti" | "avvisi">,
): SegnalazioniLettura {
  return {
    discrepanze: ingressi.discrepanze.map((d) => ({
      tipo: d.tipo,
      gravita: "media",
      descrizione: `${d.identificativi.join(", ")} (${d.posizioni.map((p) => `${p.file}:${p.riga}`).join(", ")})`,
    })),
    avvisi: [
      ...ingressi.errori.map((e) => `errore di lettura: ${e.file}:${e.riga}: ${e.motivo}`),
      ...ingressi.mancanti.map((m) => `ingresso mancante: ${m.file ?? NOME_INGRESSO[m.tipo]}`),
      ...ingressi.avvisi.map((a) => `${a.motivo}: ${a.change}`),
    ],
  };
}

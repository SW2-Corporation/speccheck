// Lettura degli ingressi (progettazione speccheck#12, decisione 04): le discrepanze degli ingressi si calcolano solo
// dopo aver letto tutti gli ingressi. Qui la parte che riguarda i requisiti: RF-31 per i requisiti e RF-34.

import type { Requisito } from "./specifiche.ts";

export type TipoDiscrepanzaIngressi = "identificativo duplicato" | "caso d'uso dichiarato inesistente";

export interface Posizione {
  readonly file: string;
  readonly riga: number;
}

/** Discrepanza degli ingressi: tipo, identificativi, file e righe (decisione 04, risultato della lettura). */
export interface DiscrepanzaIngressi {
  readonly tipo: TipoDiscrepanzaIngressi;
  readonly identificativi: readonly string[];
  readonly posizioni: readonly Posizione[];
}

export type RequisitoLetto = Pick<Requisito, "id" | "casiUso" | "change" | "file" | "riga">;

const posizione = (r: RequisitoLetto): Posizione => ({ file: r.file, riga: r.riga });

/**
 * Discrepanze degli ingressi sui requisiti, nell'ordine in cui i requisiti sono stati letti (RQ-1).
 * - RF-31: un identificativo usato da due requisiti delle specifiche principali, oppure dello stesso change.
 * - RF-34: un requisito che dichiara come origine un caso d'uso inesistente. Si calcola solo se i casi d'uso sono
 *   stati letti: senza (`casiDUso` assente) ogni caso d'uso dichiarato risulterebbe inesistente.
 */
export function discrepanzeDeiRequisiti(
  requisiti: readonly RequisitoLetto[],
  casiDUso?: ReadonlySet<string>,
): DiscrepanzaIngressi[] {
  const discrepanze: DiscrepanzaIngressi[] = [];
  const perIdentificativo = new Map<string, RequisitoLetto[]>();
  for (const r of requisiti) {
    const chiave = JSON.stringify([r.change ?? null, r.id]);
    perIdentificativo.set(chiave, [...(perIdentificativo.get(chiave) ?? []), r]);
  }
  for (const gruppo of perIdentificativo.values()) {
    if (gruppo.length > 1) {
      discrepanze.push({ tipo: "identificativo duplicato", identificativi: [gruppo[0]!.id], posizioni: gruppo.map(posizione) });
    }
  }
  if (casiDUso) {
    for (const r of requisiti) {
      for (const caso of new Set(r.casiUso)) {
        if (!casiDUso.has(caso)) {
          discrepanze.push({ tipo: "caso d'uso dichiarato inesistente", identificativi: [r.id, caso], posizioni: [posizione(r)] });
        }
      }
    }
  }
  return discrepanze;
}

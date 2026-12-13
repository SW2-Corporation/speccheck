// Lettura dei casi d'uso (decisione 04): per ogni file dei casi d'uso legge il diagramma, con diagrammi-casi-d-uso.ts,
// e il testo, con testo-casi-d-uso.ts, e li unisce per identificativo. Riceve i file dalla Lettura degli ingressi e non
// legge il disco. Il testo si analizza una volta sola, con il lettore del punto 1 della risposta del Progettista in
// docs#215: anche le richieste di giudizio usano quel testo («Lettore predefinito», punto 2, del 2026-12-11).
// Unione per identificativo (RF-23, docs#215 punti 1 e 3): leggiCasiDUsoUniti unisce i casi d'uso con lo stesso
// identificativo e lo stesso nome, a meno degli spazi (A3); con nomi diversi restano distinti e la discrepanza RF-31
// la calcola la Lettura degli ingressi.

import {
  leggiDiagrammi,
  type Attore,
  type DiagrammiLetti,
  type ErroreLettura,
  type FileCasiDUso,
  type Relazione,
} from "./diagrammi-casi-d-uso.ts";
import { leggiTesti, type TestiLetti, type TestoCasoDUso } from "./testo-casi-d-uso.ts";

/** Ordina per identificativo numerico (UC2 prima di UC10); a parità, per file. */
export function ordinaCasiDUso<T extends { readonly id: string; readonly file: string }>(casi: readonly T[]): T[] {
  return [...casi].sort((a, b) => confrontaIdentificativi(a.id, b.id) || confronta(a.file, b.file));
}

function confrontaIdentificativi(a: string, b: string): number {
  const numeriA = a.slice(2).split(".").map(Number);
  const numeriB = b.slice(2).split(".").map(Number);
  for (let i = 0; i < Math.max(numeriA.length, numeriB.length); i++) {
    const differenza = (numeriA[i] ?? -1) - (numeriB[i] ?? -1);
    if (differenza !== 0) return differenza;
  }
  return 0;
}

// --- Unione per identificativo (RF-23) ---

/** Occorrenza di un caso d'uso in un diagramma: file, riga della dichiarazione e nome dell'etichetta. */
export interface OccorrenzaNelDiagramma {
  readonly file: string;
  readonly riga: number;
  readonly nome: string;
}

/** Caso d'uso dei diagrammi unito per identificativo e nome (RF-23), con le occorrenze in ordine di file e riga. */
export interface CasoDUsoUnito {
  readonly id: string;
  readonly nome: string;
  readonly occorrenze: readonly OccorrenzaNelDiagramma[];
}

/** Casi d'uso uniti per identificativo (punto 1 della risposta del Progettista in docs#215). */
export interface CasiDUsoUniti {
  readonly attori: readonly Attore[];
  readonly casiDUso: readonly CasoDUsoUnito[];
  readonly relazioni: readonly Relazione[];
  /** Testo dei casi d'uso, uno per file. */
  readonly testi: readonly TestoCasoDUso[];
  readonly errori: readonly ErroreLettura[];
}

/** Legge diagrammi e testo dei file dei casi d'uso, dati in ordine di percorso, e li unisce. */
export async function leggiCasiDUsoUniti(files: readonly FileCasiDUso[]): Promise<CasiDUsoUniti> {
  return unisciCasiDUso(await leggiDiagrammi(files), leggiTesti(files));
}

/** Confronto per codice dei caratteri, lo stesso di `sort()` senza argomenti: non dipende dalla lingua del sistema (RQ-1). */
export function confronta(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Ordine di file e riga (RQ-1). */
export function confrontaPosizioni(a: { file: string; riga: number }, b: { file: string; riga: number }): number {
  return confronta(a.file, b.file) || a.riga - b.riga;
}

/** Nomi uguali «a meno degli spazi»: ogni sequenza di spazi vale uno spazio, senza spazi in testa e in coda. */
export function normalizzaNome(nome: string): string {
  return nome.trim().replace(/\s+/g, " ");
}

/**
 * Unisce quello che hanno letto i due lettori. Un caso d'uso unito prende il nome dal titolo del testo con lo stesso
 * identificativo e lo stesso nome; senza testo, dalla prima occorrenza in ordine di file e riga. Un testo senza
 * occorrenze nei diagrammi resta solo tra i testi (RF-33 lo segnala la Lettura degli ingressi).
 */
export function unisciCasiDUso(diagrammi: DiagrammiLetti, { testi, errori }: TestiLetti): CasiDUsoUniti {
  const attori = new Map<string, Attore>();
  for (const attore of diagrammi.attori) if (!attori.has(attore.id)) attori.set(attore.id, attore);

  const gruppi = new Map<string, { id: string; nome: string; occorrenze: OccorrenzaNelDiagramma[] }>();
  for (const { id, nome, file, riga } of diagrammi.casiDUso) {
    const chiave = JSON.stringify([id, normalizzaNome(nome)]);
    const gruppo = gruppi.get(chiave) ?? { id, nome: normalizzaNome(nome), occorrenze: [] };
    gruppo.occorrenze.push({ file, riga, nome });
    gruppi.set(chiave, gruppo);
  }
  const testiInOrdine = [...testi].sort(confrontaPosizioni);
  const casiDUso = [...gruppi.values()]
    .map(({ id, nome, occorrenze }) => {
      occorrenze.sort(confrontaPosizioni);
      const testo = testiInOrdine.find((t) => t.id === id && normalizzaNome(t.nome) === nome);
      return { id, nome: testo?.nome ?? (occorrenze[0] as OccorrenzaNelDiagramma).nome, occorrenze };
    })
    .sort((a, b) => confrontaPosizioni(a.occorrenze[0] as OccorrenzaNelDiagramma, b.occorrenze[0] as OccorrenzaNelDiagramma));

  const relazioni = new Map<string, Relazione>();
  for (const r of diagrammi.relazioni) relazioni.set(JSON.stringify([r.tipo, r.da, r.a, r.file]), r);

  return {
    attori: [...attori.values()],
    casiDUso,
    relazioni: [...relazioni.values()],
    testi,
    errori: [...diagrammi.errori, ...errori].sort((a, b) => confrontaPosizioni(a, b) || confronta(a.motivo, b.motivo)),
  };
}

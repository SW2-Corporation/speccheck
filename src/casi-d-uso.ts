// Lettura dei casi d'uso (decisione 04): per ogni file dei casi d'uso legge il diagramma, con diagrammi-casi-d-uso.ts,
// e il testo, scritto secondo il modello dei casi d'uso. Riceve i file dalla Lettura degli ingressi e non legge il
// disco. È un lettore minimo, per la skill speccheck-confronto: del testo tiene identificativo, titolo, riga del titolo
// e testo intero. Voci, passi, scenari e unione per identificativo (docs#215, punti 1 e 3) sono fuori da questo modulo.

import { leggiDiagrammi, type FileCasiDUso } from "./diagrammi-casi-d-uso.ts";

export interface CasoDUso {
  /** Identificativo, per esempio "UC3" o "UC1.1". */
  readonly id: string;
  readonly titolo: string;
  /** Percorso del file, relativo alla radice del progetto verificato. */
  readonly file: string;
  /** Riga del titolo `# UCn Titolo` nel file. */
  readonly riga: number;
  /** Sezioni di secondo livello, dal titolo al contenuto, nell'ordine del file. */
  readonly sezioni: ReadonlyMap<string, string>;
  /** Testo completo del file, con gli a capo normalizzati. */
  readonly testo: string;
}

/** Un caso d'uso trovato in un diagramma, oppure il titolo del testo di un caso d'uso. */
export interface Occorrenza {
  readonly id: string;
  readonly file: string;
  readonly riga: number;
}

export interface ErroreLettura {
  readonly file: string;
  readonly riga: number;
  readonly motivo: string;
}

/** Risultato del lettore, con la forma che la Lettura degli ingressi si aspetta. */
export interface LetturaCasiDUso {
  readonly casiNeiDiagrammi: readonly Occorrenza[];
  readonly sezioniDiTesto: readonly Occorrenza[];
  readonly errori: readonly ErroreLettura[];
  /** Testo dei casi d'uso, in ordine di identificativo: serve alle richieste di giudizio. */
  readonly testi: readonly CasoDUso[];
}

const TITOLO = /^#[ \t]+(UC\d+(?:\.\d+)*)[ \t]+(.+?)[ \t]*$/;
const SEZIONE = /^##[ \t]+(.+?)[ \t]*$/gm;

/** Testo di un caso d'uso; `undefined` se il file non ha il titolo `# UCn Titolo`. */
export function analizzaCasoDUso(testoFile: string, file: string): CasoDUso | undefined {
  const righe = testoFile.replace(/\r\n?/g, "\n").split("\n");
  const indice = righe.findIndex((riga) => TITOLO.test(riga));
  if (indice < 0) return undefined;
  const [, id = "", titolo = ""] = TITOLO.exec(righe[indice]!) ?? [];
  const testo = righe.join("\n").trim();
  return { id, titolo, file, riga: indice + 1, sezioni: estraiSezioni(testo), testo };
}

function estraiSezioni(testo: string): Map<string, string> {
  const sezioni = new Map<string, string>();
  const titoli = [...testo.matchAll(SEZIONE)];
  titoli.forEach((corrente, i) => {
    const inizio = (corrente.index ?? 0) + corrente[0].length;
    const fine = titoli[i + 1]?.index ?? testo.length;
    sezioni.set(corrente[1] ?? "", testo.slice(inizio, fine).trim());
  });
  return sezioni;
}

/** Ordina per identificativo numerico (UC2 prima di UC10); a parità, per file. */
export function ordinaCasiDUso(casi: readonly CasoDUso[]): CasoDUso[] {
  return [...casi].sort((a, b) => confrontaIdentificativi(a.id, b.id) || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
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

/**
 * Lettore dei casi d'uso per la Lettura degli ingressi: diagrammi e testi dei file. Un file senza titolo `# UCn Titolo`
 * è un errore di lettura; i problemi tra diagrammi e testi (RF-31–RF-34) li calcola la Lettura degli ingressi.
 */
export async function leggiCasiDUso(documenti: readonly FileCasiDUso[]): Promise<LetturaCasiDUso> {
  const diagrammi = await leggiDiagrammi(documenti);
  const testi: CasoDUso[] = [];
  const errori: ErroreLettura[] = [...diagrammi.errori];
  for (const { file, testo } of documenti) {
    const caso = analizzaCasoDUso(testo, file);
    if (caso === undefined) errori.push({ file, riga: 1, motivo: "manca il titolo nella forma «# UCn Titolo»" });
    else testi.push(caso);
  }
  return {
    casiNeiDiagrammi: diagrammi.casiDUso.map(({ id, file, riga }) => ({ id, file, riga })),
    sezioniDiTesto: testi.map(({ id, file, riga }) => ({ id, file, riga })),
    errori,
    testi: ordinaCasiDUso(testi),
  };
}

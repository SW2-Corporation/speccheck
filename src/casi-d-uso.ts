// Lettura dei casi d'uso scritti secondo il modello della decisione VE-2026-11-17.3.
// Le funzioni ricevono il testo dei file: non leggono il disco e non dipendono da OpenCode.

export interface CasoDUso {
  /** Identificativo, per esempio "UC3" o "UC1.1". */
  readonly id: string;
  readonly titolo: string;
  /** Nome del file da cui viene il caso d'uso, per i messaggi. */
  readonly file: string;
  /** Sezioni di secondo livello, dal titolo al contenuto, nell'ordine del file. */
  readonly sezioni: ReadonlyMap<string, string>;
  /** Testo completo del file, con gli a capo normalizzati. */
  readonly testo: string;
}

const TITOLO = /^#[ \t]+(UC\d+(?:\.\d+)*)[ \t]+(.+?)[ \t]*$/m;
const SEZIONE = /^##[ \t]+(.+?)[ \t]*$/gm;

export function analizzaCasoDUso(testoFile: string, file: string): CasoDUso {
  const testo = testoFile.replace(/\r\n?/g, "\n").trim();
  const titolo = TITOLO.exec(testo);
  if (titolo === null) {
    throw new Error(`${file}: manca il titolo nella forma "# UCn Titolo"`);
  }
  const [, id = "", nome = ""] = titolo;
  return { id, titolo: nome, file, sezioni: estraiSezioni(testo), testo };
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

/** Ordina per identificativo numerico (UC2 prima di UC10) e rifiuta gli identificativi ripetuti. */
export function ordinaCasiDUso(casi: readonly CasoDUso[]): CasoDUso[] {
  const visti = new Map<string, string>();
  for (const caso of casi) {
    const altro = visti.get(caso.id);
    if (altro !== undefined) {
      throw new Error(`L'identificativo ${caso.id} compare in ${altro} e in ${caso.file}`);
    }
    visti.set(caso.id, caso.file);
  }
  return [...casi].sort((a, b) => confrontaIdentificativi(a.id, b.id));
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

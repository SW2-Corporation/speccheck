// Lettura dei casi d'uso, parte dei diagrammi (decisione 04, modello dei casi d'uso di speccheck#1, RV-10): legge il
// blocco `mermaid` della sezione `## Diagramma` di un file dei casi d'uso con il parser di Mermaid 12.3.0. Funzione
// pura: riceve testo e percorso del file e non legge il disco. Testo dei casi d'uso e unione per identificativo
// (RF-23-RF-25) sono fuori da questo modulo.

import mermaid from "mermaid";

/** Testo e percorso di un file dei casi d'uso, relativo alla radice del progetto verificato. */
export interface FileCasiDUso {
  readonly file: string;
  readonly testo: string;
}

export interface ErroreLettura {
  readonly file: string;
  readonly riga: number;
  readonly motivo: string;
}

/** Attore del diagramma: identificativo di Mermaid e nome, cioè l'etichetta. */
export interface Attore {
  readonly id: string;
  readonly nome: string;
}

/** Caso d'uso del diagramma: identificativo e nome presi dall'etichetta `UCn Titolo` (RF-19). */
export interface CasoDUsoNelDiagramma {
  readonly id: string;
  readonly nome: string;
  readonly file: string;
  /** Riga della dichiarazione del caso d'uso nel file. */
  readonly riga: number;
}

export type TipoRelazione = "associazione" | "inclusione" | "estensione" | "generalizzazione";

/**
 * Relazione nel verso del sorgente del modello: associazione tra attore e caso d'uso (RF-20), inclusione dal caso
 * base al caso incluso ed estensione dall'estensione al caso esteso (RF-21), generalizzazione dal figlio al genitore
 * (RF-22). Gli estremi sono identificativi di attori o di casi d'uso (`UC1.1`, con il punto).
 */
export interface Relazione {
  readonly tipo: TipoRelazione;
  readonly da: string;
  readonly a: string;
  readonly file: string;
}

export interface DiagrammiLetti {
  readonly attori: readonly Attore[];
  readonly casiDUso: readonly CasoDUsoNelDiagramma[];
  readonly relazioni: readonly Relazione[];
  readonly errori: readonly ErroreLettura[];
}

/** Elementi del diagramma come li restituisce il parser di Mermaid 12.3.0: alcuni elenchi sono Map, altri array. */
interface Elemento {
  readonly id: string;
  // il parser mette sempre l'etichetta: quella tra parentesi, altrimenti l'identificativo
  readonly label: string;
}
interface Collegamento {
  readonly source: string;
  readonly target: string;
  readonly type: string;
}
type Elenco<T> = ReadonlyMap<string, T> | readonly T[];
interface DatiCasiDUso {
  getActors(): Elenco<Elemento>;
  getUseCases(): Elenco<Elemento>;
  getRelationships(): Elenco<Collegamento>;
}

const TIPI: Readonly<Record<string, TipoRelazione>> = {
  association: "associazione",
  include: "inclusione",
  extend: "estensione",
  generalization: "generalizzazione",
};

const SEZIONE = /^##[ \t]+Diagramma[ \t]*$/;
const TITOLO = /^#{1,2}[ \t]/;
const APERTURA = /^```[ \t]*(\S*)[ \t]*$/;
const CHIUSURA = /^```[ \t]*$/;
const ETICHETTA = /^(UC\d+(?:\.\d+)?)[ \t]+(\S.*?)[ \t]*$/;
const RIGA_DEL_PARSER = /at line (\d+)/;
const COLONNA_DEL_PARSER = /at line \d+, column (\d+)/;
const TROVATO = /but found:? (?:--> )?'([^]*?)'(?: <--)? at line/;
const ATTESO_UNICO = /Expecting token of type --> (\S+) <--/;
const ATTESI = /\d+\. \[([^\]]+)\]/g;
const SENZA_TIPO = /^No diagram type detected/;

/** Motivo in italiano (RV-16) per un errore del parser di Mermaid 12.3.0: colonna, cosa si aspettava, cosa ha trovato. */
export function motivoSintassiMermaid(messaggio: string): string {
  if (SENZA_TIPO.test(messaggio)) {
    return "sintassi di Mermaid non valida: la prima riga non dichiara un tipo di diagramma (per i casi d'uso `usecase-beta`)";
  }
  const colonna = COLONNA_DEL_PARSER.exec(messaggio)?.[1];
  const trovato = TROVATO.exec(messaggio)?.[1];
  const unico = ATTESO_UNICO.exec(messaggio)?.[1];
  const attesi = unico === undefined ? [...messaggio.matchAll(ATTESI)].map((m) => m[1] as string) : [unico];
  if (colonna === undefined || trovato === undefined || attesi.length === 0) {
    // forma di messaggio non prevista: si riporta il testo del parser, su una riga
    return `sintassi di Mermaid non valida: ${messaggio.replace(/\s+/g, " ").trim()}`;
  }
  const nomi = attesi.map((a) => `\`${a}\``);
  const elencoAttesi = nomi.length === 1 ? nomi[0] : `${nomi.slice(0, -1).join(", ")} o ${nomi.at(-1)}`;
  const visto = trovato.trim() === "" ? "la fine della riga" : `«${trovato}»`;
  return `sintassi di Mermaid non valida alla colonna ${colonna}: atteso ${elencoAttesi}, trovato ${visto}`;
}

const elenco = <T>(valori: Elenco<T>): T[] => (valori instanceof Map ? [...valori.values()] : [...(valori as T[])]);

/** Testo letterale in un'espressione regolare: i caratteri speciali dell'identificativo non valgono come operatori. */
const letterale = (testo: string) => testo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Legge il diagramma di ogni file, nell'ordine dato: un file con errori non ferma gli altri (RF-30). */
export async function leggiDiagrammi(files: readonly FileCasiDUso[]): Promise<DiagrammiLetti> {
  const attori: Attore[] = [];
  const casiDUso: CasoDUsoNelDiagramma[] = [];
  const relazioni: Relazione[] = [];
  const errori: ErroreLettura[] = [];
  for (const file of files) {
    const letto = await leggiDiagramma(file);
    attori.push(...letto.attori);
    casiDUso.push(...letto.casiDUso);
    relazioni.push(...letto.relazioni);
    errori.push(...letto.errori);
  }
  return { attori, casiDUso, relazioni, errori };
}

/** Legge il diagramma di un file dei casi d'uso. Quello che non rispetta il modello è un errore e non si legge. */
export async function leggiDiagramma({ file, testo }: FileCasiDUso): Promise<DiagrammiLetti> {
  const vuoto = { attori: [], casiDUso: [], relazioni: [] };
  const errore = (riga: number, motivo: string): DiagrammiLetti => ({ ...vuoto, errori: [{ file, riga, motivo }] });
  const righe = testo.replace(/\r\n?/g, "\n").split("\n");

  const sezione = righe.findIndex((r) => SEZIONE.test(r));
  if (sezione < 0) return errore(1, "manca la sezione «## Diagramma» del modello dei casi d'uso");
  let fine = righe.findIndex((r, i) => i > sezione && TITOLO.test(r));
  if (fine < 0) fine = righe.length;

  // blocchi di codice della sezione, come indici delle righe di apertura e chiusura
  const blocchi: { apertura: number; chiusura: number; lingua: string }[] = [];
  for (let i = sezione + 1; i < fine; i++) {
    const apertura = APERTURA.exec(righe[i] as string);
    if (!apertura) continue;
    const chiusura = righe.findIndex((r, j) => j > i && j < fine && CHIUSURA.test(r));
    if (chiusura < 0) return errore(i + 1, "il blocco di codice della sezione «## Diagramma» non è chiuso");
    // (\S*) cattura sempre, anche la lingua vuota di un blocco senza lingua
    blocchi.push({ apertura: i, chiusura, lingua: apertura[1] as string });
    i = chiusura;
  }
  const blocco = blocchi[0];
  if (blocco === undefined || blocco.lingua !== "mermaid") {
    return errore(
      (blocco?.apertura ?? sezione) + 1,
      "la sezione «## Diagramma» non comincia con un blocco di codice `mermaid`",
    );
  }
  const errori: ErroreLettura[] = blocchi
    .slice(1)
    .map((b) => ({ file, riga: b.apertura + 1, motivo: "la sezione «## Diagramma» ha più di un blocco di codice" }));

  const sorgente = righe.slice(blocco.apertura + 1, blocco.chiusura);
  const primaRiga = blocco.apertura + 2;
  let dati: DatiCasiDUso;
  try {
    await mermaid.parse(sorgente.join("\n"));
    const diagramma = await mermaid.mermaidAPI.getDiagramFromText(sorgente.join("\n"));
    if (diagramma.type !== "usecase") {
      return errore(primaRiga, "il diagramma non è un diagramma dei casi d'uso di Mermaid (`usecase-beta`)");
    }
    dati = diagramma.db as unknown as DatiCasiDUso;
  } catch (eccezione) {
    const messaggio = String((eccezione as Error).message ?? eccezione);
    const riga = Number(RIGA_DEL_PARSER.exec(messaggio)?.[1] ?? 1);
    return errore(primaRiga + riga - 1, motivoSintassiMermaid(messaggio));
  }

  /** Riga del file in cui l'elemento è dichiarato (`id(` o `actor id`), altrimenti la prima in cui compare. */
  const rigaDi = (id: string): number => {
    const parola = new RegExp(`(?<![\\w-])${letterale(id)}(?![\\w-])`);
    const dichiarazione = new RegExp(`^\\s*(?:actor\\s+)?${letterale(id)}\\s*(?:\\(|$)`);
    const i = sorgente.findIndex((r) => dichiarazione.test(r));
    const j = i >= 0 ? i : sorgente.findIndex((r) => parola.test(r));
    return primaRiga + Math.max(j, 0);
  };

  const attori = elenco(dati.getActors()).map((a) => ({ id: a.id, nome: a.label }));
  const casiDUso: CasoDUsoNelDiagramma[] = [];
  // identificativo di Mermaid (`UC1_1`) -> identificativo del caso d'uso (`UC1.1`); assente se il caso non si legge
  const identificativi = new Map<string, string>(attori.map((a) => [a.id, a.id]));
  for (const caso of elenco(dati.getUseCases())) {
    const etichetta = caso.label;
    const riga = rigaDi(caso.id);
    const letta = ETICHETTA.exec(etichetta);
    if (!letta) {
      errori.push({ file, riga, motivo: `l'etichetta «${etichetta}» non è nella forma «UCn Titolo» del modello` });
      continue;
    }
    const [, id = "", nome = ""] = letta;
    if (caso.id !== id.replace(".", "_")) {
      errori.push({ file, riga, motivo: `l'identificativo ${caso.id} non corrisponde a ${id} dell'etichetta «${etichetta}»` });
      continue;
    }
    identificativi.set(caso.id, id);
    casiDUso.push({ id, nome, file, riga });
  }

  const relazioni: Relazione[] = [];
  for (const r of elenco(dati.getRelationships())) {
    // Mermaid 12.3.0 dà solo i quattro tipi; una relazione con un caso d'uso che non si legge resta esclusa (RF-30)
    const [tipo, da, a] = [TIPI[r.type], identificativi.get(r.source), identificativi.get(r.target)];
    if (tipo !== undefined && da !== undefined && a !== undefined) relazioni.push({ tipo, da, a, file });
  }
  errori.sort((x, y) => x.riga - y.riga);
  return { attori, casiDUso, relazioni, errori };
}

// Ricerca dei file degli ingressi, parte della lettura degli ingressi (UC4.1): dice quali file leggere per ogni tipo
// di ingresso e registra gli ingressi mancanti (RF-29). I lettori ricevono poi testo e percorso di ogni file.

import { lstat, readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { dentro, type Configurazione, type Ingresso, type TipoDiIngresso } from "./configurazione.ts";
import type { ErroreLettura } from "./specifiche.ts";

/** Ordine dei testi per codice dei caratteri, lo stesso di `sort()` senza argomenti: non dipende dalla lingua del sistema. */
export function confronta(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** File di un change non archiviato; `proposal` e `design` mancano se il change non li ha. */
export interface ChangeDaLeggere {
  readonly nome: string;
  readonly proposal?: string;
  readonly design?: string;
  readonly specifiche: readonly string[];
}

/** Un tipo di ingresso senza alcun file oppure, con `file`, un file mancante di un change (RF-29). */
export interface IngressoMancante {
  readonly tipo: TipoDiIngresso;
  readonly file?: string;
}

/** Percorsi relativi alla radice, con `/` e in ordine di percorso (RQ-1). */
export interface FileDegliIngressi {
  readonly casiDUso: readonly string[];
  readonly specifiche: readonly string[];
  readonly change: readonly ChangeDaLeggere[];
  readonly codice: readonly string[];
  readonly mancanti: readonly IngressoMancante[];
  /** Collegamenti simbolici che non si leggono, ognuno con un errore di lettura (decisione 04, RF-30). */
  readonly errori: readonly ErroreLettura[];
}

/** Collegamento simbolico di un ingresso che non si legge: a una cartella, a un file fuori dal progetto o rotto. */
export interface Collegamento {
  readonly percorso: string;
  readonly motivo: string;
}

const SPECIFICA = /^specs\/[^/]+\/spec\.md$/;
const FILE_DI_UN_CHANGE = /^changes\/([^/]+)\/(proposal\.md|design\.md|specs\/[^/]+\/spec\.md)$/;
/** Cartelle di OpenSpec in cui ci sono file da leggere: una cartella collegata qui fa sparire specifiche o change. */
const CARTELLA_DI_OPENSPEC = /^(?:specs(?:\/[^/]+)?|changes(?:\/[^/]+(?:\/specs(?:\/[^/]+)?)?)?)?$/;

const MOTIVO_CARTELLA = "collegamento simbolico a una cartella: non si segue, come in OpenSpec 2.1.1";
const MOTIVO_FUORI = "collegamento simbolico a un file fuori dal progetto: non si legge";
const MOTIVO_ROTTO = "collegamento simbolico che non porta a un file: non si legge";

/**
 * Cerca i file da leggere: i `.md` dei casi d'uso; in OpenSpec `specs/<capacità>/spec.md` e, per ogni change tranne
 * `archive/`, `proposal.md`, `design.md` e `specs/<capacità>/spec.md`, saltando le cartelle che cominciano con «.»;
 * i `.ts` del codice. Gli esclusi non si leggono. Un collegamento simbolico che porterebbe a uno di questi file e non si
 * legge diventa un errore di lettura (decisione 04).
 */
export async function cercaIngressi(radice: string, configurazione: Configurazione): Promise<FileDegliIngressi> {
  const errori: ErroreLettura[] = [];
  const segnala = (collegamenti: readonly Collegamento[], conta: (c: Collegamento) => boolean): void => {
    // limite noto, come per i file che non si leggono: un collegamento non ha una riga, si indica la prima
    for (const c of collegamenti) if (conta(c)) errori.push({ file: c.percorso, riga: 1, motivo: c.motivo });
  };
  const perEstensione = (estensione: string) => (c: Collegamento) =>
    c.motivo === MOTIVO_CARTELLA || c.percorso.endsWith(estensione);

  const collegamentiCasiDUso: Collegamento[] = [];
  const casiDUso = (await fileDiIngresso(radice, configurazione.casiDUso, collegamentiCasiDUso)).filter((f) =>
    f.endsWith(".md"),
  );
  segnala(collegamentiCasiDUso, perEstensione(".md"));
  const collegamentiCodice: Collegamento[] = [];
  const codice = (await fileDiIngresso(radice, configurazione.codice, collegamentiCodice)).filter((f) =>
    f.endsWith(".ts"),
  );
  segnala(collegamentiCodice, perEstensione(".ts"));
  const specifiche: string[] = [];
  const change = new Map<string, { proposal?: string; design?: string; specifiche: string[] }>();
  for (const base of configurazione.openspec.percorsi) {
    const relativoAllaBase = (file: string): string => (base === "." ? file : path.posix.relative(base, file));
    const collegamenti: Collegamento[] = [];
    const ingresso = { percorsi: [base], escludi: configurazione.openspec.escludi };
    const trovati = await fileDiIngresso(radice, ingresso, collegamenti);
    segnala(collegamenti, (c) => {
      const relativo = relativoAllaBase(c.percorso);
      if (nascostoOArchiviato(relativo)) return false;
      if (c.motivo === MOTIVO_CARTELLA) return CARTELLA_DI_OPENSPEC.test(relativo);
      return SPECIFICA.test(relativo) || FILE_DI_UN_CHANGE.test(relativo);
    });
    for (const file of trovati) {
      const relativo = relativoAllaBase(file);
      // Come OpenSpec 2.1.1 (decisione 01): le cartelle che cominciano con «.» non contengono specifiche né change.
      if (relativo.split("/").some((parte) => parte.startsWith("."))) continue;
      if (SPECIFICA.test(relativo)) specifiche.push(file);
      const parti = FILE_DI_UN_CHANGE.exec(relativo);
      if (!parti || parti[1] === "archive") continue;
      const nome = path.posix.join(base, "changes", parti[1] ?? "");
      const voce = change.get(nome) ?? { specifiche: [] };
      if (parti[2] === "proposal.md") voce.proposal = file;
      else if (parti[2] === "design.md") voce.design = file;
      else voce.specifiche.push(file);
      change.set(nome, voce);
    }
  }
  const elencoChange = [...change.entries()]
    .sort(([a], [b]) => confronta(a, b))
    .map(([cartella, voce]) => ({ nome: path.posix.basename(cartella), cartella, ...voce }));

  const mancanti: IngressoMancante[] = [];
  if (casiDUso.length === 0) mancanti.push({ tipo: "casiDUso" });
  if (specifiche.length === 0 && elencoChange.length === 0) mancanti.push({ tipo: "openspec" });
  for (const c of elencoChange) {
    if (!c.proposal) mancanti.push({ tipo: "openspec", file: `${c.cartella}/proposal.md` });
    if (!c.design) mancanti.push({ tipo: "openspec", file: `${c.cartella}/design.md` });
  }
  if (codice.length === 0) mancanti.push({ tipo: "codice" });

  return {
    casiDUso,
    specifiche: specifiche.sort(),
    change: elencoChange.map(({ nome, proposal, design, specifiche: s }) => ({
      nome,
      ...(proposal ? { proposal } : {}),
      ...(design ? { design } : {}),
      specifiche: s.sort(),
    })),
    codice,
    mancanti,
    errori: errori.sort((a, b) => confronta(a.file, b.file)),
  };
}

/** Percorso di OpenSpec che OpenSpec 2.1.1 non legge: una parte comincia con «.» o è un change archiviato. */
function nascostoOArchiviato(relativo: string): boolean {
  const parti = relativo.split("/");
  return parti.some((parte) => parte.startsWith(".")) || (parti[0] === "changes" && parti[1] === "archive");
}

/**
 * File di un ingresso, relativi alla radice e in ordine (stessi file, stesso risultato: RQ-1).
 * Le cartelle escluse non si visitano. Un percorso che non esiste non dà file: l'ingresso mancante
 * (RF-29) e gli errori di lettura (RF-30) li registra la lettura degli ingressi.
 * Collegamenti simbolici (decisione 04): un file collegato si legge se il file vero sta dentro il progetto; una
 * cartella collegata non si segue, così non ci sono cicli. Quelli che non si leggono finiscono in `collegamenti`.
 */
export async function fileDiIngresso(
  radice: string,
  ingresso: Ingresso,
  collegamenti: Collegamento[] = [],
): Promise<string[]> {
  const trovati = new Set<string>();
  const radiceVera = await realpath(radice).catch(() => radice);
  const visita = async (relativo: string): Promise<void> => {
    if (dentro(relativo, ingresso.escludi)) return;
    const pieno = path.join(radice, relativo);
    // la radice del progetto può essere essa stessa un collegamento: quella si segue sempre
    const info = await (relativo === "." ? stat(pieno) : lstat(pieno)).catch(() => undefined);
    if (info?.isSymbolicLink()) {
      const motivo = await motivoCollegamento(pieno, radiceVera);
      if (motivo === undefined) trovati.add(relativo);
      else collegamenti.push({ percorso: relativo, motivo });
      return;
    }
    if (info?.isFile()) trovati.add(relativo);
    if (!info?.isDirectory()) return;
    for (const voce of await readdir(pieno, { withFileTypes: true })) {
      if (voce.isFile() || voce.isDirectory() || voce.isSymbolicLink()) {
        await visita(path.posix.join(relativo, voce.name));
      }
    }
  };
  for (const percorso of ingresso.percorsi) await visita(percorso);
  collegamenti.sort((a, b) => confronta(a.percorso, b.percorso));
  return [...trovati].sort();
}

/** Perché un collegamento simbolico non si legge; `undefined` se porta a un file dentro il progetto (decisione 04). */
async function motivoCollegamento(pieno: string, radiceVera: string): Promise<string | undefined> {
  const info = await stat(pieno).catch(() => undefined);
  if (info?.isDirectory()) return MOTIVO_CARTELLA;
  if (!info?.isFile()) return MOTIVO_ROTTO;
  const relativo = path.relative(radiceVera, await realpath(pieno));
  return path.isAbsolute(relativo) || relativo.split(path.sep)[0] === ".." ? MOTIVO_FUORI : undefined;
}

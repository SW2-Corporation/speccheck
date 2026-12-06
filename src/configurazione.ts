// Configurazione della verifica: `speccheck.json`, nella radice del progetto verificato, dice dove si trovano
// gli ingressi di ciascun tipo e quali percorsi escludere (RF-17). Senza il file la verifica non parte (RF-18).

import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

export const FILE_CONFIGURAZIONE = "speccheck.json";

export const TIPI_DI_INGRESSO = ["casiDUso", "openspec", "codice"] as const;
export type TipoDiIngresso = (typeof TIPI_DI_INGRESSO)[number];

export interface Ingresso {
  readonly percorsi: readonly string[];
  readonly escludi: readonly string[];
}

export type Configurazione = Readonly<Record<TipoDiIngresso, Ingresso>>;

export type EsitoConfigurazione =
  | { readonly stato: "letta"; readonly configurazione: Configurazione }
  | { readonly stato: "mancante"; readonly messaggio: string }
  | { readonly stato: "non valida"; readonly errori: readonly string[] };

export const MESSAGGIO_CONFIGURAZIONE_MANCANTE =
  `Manca la configurazione della verifica: il progetto non ha ${FILE_CONFIGURAZIONE} nella radice. ` +
  `Per crearla segui la sezione «Configurazione della verifica» del README di SpecCheck.`;

export type LeggiTesto = (file: string) => Promise<string>;

const leggiDalDisco: LeggiTesto = (file) => readFile(file, "utf8");

/** Legge `speccheck.json` nella radice. Se manca non legge nient'altro e lo dice (RF-18). */
export async function leggiConfigurazione(
  radice: string,
  leggi: LeggiTesto = leggiDalDisco,
): Promise<EsitoConfigurazione> {
  let testo: string;
  try {
    testo = await leggi(path.join(radice, FILE_CONFIGURAZIONE));
  } catch (errore) {
    if ((errore as NodeJS.ErrnoException).code === "ENOENT") {
      return { stato: "mancante", messaggio: MESSAGGIO_CONFIGURAZIONE_MANCANTE };
    }
    return { stato: "non valida", errori: [`${FILE_CONFIGURAZIONE} non si legge: ${(errore as Error).message}`] };
  }
  return analizzaConfigurazione(testo);
}

/** Controlla il contenuto di `speccheck.json` e ne ricava percorsi ed esclusi di ogni tipo di ingresso. */
export function analizzaConfigurazione(testo: string): EsitoConfigurazione {
  let dati: unknown;
  try {
    dati = JSON.parse(testo);
  } catch (errore) {
    return { stato: "non valida", errori: [`${FILE_CONFIGURAZIONE} non è un JSON valido: ${(errore as Error).message}`] };
  }
  if (!eOggetto(dati)) {
    return { stato: "non valida", errori: [`${FILE_CONFIGURAZIONE} deve contenere un oggetto JSON`] };
  }
  const errori: string[] = [];
  for (const chiave of Object.keys(dati)) {
    if (!(TIPI_DI_INGRESSO as readonly string[]).includes(chiave)) errori.push(`chiave sconosciuta «${chiave}»`);
  }
  const ingressi = TIPI_DI_INGRESSO.map((tipo) => [tipo, leggiIngresso(tipo, dati[tipo], errori)] as const);
  if (errori.length > 0) return { stato: "non valida", errori };
  return { stato: "letta", configurazione: Object.fromEntries(ingressi) as Configurazione };
}

function leggiIngresso(tipo: TipoDiIngresso, valore: unknown, errori: string[]): Ingresso {
  if (!eOggetto(valore)) {
    errori.push(`«${tipo}» manca o non è un oggetto con «percorsi» ed «escludi»`);
    return { percorsi: [], escludi: [] };
  }
  for (const chiave of Object.keys(valore)) {
    if (chiave !== "percorsi" && chiave !== "escludi") errori.push(`chiave sconosciuta «${tipo}.${chiave}»`);
  }
  if (valore.percorsi === undefined) errori.push(`«${tipo}.percorsi» manca`);
  if (Array.isArray(valore.percorsi) && valore.percorsi.length === 0) errori.push(`«${tipo}.percorsi» è vuoto`);
  // OpenSpec ha una sola cartella, con specifiche e change (decisione 02 della progettazione)
  if (tipo === "openspec" && Array.isArray(valore.percorsi) && valore.percorsi.length > 1) {
    errori.push(`«openspec.percorsi» deve avere un solo percorso: la cartella di OpenSpec`);
  }
  return {
    percorsi: leggiPercorsi(`${tipo}.percorsi`, valore.percorsi, errori),
    escludi: leggiPercorsi(`${tipo}.escludi`, valore.escludi, errori),
  };
}

function leggiPercorsi(nome: string, valore: unknown, errori: string[]): string[] {
  if (valore === undefined) return [];
  if (!Array.isArray(valore)) {
    errori.push(`«${nome}» deve essere un elenco di percorsi`);
    return [];
  }
  const percorsi: string[] = [];
  for (const voce of valore) {
    const percorso = normalizza(voce);
    if (percorso === undefined) errori.push(`«${nome}»: «${String(voce)}» non è un percorso relativo dentro il progetto`);
    else percorsi.push(percorso);
  }
  return percorsi;
}

/** Percorso relativo alla radice, con le barre in avanti; `undefined` se vuoto, assoluto o fuori dal progetto. */
function normalizza(voce: unknown): string | undefined {
  if (typeof voce !== "string" || voce.trim() === "") return undefined;
  const conBarre = voce.trim().replaceAll("\\", "/");
  if (conBarre.startsWith("/") || /^[A-Za-z]:/.test(conBarre)) return undefined;
  const percorso = path.posix.normalize(conBarre).replace(/\/$/, "");
  return percorso === ".." || percorso.startsWith("../") ? undefined : percorso;
}

function eOggetto(valore: unknown): valore is Record<string, unknown> {
  return typeof valore === "object" && valore !== null && !Array.isArray(valore);
}

/** Vero se il percorso relativo è uno dei percorsi dati o sta sotto uno di essi. */
function dentro(percorso: string, basi: readonly string[]): boolean {
  return basi.some((base) => base === "." || percorso === base || percorso.startsWith(`${base}/`));
}

/** Vero se il file, relativo alla radice, appartiene all'ingresso: sta sotto un percorso e fuori dagli esclusi. */
export function appartiene(ingresso: Ingresso, file: string): boolean {
  const percorso = path.posix.normalize(file.replaceAll("\\", "/"));
  return dentro(percorso, ingresso.percorsi) && !dentro(percorso, ingresso.escludi);
}

/**
 * File di un ingresso, relativi alla radice e in ordine (stessi file, stesso risultato: RQ-1).
 * Le cartelle escluse non si visitano. Un percorso che non esiste non dà file: l'ingresso mancante
 * (RF-29) e gli errori di lettura (RF-30) li registra la lettura degli ingressi.
 */
export async function fileDiIngresso(radice: string, ingresso: Ingresso): Promise<string[]> {
  const trovati = new Set<string>();
  const visita = async (relativo: string): Promise<void> => {
    if (dentro(relativo, ingresso.escludi)) return;
    const pieno = path.join(radice, relativo);
    const info = await stat(pieno).catch(() => undefined);
    if (info?.isFile()) trovati.add(relativo);
    if (!info?.isDirectory()) return;
    for (const voce of await readdir(pieno, { withFileTypes: true })) {
      if (voce.isFile() || voce.isDirectory()) await visita(path.posix.join(relativo, voce.name));
    }
  };
  for (const percorso of ingresso.percorsi) await visita(percorso);
  return [...trovati].sort();
}

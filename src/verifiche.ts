// Registro delle verifiche (RF-76), loro riepilogo (RF-78) e ultima verifica di un change (RV-36).
// Ogni verifica è un file JSON nella cartella dei risultati del progetto verificato (decisione 02 della progettazione).

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const TIPI_VERIFICA = ["casi d'uso e requisiti", "requisiti e codice", "change", "requisito"] as const;
export type TipoVerifica = (typeof TIPI_VERIFICA)[number];

/** Gravità delle discrepanze (A16). */
export const GRAVITA = ["alta", "media"] as const;
export type Gravita = (typeof GRAVITA)[number];

/** Versione del formato dei file del registro. */
export const FORMATO = 1;

/** Esiti di un caso d'uso (RF-42), nell'ordine del riepilogo: i cinque di VE-2026-11-26.2, poi «non giudicato». */
export const ESITI_CASO_D_USO = ["coperto", "parzialmente coperto", "non coperto", "incoerente", "non determinabile", "non giudicato"] as const;

/** Esiti di un requisito sul codice (A14), nell'ordine del riepilogo. */
export const ESITI_REQUISITO = [
  "implementato",
  "parzialmente implementato",
  "non conforme",
  "non implementato",
  "non determinabile",
  "non verificabile sul codice",
  "non giudicato",
] as const;

/** Data ISO 8601 in UTC, con i millisecondi facoltativi. */
const DATA_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

/** Cartella delle verifiche registrate, relativa alla radice del progetto verificato. */
export const CARTELLA_VERIFICHE = join(".speccheck", "verifiche");

export interface EsitoElemento {
  readonly id: string;
  readonly esito: string;
  readonly motivazione: string;
}

export interface Discrepanza {
  readonly tipo: string;
  readonly gravita: Gravita;
  readonly descrizione: string;
}

export interface Verifica {
  /** Data e ora in formato ISO 8601, in UTC. */
  readonly data: string;
  readonly tipo: TipoVerifica;
  /** Che cosa è stato verificato: il progetto, un change o un requisito. */
  readonly ambito: string;
  readonly esiti: readonly EsitoElemento[];
  readonly discrepanze: readonly Discrepanza[];
  readonly avvisi: readonly string[];
}

/** Verifica come sta nel file del registro, con la versione del formato. */
export interface VerificaRegistrata extends Verifica {
  readonly formato: typeof FORMATO;
}

/**
 * Registra la verifica e restituisce il percorso del file scritto. Non sovrascrive verifiche già registrate.
 * Una verifica non valida (data, tipo, esiti o gravità non ammessi) non si registra: l'errore ne elenca i motivi.
 */
export async function registraVerifica(progetto: string, verifica: Verifica): Promise<string> {
  const registrata: VerificaRegistrata = { formato: FORMATO, ...verifica };
  const problemi = problemiDellaVerifica(registrata);
  if (problemi.length > 0) {
    throw new Error(`verifica non valida, non registrata: ${verifica.tipo} ${verifica.ambito} (${problemi.join("; ")})`);
  }
  const cartella = join(progetto, CARTELLA_VERIFICHE);
  await mkdir(cartella, { recursive: true });
  const base = verifica.data.replaceAll(":", "-");
  for (let n = 1; ; n++) {
    const file = join(cartella, `${base}${n === 1 ? "" : `-${n}`}.json`);
    try {
      await writeFile(file, JSON.stringify(registrata, null, 2) + "\n", { flag: "wx" });
      return file;
    } catch (errore) {
      if ((errore as NodeJS.ErrnoException).code !== "EEXIST") throw errore;
    }
  }
}

/** Legge le verifiche registrate in ordine di data. Salta i file illeggibili o non validi. */
export async function leggiVerifiche(progetto: string): Promise<VerificaRegistrata[]> {
  const cartella = join(progetto, CARTELLA_VERIFICHE);
  let nomi: string[];
  try {
    nomi = await readdir(cartella);
  } catch {
    return [];
  }
  const verifiche: VerificaRegistrata[] = [];
  for (const nome of nomi.filter((n) => n.endsWith(".json")).sort(perRegistrazione)) {
    try {
      const dati: unknown = JSON.parse(await readFile(join(cartella, nome), "utf8"));
      if (eVerificaRegistrata(dati)) verifiche.push(dati);
    } catch {
      // file illeggibile: non ferma la lettura delle altre verifiche
    }
  }
  // per istante e non per testo: «…00Z» viene prima di «…00.500Z», anche se come stringa viene dopo
  return verifiche.sort((a, b) => Date.parse(a.data) - Date.parse(b.data));
}

/**
 * Ordine dei file nella stessa data: `<data>.json` prima di `<data>-2.json`, `<data>-2.json` prima di `<data>-10.json`.
 * Con l'ordinamento stabile per data, a parità di data vale l'ordine di registrazione.
 */
function perRegistrazione(a: string, b: string): number {
  const [baseA, numeroA] = partiDelNome(a);
  const [baseB, numeroB] = partiDelNome(b);
  return baseA < baseB ? -1 : baseA > baseB ? 1 : numeroA - numeroB;
}

function partiDelNome(nome: string): [string, number] {
  const parti = /^(.*?)(?:-(\d+))?\.json$/.exec(nome) as RegExpExecArray;
  return [parti[1] as string, Number(parti[2] ?? 1)];
}

/** Esiti ammessi per un tipo di verifica: dei casi d'uso (RF-42) o dei requisiti (A14). */
function esitiAmmessi(tipo: TipoVerifica): readonly string[] {
  return tipo === "change" || tipo === "casi d'uso e requisiti" ? ESITI_CASO_D_USO : ESITI_REQUISITO;
}

function eVerificaRegistrata(x: unknown): x is VerificaRegistrata {
  return problemiDellaVerifica(x).length === 0;
}

/** Motivi per cui una voce non è una verifica registrata valida; nessuno se è valida. */
function problemiDellaVerifica(x: unknown): string[] {
  if (typeof x !== "object" || x === null) return ["non è un oggetto"];
  const v = x as Record<string, unknown>;
  const problemi: string[] = [];
  if (v.formato !== FORMATO) problemi.push(`formato ${String(v.formato)} diverso da ${FORMATO}`);
  const tipoAmmesso = (TIPI_VERIFICA as readonly unknown[]).includes(v.tipo);
  if (!tipoAmmesso) problemi.push(`tipo «${String(v.tipo)}» non ammesso`);
  if (typeof v.data !== "string" || !DATA_UTC.test(v.data) || Number.isNaN(Date.parse(v.data))) {
    problemi.push(`data «${String(v.data)}» non in formato ISO 8601 UTC`);
  }
  if (typeof v.ambito !== "string") problemi.push("ambito non testuale");
  // con un tipo non ammesso non si sa quali esiti valgono: si controlla solo la forma degli elementi
  const ammessi = tipoAmmesso ? esitiAmmessi(v.tipo as TipoVerifica) : undefined;
  problemi.push(
    ...problemiDelleVoci(v.esiti, "esiti", (e) => [
      typeof e.id !== "string" && "id non testuale",
      ammessi !== undefined && !ammessi.includes(e.esito as string) && `esito «${String(e.esito)}» non ammesso`,
      typeof e.motivazione !== "string" && "motivazione non testuale",
    ]),
    ...problemiDelleVoci(v.discrepanze, "discrepanze", (d) => [
      typeof d.tipo !== "string" && "tipo non testuale",
      !(GRAVITA as readonly unknown[]).includes(d.gravita) && `gravità «${String(d.gravita)}» non ammessa`,
      typeof d.descrizione !== "string" && "descrizione non testuale",
    ]),
  );
  if (!Array.isArray(v.avvisi)) problemi.push("avvisi non in un elenco");
  else {
    for (const [i, avviso] of v.avvisi.entries()) {
      if (typeof avviso !== "string") problemi.push(`avvisi, voce ${i + 1}: non testuale`);
    }
  }
  return problemi;
}

/** Motivi per cui un elenco di voci-oggetto (esiti o discrepanze) non è valido, con la posizione della voce. */
function problemiDelleVoci(
  elenco: unknown,
  nome: string,
  controlli: (voce: Record<string, unknown>) => (string | false)[],
): string[] {
  if (!Array.isArray(elenco)) return [`${nome} non in un elenco`];
  return elenco.flatMap((voce: unknown, i) => {
    if (typeof voce !== "object" || voce === null) return [`${nome}, voce ${i + 1}: non è un oggetto`];
    return controlli(voce as Record<string, unknown>)
      .filter((p): p is string => p !== false)
      .map((p) => `${nome}, voce ${i + 1}: ${p}`);
  });
}

/**
 * Ultima verifica di un change (RV-36): la più recente di tipo `change` con quell'ambito e almeno un caso d'uso con
 * esito diverso da «non giudicato». Le verifiche sono quelle di `leggiVerifiche`, già in ordine di data.
 */
export function ultimaVerificaDiUnChange(verifiche: readonly Verifica[], change: string): Verifica | undefined {
  return verifiche.findLast(
    (v) => v.tipo === "change" && v.ambito === change && v.esiti.some((e) => e.esito !== "non giudicato"),
  );
}

/** Riepilogo testuale: elementi per esito, discrepanze per gravità e avvisi. */
export function riepilogoVerifica(verifica: Verifica): string {
  const elementi = verifica.tipo === "change" || verifica.tipo === "casi d'uso e requisiti" ? "Casi d'uso" : "Requisiti";
  const perEsito = new Map<string, number>();
  for (const { esito } of verifica.esiti) perEsito.set(esito, (perEsito.get(esito) ?? 0) + 1);
  const ordine = esitiAmmessi(verifica.tipo);
  const esiti = [...perEsito.keys()].sort((a, b) => posizione(ordine, a) - posizione(ordine, b) || a.localeCompare(b));
  const conteggio = (g: Gravita) => verifica.discrepanze.filter((d) => d.gravita === g).length;
  return [
    `Verifica ${verifica.tipo === "requisito" ? "di un requisito" : verifica.tipo === "change" ? "di un change" : `tra ${verifica.tipo}`}: ${verifica.ambito} (${verifica.data})`,
    `${elementi} per esito: ${esiti.length ? esiti.map((e) => `${e} ${perEsito.get(e)}`).join(", ") : "nessuno"}`,
    `Discrepanze per gravità: ${GRAVITA.map((g) => `${g} ${conteggio(g)}`).join(", ")}`,
    `Avvisi: ${verifica.avvisi.length}`,
    ...verifica.avvisi.map((a) => `- ${a}`),
  ].join("\n");
}

/** Posizione di un esito nell'ordine del suo tipo di verifica; un esito sconosciuto va in fondo, in ordine alfabetico. */
function posizione(ordine: readonly string[], esito: string): number {
  const i = ordine.indexOf(esito);
  return i === -1 ? ordine.length : i;
}

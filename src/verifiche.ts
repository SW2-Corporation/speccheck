// Registrazione delle verifiche (RF-76) e loro riepilogo (RF-78).
// Ogni verifica è un file JSON nella cartella dei risultati del progetto verificato.

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const TIPI_VERIFICA = ["casi d'uso e requisiti", "requisiti e codice", "change", "requisito"] as const;
export type TipoVerifica = (typeof TIPI_VERIFICA)[number];

export const GRAVITA = ["alta", "media", "bassa"] as const;
export type Gravita = (typeof GRAVITA)[number];

/** Esiti nell'ordine del riepilogo: i cinque di VE-2026-11-26.2 e «non giudicato» dell'Analisi dei Requisiti. */
const ORDINE_ESITI = ["coperto", "parzialmente coperto", "non coperto", "incoerente", "non determinabile", "non giudicato"];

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
  /** Data e ora in formato ISO 8601. */
  readonly data: string;
  readonly tipo: TipoVerifica;
  /** Che cosa è stato verificato: il progetto, un change o un requisito. */
  readonly ambito: string;
  readonly esiti: readonly EsitoElemento[];
  readonly discrepanze: readonly Discrepanza[];
  readonly avvisi: readonly string[];
}

/** Registra la verifica e restituisce il percorso del file scritto. Non sovrascrive verifiche già registrate. */
export async function registraVerifica(progetto: string, verifica: Verifica): Promise<string> {
  const cartella = join(progetto, CARTELLA_VERIFICHE);
  await mkdir(cartella, { recursive: true });
  const base = verifica.data.replaceAll(":", "-");
  for (let n = 1; ; n++) {
    const file = join(cartella, `${base}${n === 1 ? "" : `-${n}`}.json`);
    try {
      await writeFile(file, JSON.stringify(verifica, null, 2) + "\n", { flag: "wx" });
      return file;
    } catch (errore) {
      if ((errore as NodeJS.ErrnoException).code !== "EEXIST") throw errore;
    }
  }
}

/** Legge le verifiche registrate in ordine di data. Salta i file illeggibili o incompleti. */
export async function leggiVerifiche(progetto: string): Promise<Verifica[]> {
  const cartella = join(progetto, CARTELLA_VERIFICHE);
  let nomi: string[];
  try {
    nomi = await readdir(cartella);
  } catch {
    return [];
  }
  const verifiche: Verifica[] = [];
  for (const nome of nomi.filter((n) => n.endsWith(".json")).sort()) {
    try {
      const dati: unknown = JSON.parse(await readFile(join(cartella, nome), "utf8"));
      if (eVerifica(dati)) verifiche.push(dati);
    } catch {
      // file illeggibile: non ferma la lettura delle altre verifiche
    }
  }
  return verifiche.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
}

function eVerifica(x: unknown): x is Verifica {
  if (typeof x !== "object" || x === null) return false;
  const v = x as Record<string, unknown>;
  return (
    typeof v.data === "string" &&
    !Number.isNaN(Date.parse(v.data)) &&
    (TIPI_VERIFICA as readonly unknown[]).includes(v.tipo) &&
    typeof v.ambito === "string" &&
    Array.isArray(v.esiti) &&
    v.esiti.every((e: Record<string, unknown> | null) =>
      typeof e?.id === "string" && typeof e.esito === "string" && typeof e.motivazione === "string") &&
    Array.isArray(v.discrepanze) &&
    v.discrepanze.every((d: Record<string, unknown> | null) =>
      typeof d?.tipo === "string" && (GRAVITA as readonly unknown[]).includes(d.gravita) && typeof d.descrizione === "string") &&
    Array.isArray(v.avvisi) &&
    v.avvisi.every((a) => typeof a === "string")
  );
}

/** Riepilogo testuale: elementi per esito, discrepanze per gravità e avvisi. */
export function riepilogoVerifica(verifica: Verifica): string {
  const elementi = verifica.tipo === "change" || verifica.tipo === "casi d'uso e requisiti" ? "Casi d'uso" : "Requisiti";
  const perEsito = new Map<string, number>();
  for (const { esito } of verifica.esiti) perEsito.set(esito, (perEsito.get(esito) ?? 0) + 1);
  const esiti = [...perEsito.keys()].sort((a, b) => posizione(a) - posizione(b) || a.localeCompare(b));
  const conteggio = (g: Gravita) => verifica.discrepanze.filter((d) => d.gravita === g).length;
  return [
    `Verifica ${verifica.tipo === "requisito" ? "di un requisito" : verifica.tipo === "change" ? "di un change" : `tra ${verifica.tipo}`}: ${verifica.ambito} (${verifica.data})`,
    `${elementi} per esito: ${esiti.length ? esiti.map((e) => `${e} ${perEsito.get(e)}`).join(", ") : "nessuno"}`,
    `Discrepanze per gravità: ${GRAVITA.map((g) => `${g} ${conteggio(g)}`).join(", ")}`,
    `Avvisi: ${verifica.avvisi.length}`,
    ...verifica.avvisi.map((a) => `- ${a}`),
  ].join("\n");
}

function posizione(esito: string): number {
  const i = ORDINE_ESITI.indexOf(esito);
  return i === -1 ? ORDINE_ESITI.length : i;
}

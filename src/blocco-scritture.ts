// Blocco delle scritture (RV-36; decisione 04, «Comando e blocco»): finché un change non archiviato ha nell'ultima
// verifica una discrepanza alta, le richieste di scrittura (azione `edit`) sui file del codice sono rifiutate con il
// motivo. `openspec/` e i casi d'uso restano scrivibili, così l'agente può correggere il change.
// Fa parte della Verifica di un change: il Plugin registra il gancio e non ha logica propria.

import path from "node:path";
import { appartiene, type Ingresso } from "./configurazione.ts";
import { leggiConfigurazione } from "./ingressi.ts";
import { cercaIngressi } from "./ricerca-ingressi.ts";
import { NON_APPLICARE } from "./riepilogo-change.ts";
import { COMANDO_ULTIMA_VERIFICA } from "./ultima-verifica.ts";
import { leggiVerifiche, ultimaVerificaDiUnChange, type Verifica } from "./verifiche.ts";

/** Azione delle richieste di scrittura che il gancio guarda (decisione 04). */
export const AZIONE_SCRITTURA = "edit";

/** Richiesta che OpenCode valuta: azione e file coinvolti. */
export interface RichiestaScrittura {
  readonly azione: string;
  readonly risorse: readonly string[];
}

/** Risposta a una richiesta rifiutata; nessuna risposta lascia la decisione a OpenCode. */
export interface RifiutoScrittura {
  readonly effect: "deny";
  readonly message: string;
}

/**
 * Change bloccati, in ordine di nome: quelli dell'elenco (i change non archiviati) la cui ultima verifica ha almeno
 * una discrepanza alta. Un change mai verificato non è bloccato.
 */
export function changeBloccati(change: readonly string[], verifiche: readonly Verifica[]): string[] {
  return [...new Set(change)]
    .filter((nome) => ultimaVerificaDiUnChange(verifiche, nome)?.discrepanze.some((d) => d.gravita === "alta"))
    .sort();
}

/**
 * Risposta a una richiesta (funzione pura): rifiuto se l'azione è `edit`, c'è un change bloccato e almeno un file
 * della richiesta appartiene al codice di `speccheck.json`. I percorsi assoluti valgono se stanno nella radice.
 */
export function rispostaScrittura(
  richiesta: RichiestaScrittura,
  bloccati: readonly string[],
  codice: Ingresso,
  radice: string,
): RifiutoScrittura | undefined {
  if (richiesta.azione !== AZIONE_SCRITTURA || bloccati.length === 0) return undefined;
  const file = richiesta.risorse
    .map((risorsa) => relativoAllaRadice(risorsa, radice))
    .filter((relativo): relativo is string => relativo !== undefined && appartiene(codice, relativo));
  if (file.length === 0) return undefined;
  const elenco = bloccati.join(", ");
  return {
    effect: "deny",
    message:
      `SpecCheck rifiuta la scrittura di ${file.join(", ")}: l'ultima verifica ` +
      `${bloccati.length === 1 ? "del change" : "dei change"} ${elenco} ha discrepanze alte. ${NON_APPLICARE} ` +
      `Correggi il change o i casi d'uso, ripeti la verifica e guarda il riepilogo con /${COMANDO_ULTIMA_VERIFICA} <change>.`,
  };
}

/** Percorso relativo alla radice con `/`, o nessuno se il percorso esce dalla radice. */
function relativoAllaRadice(risorsa: string, radice: string): string | undefined {
  // OpenCode 2.3.2 chiede `edit` con il percorso relativo alla cartella aperta e «/», assoluto solo fuori dalla cartella
  // (prova del 2026-12-10, test RV-36 di test/opencode.test.ts): un percorso assoluto si riporta alla radice prima del confronto
  const relativo = path.isAbsolute(risorsa) ? path.relative(radice, risorsa) : risorsa;
  const normale = path.posix.normalize(relativo.replaceAll("\\", "/"));
  return normale === ".." || normale.startsWith("../") || path.isAbsolute(normale) ? undefined : normale;
}

/**
 * Risposta a una richiesta per il progetto con radice `radice`. Rilegge configurazione, change non archiviati e
 * registro a ogni richiesta di scrittura (decisione 04, «Limiti»); senza configurazione valida non blocca niente.
 */
export async function controllaScrittura(radice: string, richiesta: RichiestaScrittura): Promise<RifiutoScrittura | undefined> {
  if (richiesta.azione !== AZIONE_SCRITTURA) return undefined;
  const esito = await leggiConfigurazione(radice);
  if (esito.stato !== "letta") return undefined;
  const { change } = await cercaIngressi(radice, esito.configurazione);
  const bloccati = changeBloccati(change.map((c) => c.nome), await leggiVerifiche(radice));
  return rispostaScrittura(richiesta, bloccati, esito.configurazione.codice, radice);
}

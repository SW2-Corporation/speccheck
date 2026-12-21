// Controllo degli ingressi (decisione 05, sezione «Controllo degli ingressi»; UC4, RF-15, RF-16): chiede la lettura
// degli ingressi e scrive il riepilogo, senza il modello e senza il Registro delle verifiche, perché il controllo non è
// una verifica. Il comando /speccheck-controllo-ingressi lo registra il Plugin.

import { leggiIngressi, type EsitoLettura, type IngressiLettiCompleti } from "./ingressi.ts";

/** Nome del comando (decisione 05). */
export const COMANDO_CONTROLLO_INGRESSI = "speccheck-controllo-ingressi";

const RIMANDO_README = "Per correggerla segui la sezione «Configurazione della verifica» del README di SpecCheck.";

/** Nome del tipo di ingresso mancante senza file, come nelle segnalazioni della verifica (RV-16). */
const NOME_INGRESSO = { casiDUso: "casi d'uso", openspec: "OpenSpec", codice: "codice" } as const;

const CHANGE_NEL_PERCORSO = /(?:^|\/)changes\/([^/]+)\//;

const confronta = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Change non archiviati letti: quelli con proposal o design, con specifiche delta o con un file mancante. */
function nomiDeiChange(ingressi: IngressiLettiCompleti): string[] {
  const nomi = new Set<string>(ingressi.change.map((c) => c.change));
  for (const r of ingressi.requisiti) if (r.change !== undefined) nomi.add(r.change);
  for (const m of ingressi.mancanti) {
    const nome = m.file === undefined ? undefined : CHANGE_NEL_PERCORSO.exec(m.file)?.[1];
    if (nome !== undefined) nomi.add(nome);
  }
  return [...nomi];
}

/**
 * Numeri della prima riga del riepilogo (RF-16). `marcatori` manca finché la Lettura degli ingressi non legge il
 * codice: il riepilogo lo dice invece di mostrare un numero.
 */
export interface NumeriDegliIngressi {
  readonly casiDUso: number;
  readonly requisiti: number;
  readonly change: number;
  readonly collegamenti: number;
  readonly marcatori?: number;
}

export function numeriDegliIngressi(ingressi: IngressiLettiCompleti): NumeriDegliIngressi {
  // shortcut: requisiti distinti tra quelli letti; con RF-130 (requisiti in vigore, decisione 05) si contano quelli
  const requisiti = new Set(ingressi.requisiti.map((r) => r.id));
  // collegamenti dichiarati: coppie di requisito e caso d'uso delle righe `Casi d'uso:`, senza ripetizioni
  const collegamenti = new Set(ingressi.requisiti.flatMap((r) => r.casiUso.map((c) => `${r.id}\n${c}`)));
  return {
    // casi d'uso dei diagrammi e del testo, uniti per identificativo come nella lettura (decisione 04)
    casiDUso: new Set([...ingressi.casiDUso.casiNeiDiagrammi, ...ingressi.casiDUso.sezioniDiTesto].map((c) => c.id)).size,
    requisiti: requisiti.size,
    change: nomiDeiChange(ingressi).length,
    collegamenti: collegamenti.size,
  };
}

const elenco = (titolo: string, voci: readonly string[], nessuno = "nessuno") =>
  voci.length === 0 ? [`${titolo}: ${nessuno}.`] : [`${titolo} (${voci.length}):`, ...voci.map((v) => `- ${v}`)];

/** Testo del riepilogo: una voce per riga, con file e riga, in ordine di percorso (RF-16, RQ-1). */
export function riepilogoIngressi(esito: EsitoLettura): string {
  if (esito.stato === "mancante") return esito.messaggio;
  if (esito.stato === "non valida") {
    return ["La configurazione della verifica non è valida:", ...esito.errori.map((e) => `- ${e}`), RIMANDO_README].join("\n");
  }
  const { ingressi } = esito;
  const n = numeriDegliIngressi(ingressi);
  const marcatori = n.marcatori === undefined ? "marcatori non ancora letti" : `${n.marcatori} marcatori`;
  const mancanti = ingressi.mancanti
    .map((m) => m.file ?? NOME_INGRESSO[m.tipo])
    .sort(confronta);
  const discrepanze = [...ingressi.discrepanze]
    .map((d) => ({ prima: d.posizioni[0], testo: `${d.tipo}: ${d.identificativi.join(", ")} (${d.posizioni.map((p) => `${p.file}:${p.riga}`).join(", ")})` }))
    .sort((a, b) => confronta(a.prima?.file ?? "", b.prima?.file ?? "") || (a.prima?.riga ?? 0) - (b.prima?.riga ?? 0) || confronta(a.testo, b.testo))
    .map((d) => d.testo);
  const avvisi = [...ingressi.avvisi]
    .sort((a, b) => confronta(a.change, b.change) || confronta(a.motivo, b.motivo))
    .map((a) => `${a.change}: ${a.motivo}`);
  return [
    `Controllo degli ingressi: ${n.casiDUso} casi d'uso, ${n.requisiti} requisiti, ${n.change} change, ` +
      `${n.collegamenti} collegamenti dichiarati, ${marcatori}.`,
    "",
    ...elenco("Ingressi mancanti", mancanti),
    ...elenco("Errori di lettura", ingressi.errori.map((e) => `${e.file}:${e.riga}: ${e.motivo}`)),
    ...elenco("Discrepanze degli ingressi", discrepanze, "nessuna"),
    ...elenco("Avvisi", avvisi),
  ].join("\n");
}

/** Legge gli ingressi del progetto con radice `radice` e ne dà il riepilogo, senza avviare una verifica (RF-15). */
export async function controllaIngressi(radice: string): Promise<string> {
  return riepilogoIngressi(await leggiIngressi(radice));
}

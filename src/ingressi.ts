// Lettura degli ingressi (UC4.1), secondo la decisione 04 della progettazione: è l'unico componente che legge i file
// degli ingressi. Legge `speccheck.json`, passa testo e percorso di ogni file ai lettori, che sono funzioni pure, e
// calcola le discrepanze dopo aver letto tutto. Si ferma solo se la configurazione manca o non è valida.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { confronta, confrontaPosizioni, leggiCasiDUsoUniti, ordinaCasiDUso } from "./casi-d-uso.ts";
import { leggiCodiceTypeScript, type Marcatore } from "./codice-typescript.ts";
import {
  FILE_CONFIGURAZIONE,
  MESSAGGIO_CONFIGURAZIONE_MANCANTE,
  analizzaConfigurazione,
  type Configurazione,
  type EsitoConfigurazione,
} from "./configurazione.ts";
import type { Attore, Relazione } from "./diagrammi-casi-d-uso.ts";
import { calcolaDiscrepanzeIngressi, type DiscrepanzaIngressi, type Occorrenza } from "./discrepanze.ts";
import { cercaIngressi, type IngressoMancante } from "./ricerca-ingressi.ts";
import { calcolaRequisitiInVigore, type RequisitiInVigore } from "./requisiti-in-vigore.ts";
import {
  leggiChange,
  leggiSpecifica,
  type Avviso,
  type ChangeLetto,
  type Documento,
  type ErroreLettura,
  type Requisito,
  type RequisitoRimossoORinominato,
} from "./specifiche.ts";
import type { TestoCasoDUso } from "./testo-casi-d-uso.ts";

/** Quello che il lettore dei casi d'uso restituisce e che serve alle discrepanze degli ingressi (RF-31–RF-34). */
export interface CasiDUsoLetti {
  /** Casi d'uso dei diagrammi: lo stesso identificativo può comparire in più diagrammi. */
  readonly casiNeiDiagrammi: readonly Occorrenza[];
  /** Sezioni di testo dei casi d'uso, una per sezione. */
  readonly sezioniDiTesto: readonly Occorrenza[];
  readonly errori: readonly ErroreLettura[];
  /**
   * Testo dei casi d'uso, uno per file e in ordine di identificativo, per le richieste di giudizio della Verifica di
   * un change; c'è se il lettore lo dà.
   */
  readonly testi?: readonly TestoCasoDUso[];
  /** Attori e relazioni dei diagrammi, per le richieste di giudizio (RF-51); ci sono se il lettore li dà. */
  readonly attori?: readonly Attore[];
  readonly relazioni?: readonly Relazione[];
}

/** Lettore dei casi d'uso: riceve i file `.md` dei casi d'uso, in ordine di percorso, e non legge il disco. */
export type LettoreCasiDUso = (documenti: readonly Documento[]) => CasiDUsoLetti | Promise<CasiDUsoLetti>;

/**
 * Lettura dei casi d'uso della decisione 04 (diagrammi e testo, uniti per identificativo), nella forma che serve alle
 * discrepanze degli ingressi: un'occorrenza per ogni caso d'uso di ogni diagramma e una per ogni testo, con il nome,
 * che serve a RF-31 per gli identificativi usati da casi d'uso con nomi diversi. Le richieste di giudizio usano lo
 * stesso testo, letto una volta sola (docs#215, «Lettore predefinito», punto 2).
 */
export async function lettoreCasiDUso(documenti: readonly Documento[]): Promise<CasiDUsoLetti> {
  const { attori, casiDUso, relazioni, testi, errori } = await leggiCasiDUsoUniti(documenti);
  return {
    casiNeiDiagrammi: casiDUso.flatMap(({ id, occorrenze }) =>
      occorrenze.map(({ file, riga, nome }) => ({ id, nome, file, riga })),
    ),
    sezioniDiTesto: testi.map(({ id, nome, file, riga }) => ({ id, nome, file, riga })),
    errori,
    testi: ordinaCasiDUso(testi),
    attori,
    relazioni,
  };
}

/** Risultato della lettura, con le parti della tabella della decisione 04. */
export interface IngressiLettiCompleti {
  readonly configurazione: Configurazione;
  readonly casiDUso: CasiDUsoLetti;
  readonly requisiti: readonly Requisito[];
  /** Requisiti delle sezioni REMOVED e RENAMED delle specifiche delta (decisione 05). */
  readonly rimossiORinominati: readonly RequisitoRimossoORinominato[];
  /** Requisiti in vigore nel progetto e in ogni change non archiviato (RF-130, RF-169; decisione 05). */
  readonly requisitiInVigore: RequisitiInVigore;
  readonly change: readonly ChangeLetto[];
  readonly mancanti: readonly IngressoMancante[];
  /** Marcatori del codice TypeScript con la parte collegata, in ordine di file e riga (decisione 05; RF-27, RF-28). */
  readonly marcatori: readonly Marcatore[];
  /** Errori dei lettori e file che non si leggono, in ordine di file e riga (RF-30, RQ-1). */
  readonly errori: readonly ErroreLettura[];
  readonly discrepanze: readonly DiscrepanzaIngressi[];
  readonly avvisi: readonly Avviso[];
}

export type EsitoLettura =
  | { readonly stato: "letti"; readonly ingressi: IngressiLettiCompleti }
  | Exclude<EsitoConfigurazione, { readonly stato: "letta" }>;

export type LeggiTesto = (file: string) => Promise<string>;

// Un file salvato in UTF-8 con BOM (per esempio da PowerShell 5) comincia con U+FEFF, che non fa parte del testo.
const leggiDalDisco: LeggiTesto = async (file) => {
  const testo = await readFile(file, "utf8");
  return testo.charCodeAt(0) === 0xfeff ? testo.slice(1) : testo;
};

// Errori del file system più comuni, detti in italiano: il messaggio di Node.js è in inglese e ripete il percorso assoluto.
const MOTIVI_FILE_SYSTEM: Readonly<Record<string, string>> = {
  EACCES: "permesso negato",
  EPERM: "operazione non permessa",
  EISDIR: "è una cartella",
  ENOENT: "il file non esiste più",
  EBUSY: "il file è in uso",
  EMFILE: "troppi file aperti",
  ELOOP: "collegamenti simbolici in ciclo",
};

/** Perché un file non si legge, con il codice dell'errore; senza codice, il messaggio dell'errore. */
function motivoFileSystem(errore: unknown): string {
  const codice = (errore as NodeJS.ErrnoException).code;
  if (codice === undefined) return (errore as Error).message;
  const motivo = MOTIVI_FILE_SYSTEM[codice];
  return motivo === undefined ? codice : `${motivo} (${codice})`;
}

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
    return { stato: "non valida", errori: [`${FILE_CONFIGURAZIONE} non si legge: ${motivoFileSystem(errore)}`] };
  }
  return analizzaConfigurazione(testo);
}

const CAPACITA = /(?:^|\/)specs\/([^/]+)\/spec\.md$/;

/** Legge gli ingressi del progetto con radice `radice`; i casi d'uso con `lettoreCasiDUso`, se non se ne passa un altro. */
export async function leggiIngressi(
  radice: string,
  leggiCasiDUso: LettoreCasiDUso = lettoreCasiDUso,
): Promise<EsitoLettura> {
  const esito = await leggiConfigurazione(radice);
  if (esito.stato !== "letta") return esito;
  const { configurazione } = esito;
  const file = await cercaIngressi(radice, configurazione);
  // i collegamenti simbolici che non si leggono sono già errori di lettura (decisione 04)
  const errori: ErroreLettura[] = [...file.errori];

  /** Testo di un file relativo alla radice; se non si legge, un errore di lettura e nessun testo (RF-30). */
  const documento = async (relativo: string): Promise<Documento | undefined> => {
    try {
      return { file: relativo, testo: await leggiDalDisco(path.join(radice, relativo)) };
    } catch (errore) {
      // limite noto: un file che non si legge non ha una riga precisa, si indica la prima
      errori.push({ file: relativo, riga: 1, motivo: `il file non si legge: ${motivoFileSystem(errore)}` });
      return undefined;
    }
  };
  const documenti = async (elenco: readonly string[]): Promise<Documento[]> =>
    (await Promise.all(elenco.map(documento))).filter((d): d is Documento => d !== undefined);

  const casiDUso = await leggiCasiDUso(await documenti(file.casiDUso));
  errori.push(...casiDUso.errori);

  // specifiche principali, poi le delta di ogni change in ordine di nome, come in OpenSpec
  const requisiti: Requisito[] = [];
  const rimossiORinominati: RequisitoRimossoORinominato[] = [];
  const leggiSpecifiche = async (elenco: readonly string[], change?: string): Promise<void> => {
    for (const d of await documenti(elenco)) {
      const capacita = CAPACITA.exec(d.file)?.[1] ?? "";
      const letto = leggiSpecifica(d.testo, { file: d.file, capacita, ...(change === undefined ? {} : { change }) });
      requisiti.push(...letto.requisiti);
      rimossiORinominati.push(...letto.rimossiORinominati);
      errori.push(...letto.errori);
    }
  };
  await leggiSpecifiche(file.specifiche);
  const change: ChangeLetto[] = [];
  const avvisi: Avviso[] = [];
  for (const c of file.change) {
    await leggiSpecifiche(c.specifiche, c.nome);
    // un documento mancante resta tra gli ingressi mancanti (RF-29) e si legge quello presente (RF-146)
    if (c.proposal === undefined && c.design === undefined) continue;
    const proposal = c.proposal === undefined ? undefined : await documento(c.proposal);
    const design = c.design === undefined ? undefined : await documento(c.design);
    // un documento che c'è ma non si legge è un errore di lettura, non un ingresso mancante: il change si legge con
    // l'altro (RF-30, decisione 04; docs#215 punto 7)
    const nonLetti = [
      ...(c.proposal !== undefined && proposal === undefined ? ["proposal.md"] : []),
      ...(c.design !== undefined && design === undefined ? ["design.md"] : []),
    ];
    const letto = leggiChange(c.nome, proposal, design);
    change.push(nonLetti.length ? { ...letto.change, nonLetti } : letto.change);
    errori.push(...letto.errori);
    avvisi.push(...letto.avvisi);
  }

  // ogni `.ts` va al lettore del codice TypeScript (decisione 05): un file con un errore di sintassi si esclude, quindi
  // senza marcatori, e un marcatore senza codice dopo è un errore che lascia gli altri (RF-30)
  const marcatori: Marcatore[] = [];
  for (const d of await documenti(file.codice)) {
    const letto = leggiCodiceTypeScript(d.testo, d.file);
    marcatori.push(...letto.marcatori);
    errori.push(...letto.errori);
  }
  marcatori.sort(confrontaPosizioni);

  return {
    stato: "letti",
    ingressi: {
      configurazione,
      casiDUso,
      requisiti,
      rimossiORinominati,
      requisitiInVigore: calcolaRequisitiInVigore(requisiti, rimossiORinominati, file.change.map((c) => c.nome)),
      change,
      mancanti: file.mancanti,
      marcatori,
      errori: errori.sort((a, b) => confrontaPosizioni(a, b) || confronta(a.motivo, b.motivo)),
      discrepanze: calcolaDiscrepanzeIngressi({
        casiNeiDiagrammi: casiDUso.casiNeiDiagrammi,
        sezioniDiTesto: casiDUso.sezioniDiTesto,
        requisiti,
        casiDUsoMancanti: file.mancanti.some((m) => m.tipo === "casiDUso"),
        marcatori,
        openspecMancante: file.mancanti.some((m) => m.tipo === "openspec" && m.file === undefined),
      }),
      avvisi,
    },
  };
}

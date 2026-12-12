// Verifica di un change registrata (RF-76, RF-144) e suo riepilogo (RF-78, RF-151, RF-152). Fa parte della Verifica
// di un change (decisione 04: «calcola esiti e discrepanze, registra, fa il riepilogo»; sequenza registra(verifica)),
// con il formato del Registro della decisione 02. Le categorie delle segnalazioni sono quelle della tabella
// «Segnalazioni e loro categoria» dell'Analisi dei Requisiti (A16).

import {
  calcolaEsiti,
  componiRapporto,
  controllaGiudizi,
  daGiudicare,
  leggiPerConfronto,
  preparaConfronto,
  type EsitoConfronto,
  type LetturaPronta,
} from "./confronto.ts";
import { MemoriaVerifiche } from "./memoria-verifiche.ts";
import { NON_TROVATO_NELLA_PROPOSTA, riepilogoVerificaChange } from "./riepilogo-change.ts";
import { esitoTentativo } from "./tentativi-giudizio.ts";
import { registraVerifica, type Discrepanza, type Verifica } from "./verifiche.ts";

/** Tipi delle discrepanze della verifica di un change, oltre a quella di RF-146 e a quelle degli ingressi. */
export const INCOERENTE = "documento o requisito del change incoerente con il caso d'uso";
export const PARZIALMENTE_COPERTO = "caso d'uso parzialmente coperto";
export const NON_DETERMINABILE = "rispondenza non determinabile";
export const COLLEGAMENTO_NON_PERTINENTE = "collegamento non pertinente";

/** Documenti del change: gli altri elementi collegati sono requisiti, che dichiarano il caso d'uso. */
const DOCUMENTI = ["proposal.md", "design.md"];

/**
 * Verifica di tipo `change` dagli esiti dei casi d'uso e dalle segnalazioni della lettura (funzione pura). L'ordine di
 * esiti e discrepanze è quello delle richieste, quindi uguale a ogni verifica degli stessi file (RQ-1).
 */
export function verificaDelChange(lettura: LetturaPronta, esiti: readonly EsitoConfronto[], data: string): Verifica {
  const discrepanze: Discrepanza[] = [];
  const avvisi: string[] = [];
  for (const e of esiti) {
    const nome = e.titolo ? `${e.casoDUso} ${e.titolo}` : e.casoDUso;
    if (e.giudizio === undefined) {
      // il motivo del giudizio non ottenuto va anche nell'avviso (RF-57, RF-58; decisione 04)
      avvisi.push(e.nonOttenuto === undefined ? `caso d'uso non giudicato: ${nome}` : `caso d'uso non giudicato: ${nome}: ${e.nonOttenuto}`);
      continue;
    }
    if (e.nonTrovato) discrepanze.push({ tipo: NON_TROVATO_NELLA_PROPOSTA, gravita: "alta", descrizione: nome });
    for (const g of e.giudizio.elementi) {
      if (g.esito === "incoerente") {
        discrepanze.push({ tipo: INCOERENTE, gravita: "alta", descrizione: `${nome}: ${g.elemento}: ${g.motivazione}` });
      } else if (g.esito === "non pertinente" && !DOCUMENTI.includes(g.elemento)) {
        // un requisito dichiara il caso d'uso con «Casi d'uso:», ma non lo tratta
        discrepanze.push({ tipo: COLLEGAMENTO_NON_PERTINENTE, gravita: "media", descrizione: `${nome}: ${g.elemento}: ${g.motivazione}` });
      }
    }
    if (e.esito === "parzialmente coperto") {
      const passi = e.giudizio.nonRiportati.join(", ");
      discrepanze.push({ tipo: PARZIALMENTE_COPERTO, gravita: "media", descrizione: `${nome}: passi e scenari non riportati: ${passi}` });
    }
    if (e.esito === "non determinabile") discrepanze.push({ tipo: NON_DETERMINABILE, gravita: "media", descrizione: nome });
  }
  return {
    data,
    tipo: "change",
    ambito: lettura.change,
    esiti: esiti.map((e) => ({ id: e.casoDUso, esito: e.esito, motivazione: motivazione(e) })),
    discrepanze: [...discrepanze, ...lettura.segnalazioni.discrepanze],
    avvisi: [...avvisi, ...lettura.segnalazioni.avvisi],
  };
}

/** Motivazione dell'esito di un caso d'uso: i giudizi dei suoi elementi e i passi non riportati. */
function motivazione(e: EsitoConfronto): string {
  if (e.giudizio === undefined) {
    return e.nonOttenuto === undefined ? "Nessun giudizio di rispondenza ottenuto per questo caso d'uso." : `Giudizio non ottenuto: ${e.nonOttenuto}.`;
  }
  const elementi = e.giudizio.elementi.map((g) => `${g.elemento}: ${g.esito}, ${g.motivazione}`);
  const nonRiportati = e.giudizio.nonRiportati.length ? [`passi e scenari non riportati: ${e.giudizio.nonRiportati.join(", ")}`] : [];
  return [...elementi, ...nonRiportati].join("; ");
}

export interface ConfrontoRegistrato {
  readonly rapporto: string;
  readonly riepilogo: string;
  /** File della verifica nel Registro. */
  readonly file: string;
  readonly nonTrovati: string[];
}

/** Esito del secondo tool: verifica registrata, giudizi da completare, oppure nessuna preparazione in memoria. */
export type ConclusioneVerifica =
  | ({ readonly stato: "registrata" } & ConfrontoRegistrato)
  | { readonly stato: "da completare" | "non preparata"; readonly testo: string };

/**
 * Verifica di un change (decisione 04): tiene in memoria, tra i due tool, la preparazione di ogni change e i giudizi;
 * conta le risposte per caso d'uso (RF-56, RF-57) e registra la verifica quando ogni caso d'uso da giudicare ha un
 * giudizio accettato o non ottenuto. Il Plugin ne crea una sola istanza, condivisa dai due tool.
 */
export class VerificaChange {
  readonly #memoria = new MemoriaVerifiche();

  /** Primo tool: legge gli ingressi, ricorda la preparazione del change e restituisce il materiale del confronto. */
  async preparaVerifica(radice: string, change: string): Promise<string> {
    const lettura = await leggiPerConfronto(radice, change);
    if (lettura.stato === "ferma") return lettura.messaggio;
    this.#memoria.ricorda(radice, lettura);
    return preparaConfronto(lettura);
  }

  /**
   * Secondo tool: controlla i giudizi sui testi mandati dal primo, senza rileggere gli ingressi (RF-55). Tiene quelli
   * accettati; un caso d'uso con un giudizio non accettato si rimanda una volta (RF-56), poi il giudizio non è ottenuto
   * (RF-57). Una risposta che non è un elenco si rifiuta senza contare.
   */
  async concludiVerifica(radice: string, change: string, risposta: unknown, data: string = new Date().toISOString()): Promise<ConclusioneVerifica> {
    const inCorso = this.#memoria.verifica(radice, change);
    if (inCorso === undefined) {
      return {
        stato: "non preparata",
        testo: `Nessuna preparazione in corso del change ${change}: richiama speccheck_prepara_confronto con lo stesso progetto e change. Non è stato registrato niente.`,
      };
    }
    const { lettura, accettati, nonOttenuti } = inCorso;
    const chiusi = new Map<string, string>([
      ...[...accettati.keys()].map((id): [string, string] => [id, "ha già un giudizio accettato, che resta valido"]),
      ...[...nonOttenuti.keys()].map((id): [string, string] => [id, "ha già il giudizio non ottenuto dopo la nuova richiesta"]),
    ]);
    const daChiudere = lettura.richieste.filter((r) => !chiusi.has(r.casoDUso));
    const controllo = controllaGiudizi(daChiudere, risposta, chiusi);
    for (const giudizio of controllo.accettati) accettati.set(giudizio.casoDUso, giudizio);
    const daRimandare = new Map<string, readonly string[]>();
    for (const [id, problemi] of controllo.problemi) {
      const esito = esitoTentativo(this.#memoria.nuovoTentativo(radice, change, id) ?? 1, problemi);
      if (esito.stato === "non ottenuto") nonOttenuti.set(id, esito.motivo);
      else if (esito.stato === "da ripetere") daRimandare.set(id, esito.problemi);
    }
    const mancanti = lettura.richieste.filter(daGiudicare).filter((r) => !accettati.has(r.casoDUso) && !nonOttenuti.has(r.casoDUso));
    if (mancanti.length > 0) {
      return { stato: "da completare", testo: testoDaCompletare(change, [...accettati.keys()], daRimandare, mancanti.map((r) => r.casoDUso), controllo.nonAttribuibili, nonOttenuti) };
    }
    const richieste = lettura.richieste.map((r) => {
      const motivo = nonOttenuti.get(r.casoDUso);
      return motivo === undefined ? r : { ...r, nonOttenuto: motivo };
    });
    const conclusa = { ...lettura, richieste };
    const registrata = await registraConclusione(radice, conclusa, calcolaEsiti(richieste, [...accettati.values()]), data);
    this.#memoria.dimentica(radice, change);
    return { stato: "registrata", ...registrata };
  }
}

/** Risposta del secondo tool finché manca un giudizio: niente è registrato, e si dice che cosa rimandare (RF-56). */
function testoDaCompletare(
  change: string,
  accettati: readonly string[],
  daRimandare: ReadonlyMap<string, readonly string[]>,
  mancanti: readonly string[],
  ignorate: readonly string[],
  nonOttenuti: ReadonlyMap<string, string>,
): string {
  const daGiudicare = mancanti.filter((id) => !daRimandare.has(id));
  const righe = [
    `# Giudizi da completare: change ${change}`,
    "",
    "La verifica non è ancora registrata: si registra quando ogni caso d'uso da giudicare ha un giudizio accettato o non ottenuto.",
    "Richiama speccheck_rapporto_confronto con i soli casi d'uso indicati qui sotto: i giudizi già accettati restano validi.",
    "",
    `Giudizi accettati: ${accettati.length ? accettati.join(", ") : "nessuno"}.`,
  ];
  if (daRimandare.size > 0) {
    righe.push("", "## Da correggere e rimandare, una volta sola", "");
    righe.push("Se anche la nuova risposta non è accettata, il giudizio del caso d'uso risulta non ottenuto (RF-57).", "");
    for (const [id, problemi] of daRimandare) righe.push(`- ${id}:`, ...problemi.map((p) => `  - ${p}`));
  }
  if (daGiudicare.length > 0) righe.push("", "## Ancora da giudicare", "", ...daGiudicare.map((id) => `- ${id}: nessun giudizio ricevuto.`));
  if (ignorate.length > 0) righe.push("", "## Voci ignorate", "", ...ignorate.map((v) => `- ${v}`));
  if (nonOttenuti.size > 0) righe.push("", "## Giudizi non ottenuti", "", ...[...nonOttenuti].map(([id, motivo]) => `- ${id}: ${motivo}`));
  return righe.join("\n") + "\n";
}

/** Registra la verifica del change dagli esiti e ne dà rapporto e riepilogo (RF-76, RF-144, RF-151). */
async function registraConclusione(radice: string, lettura: LetturaPronta, esiti: readonly EsitoConfronto[], data: string): Promise<ConfrontoRegistrato> {
  const verifica = verificaDelChange(lettura, esiti, data);
  const file = await registraVerifica(radice, verifica);
  return {
    rapporto: componiRapporto(lettura, esiti),
    riepilogo: riepilogoVerificaChange(verifica),
    file,
    nonTrovati: esiti.filter((e) => e.nonTrovato).map((e) => e.casoDUso),
  };
}

// Verifica di un change registrata (RF-76, RF-144) e suo riepilogo (RF-78, RF-151, RF-152). Fa parte della Verifica
// di un change (decisione 04: «calcola esiti e discrepanze, registra, fa il riepilogo»; sequenza registra(verifica)),
// con il formato del Registro della decisione 02. Le categorie delle segnalazioni sono quelle della tabella
// «Segnalazioni e loro categoria» dell'Analisi dei Requisiti (A16).

import { calcolaEsiti, componiRapporto, validaGiudizi, type EsitoConfronto, type LetturaPronta } from "./confronto.ts";
import { NON_TROVATO_NELLA_PROPOSTA, riepilogoVerificaChange } from "./riepilogo-change.ts";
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
      avvisi.push(`caso d'uso non giudicato: ${nome}`);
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
  if (e.giudizio === undefined) return "Nessun giudizio di rispondenza ottenuto per questo caso d'uso.";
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

/**
 * Controlla i giudizi, calcola gli esiti, registra la verifica del change e ne dà rapporto e riepilogo (RF-76, RF-144,
 * RF-151). Con giudizi rifiutati si ferma con l'errore di `validaGiudizi`, prima di registrare.
 */
export async function concludiERegistra(
  radice: string,
  lettura: LetturaPronta,
  risposta: unknown,
  data: string = new Date().toISOString(),
): Promise<ConfrontoRegistrato> {
  const esiti = calcolaEsiti(lettura.richieste, validaGiudizi(lettura.richieste, risposta));
  const verifica = verificaDelChange(lettura, esiti, data);
  const file = await registraVerifica(radice, verifica);
  return {
    rapporto: componiRapporto(lettura, esiti),
    riepilogo: riepilogoVerificaChange(verifica),
    file,
    nonTrovati: esiti.filter((e) => e.nonTrovato).map((e) => e.casoDUso),
  };
}

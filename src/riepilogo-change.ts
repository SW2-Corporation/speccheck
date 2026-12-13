// Riepilogo della verifica di un change (RF-151) con l'indicazione di non applicarlo se ci sono discrepanze alte
// (RF-152). Fa parte della Verifica di un change (decisione 04) e parte da una verifica del Registro (decisione 02).

import { GRAVITA, riepilogoVerifica, type Verifica } from "./verifiche.ts";

/** Tipo della discrepanza alta di RF-146. */
export const NON_TROVATO_NELLA_PROPOSTA = "caso d'uso non trovato nella proposta";

/** Indicazione di RF-152. */
export const NON_APPLICARE = "Non applicare il change finché le discrepanze alte non sono risolte.";

/**
 * Riepilogo testuale della verifica di un change: quello di RF-78, poi gli esiti dei casi d'uso con le motivazioni,
 * i casi d'uso non trovati nella proposta, le discrepanze per gravità e, se ce n'è una alta, l'indicazione di RF-152.
 */
export function riepilogoVerificaChange(verifica: Verifica): string {
  if (verifica.tipo !== "change") throw new Error(`Non è la verifica di un change: ${verifica.tipo}`);
  const nonTrovati = verifica.discrepanze.filter((d) => d.tipo === NON_TROVATO_NELLA_PROPOSTA).map((d) => d.descrizione);
  const discrepanze = [...verifica.discrepanze].sort((a, b) => GRAVITA.indexOf(a.gravita) - GRAVITA.indexOf(b.gravita));
  return [
    riepilogoVerifica(verifica),
    "Esiti dei casi d'uso:",
    ...(verifica.esiti.length ? verifica.esiti.map((e) => `- ${e.id} ${e.esito}: ${unaRiga(e.motivazione)}`) : ["- nessuno"]),
    `Casi d'uso non trovati nella proposta: ${nonTrovati.length ? nonTrovati.join(", ") : "nessuno"}`,
    "Discrepanze:",
    ...(discrepanze.length ? discrepanze.map((d) => `- ${d.gravita}: ${d.tipo}: ${unaRiga(d.descrizione)}`) : ["- nessuna"]),
    ...(discrepanze.some((d) => d.gravita === "alta") ? [NON_APPLICARE] : []),
  ].join("\n");
}

/** Una voce per riga: gli a capo (anche il solo CR e i separatori Unicode) diventano spazi. */
export function unaRiga(testo: string): string {
  return testo.replace(/\s*[\r\n\u2028\u2029]\s*/g, " ").trim();
}

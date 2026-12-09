// Controllo delle citazioni di un giudizio di rispondenza (RF-55): fa parte del controllo del giudizio del secondo tool
// della Verifica di un change (decisione 04). Regola del confronto: punto 11 della risposta del progettista nella
// SW2-Corporation/docs#215. Calcolato senza il disco e senza il modello (vincolo CV-3).

/** Parole minime di una citazione (SW2-Corporation/docs#215, punto 11). */
export const PAROLE_MINIME_CITAZIONE = 3;

/**
 * Testo pronto per il confronto, uguale per citazioni e testi inviati: senza `*` e `` ` ``, che il modello spesso
 * lascia cadere copiando il Markdown, e con ogni sequenza di spazi e di a capo ridotta a uno spazio. Parole, maiuscole
 * e punteggiatura restano come sono, perché RF-55 chiede citazioni testuali.
 */
export function testoConfrontabile(testo: string): string {
  return testo.replace(/[*`]/g, "").replace(/\s+/g, " ");
}

/**
 * Problemi delle `citazioni` di un giudizio rispetto ai `testi` della richiesta di quel caso d'uso (RF-55): ogni
 * citazione deve comparire in uno dei testi e avere almeno PAROLE_MINIME_CITAZIONE parole. Un problema per regola non
 * rispettata, nell'ordine delle citazioni; elenco vuoto se le citazioni vanno bene.
 */
export function problemiCitazioni(citazioni: readonly string[], testi: readonly string[]): string[] {
  const confrontabili = testi.map(testoConfrontabile);
  const problemi: string[] = [];
  for (const citazione of citazioni) {
    // gli spazi agli estremi della citazione non sono parole da cercare
    const cercata = testoConfrontabile(citazione).trim();
    const parole = cercata === "" ? 0 : cercata.split(" ").length;
    if (parole < PAROLE_MINIME_CITAZIONE) {
      problemi.push(`citazione «${citazione}» con meno di ${PAROLE_MINIME_CITAZIONE} parole`);
    }
    if (!confrontabili.some((testo) => testo.includes(cercata))) {
      problemi.push(`citazione «${citazione}» assente dai testi inviati`);
    }
  }
  return problemi;
}

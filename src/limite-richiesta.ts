// Limite di dimensione dei testi di una richiesta di giudizio (RF-58), calcolato senza il modello (vincolo CV-3).
// Fa parte della Verifica di un change (decisione 04: «Se i testi superano il limite di dimensione, la richiesta non
// parte e il giudizio risulta non ottenuto»; «Il limite di dimensione di RF-58 è fisso nel codice»).

/**
 * Limite in caratteri (code point Unicode) dei testi di una richiesta: valore prudente per i modelli open-weight in
 * locale, che si potrà alzare dopo le prove (docs#215, punto 12).
 */
export const LIMITE_CARATTERI_RICHIESTA = 32_000;

export type EsitoLimite =
  | { readonly stato: "entro il limite"; readonly caratteri: number }
  | { readonly stato: "non ottenuto"; readonly caratteri: number; readonly motivo: string };

/**
 * Dice se una richiesta può partire. `testi` sono tutti i testi che la richiesta di un caso d'uso invia: attori,
 * relazioni e testo del caso d'uso, `proposal.md` senza la sezione dei casi d'uso, `design.md` e testo dei requisiti
 * collegati, senza le istruzioni della skill (docs#215, punto 12). Oltre il limite il giudizio non è ottenuto (RF-58).
 */
export function controllaLimite(testi: readonly string[]): EsitoLimite {
  let caratteri = 0;
  for (const testo of testi) for (const _ of testo) caratteri++;
  if (caratteri <= LIMITE_CARATTERI_RICHIESTA) return { stato: "entro il limite", caratteri };
  return {
    stato: "non ottenuto",
    caratteri,
    motivo: `testi della richiesta di ${caratteri} caratteri, oltre il limite di ${LIMITE_CARATTERI_RICHIESTA} (RF-58)`,
  };
}

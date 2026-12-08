// Tentativi di un giudizio di rispondenza nella Verifica di un change (decisione 04): il secondo tool controlla il
// giudizio (RF-55); se il controllo fallisce, l'agente lo ripete una volta indicando che cosa non va (RF-56); se
// fallisce di nuovo, il giudizio non si registra e si annota che non è stato ottenuto, con il motivo (RF-57).
// Calcolato senza il modello (vincolo CV-3).

/** Risposte del modello ammesse per un giudizio: la prima e una sola nuova richiesta (RF-56). */
export const TENTATIVI_MASSIMI = 2;

export type EsitoTentativo =
  | { readonly stato: "accettato" }
  | { readonly stato: "da ripetere"; readonly problemi: readonly string[] }
  | { readonly stato: "non ottenuto"; readonly motivo: string };

/**
 * Che cosa fare della risposta numero `tentativo` (1 la prima, 2 la nuova richiesta), dati i `problemi` trovati dal
 * controllo del giudizio (RF-55): senza problemi il giudizio è accettato; alla prima risposta la richiesta si ripete
 * con i problemi; alla seconda il giudizio non è ottenuto e il motivo elenca i problemi.
 */
export function esitoTentativo(tentativo: number, problemi: readonly string[]): EsitoTentativo {
  if (!Number.isInteger(tentativo) || tentativo < 1 || tentativo > TENTATIVI_MASSIMI) {
    throw new RangeError(`tentativo ${tentativo} non ammesso: le risposte sono al massimo ${TENTATIVI_MASSIMI} (RF-56)`);
  }
  if (problemi.length === 0) return { stato: "accettato" };
  if (tentativo < TENTATIVI_MASSIMI) return { stato: "da ripetere", problemi };
  return { stato: "non ottenuto", motivo: `giudizio non accettato neppure dopo la nuova richiesta: ${problemi.join("; ")}` };
}

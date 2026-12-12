// Comando /speccheck-ultima-verifica (RV-35; decisione 04, «Comando e blocco»): riepilogo (RF-78) dell'ultima
// verifica registrata o, con il nome di un change, dell'ultima verifica del change (decisione 02).
// Fa parte della Verifica di un change: il Plugin registra il comando e non ha logica propria.

import { riepilogoVerifica, ultimaVerificaDiUnChange, type Verifica } from "./verifiche.ts";

/** Nome del comando (decisione 04). */
export const COMANDO_ULTIMA_VERIFICA = "speccheck-ultima-verifica";

/** Nome del change scritto dopo il comando, se c'è. */
export function changeDelComando(testo: string): string | undefined {
  // con l'API OpenCode 2.3.2 passa solo gli argomenti (prova del 2026-12-10, test RV-35 di test/opencode.test.ts);
  // limite noto: il testo che passa la TUI è da provare, quindi si accetta anche con il nome del comando davanti
  const parole = testo.trim().split(/\s+/).filter((p) => p !== "");
  if (parole[0] === `/${COMANDO_ULTIMA_VERIFICA}`) parole.shift();
  return parole.length > 0 ? parole.join(" ") : undefined;
}

/** Testo che il comando mostra: le verifiche sono quelle del Registro, già in ordine di data. */
export function testoUltimaVerifica(verifiche: readonly Verifica[], change?: string): string {
  const verifica = change === undefined ? verifiche.at(-1) : ultimaVerificaDiUnChange(verifiche, change);
  if (verifica !== undefined) return riepilogoVerifica(verifica);
  return change === undefined ? "Nessuna verifica registrata." : `Nessuna verifica registrata del change ${change}.`;
}

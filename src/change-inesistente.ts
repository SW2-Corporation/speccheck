// Change inesistente (RF-148) nella Verifica di un change (decisione 04): se il change indicato non è tra quelli letti
// dalla Lettura degli ingressi, la verifica si ferma con questa indicazione e non registra niente.

import type { IngressiLettiCompleti } from "./ingressi.ts";

/**
 * Indicazione di RF-148 se `change` non è tra i change letti, con l'elenco dei change letti nell'ordine della lettura;
 * `undefined` se il change esiste e la verifica può proseguire. Il nome si confronta così com'è, come la cartella.
 */
export function changeInesistente(
  change: string,
  letti: readonly Pick<IngressiLettiCompleti["change"][number], "change">[],
): string | undefined {
  if (letti.some((c) => c.change === change)) return undefined;
  const elenco = letti.map((c) => c.change);
  return `Il change ${change} non esiste tra quelli letti. Change letti: ${elenco.length ? elenco.join(", ") : "nessuno"}.`;
}

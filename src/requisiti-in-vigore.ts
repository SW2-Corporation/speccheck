// Requisiti in vigore (RF-130, RF-169), parte di Lettura degli ingressi secondo la decisione 05, sezione «Requisiti in
// vigore»: dopo aver letto tutto, i requisiti in vigore in ogni change non archiviato e nel progetto. Funzione pura,
// senza memoria tra due letture (RQ-1).

import type { Requisito, RequisitoRimossoORinominato } from "./specifiche.ts";

/** Requisiti in vigore in un change non archiviato: le specifiche principali con le sole modifiche del change. */
export interface RequisitiInVigoreNelChange {
  readonly change: string;
  readonly requisiti: readonly Requisito[];
}

export interface RequisitiInVigore {
  /** Requisiti in vigore nelle verifiche del progetto (RF-130, RF-169). */
  readonly progetto: readonly Requisito[];
  /** Un elemento per ogni change non archiviato, nell'ordine ricevuto (RF-130). */
  readonly change: readonly RequisitiInVigoreNelChange[];
}

/**
 * Calcola i requisiti in vigore. `requisiti` sono quelli letti dalle specifiche principali (senza change) e dalle
 * delta (con change e operazione); `nomiChange` sono tutti i change non archiviati, anche quelli senza delta.
 * Un change tocca un requisito se lo aggiunge, lo modifica, lo rimuove o lo rinomina. Nel change le operazioni si
 * applicano nell'ordine di OpenSpec: rinominati, rimossi, modificati, aggiunti. Un rinominato vale come modificato,
 * con il nome di `TO:` e il testo delle specifiche principali, o del MODIFIED dello stesso change, che lo sostituisce.
 * Nel progetto un requisito toccato da un solo change vale come in quel change; toccato da più change vale come nelle
 * specifiche principali, e non vale se queste non lo contengono (RF-169).
 */
export function calcolaRequisitiInVigore(
  requisiti: readonly Requisito[],
  rimossiORinominati: readonly RequisitoRimossoORinominato[],
  nomiChange: readonly string[],
): RequisitiInVigore {
  // un identificativo ripetuto nelle specifiche principali è già una discrepanza degli ingressi: vale il primo
  const principali = new Map<string, Requisito>();
  for (const r of requisiti) if (r.change === undefined && !principali.has(r.id)) principali.set(r.id, r);

  const tocchi = new Map<string, Set<string>>();
  const tocca = (id: string, change: string) => tocchi.set(id, (tocchi.get(id) ?? new Set()).add(change));
  for (const r of requisiti) if (r.change !== undefined) tocca(r.id, r.change);
  for (const r of rimossiORinominati) tocca(r.id, r.change);

  const progetto = new Map(principali);
  const change = nomiChange.map((nome) => {
    const delta = requisiti.filter((r) => r.change === nome);
    const altri = rimossiORinominati.filter((r) => r.change === nome);
    const inVigore = new Map(principali);
    for (const r of altri) {
      const base = inVigore.get(r.id);
      if (r.operazione === "rinominato" && base !== undefined && r.nome !== undefined) {
        inVigore.set(r.id, { ...base, nome: r.nome });
      }
    }
    for (const r of altri) if (r.operazione === "rimosso") inVigore.delete(r.id);
    for (const r of delta) if (r.operazione !== "aggiunto") inVigore.set(r.id, r);
    for (const r of delta) if (r.operazione === "aggiunto") inVigore.set(r.id, r);

    for (const id of new Set([...altri, ...delta].map((r) => r.id))) {
      if (tocchi.get(id)?.size !== 1) continue;
      const inVigoreNelChange = inVigore.get(id);
      if (inVigoreNelChange === undefined) progetto.delete(id);
      else progetto.set(id, inVigoreNelChange);
    }
    return { change: nome, requisiti: [...inVigore.values()] };
  });
  return { progetto: [...progetto.values()], change };
}

// Casi d'uso da cercare (RF-155) ed elementi delle specifiche collegati a ognuno (RF-145) nella verifica di un change.
// Fa parte della Verifica di un change (decisione 04: una richiesta per caso d'uso, con i soli testi di quel caso d'uso)
// e parte dal risultato della Lettura degli ingressi.

import type { IngressiLettiCompleti } from "./ingressi.ts";

type ChangeLetto = IngressiLettiCompleti["change"][number];
type Requisito = IngressiLettiCompleti["requisiti"][number];
type Documento = NonNullable<ChangeLetto["design"]>;

/** Elementi delle specifiche collegati a un caso d'uso da cercare. */
export interface ElementiCollegati {
  readonly casoUso: string;
  /** `proposal.md` senza la sua sezione dei casi d'uso. */
  readonly proposal: Documento;
  /** Manca se il change non ha `design.md` (ingresso mancante): il caso d'uso si giudica con gli elementi presenti. */
  readonly design?: Documento;
  /** Requisiti delle specifiche delta del change che dichiarano il caso d'uso, nell'ordine della lettura. */
  readonly requisiti: readonly Requisito[];
}

/**
 * Per ogni caso d'uso da cercare, nell'ordine, gli elementi collegati. Nel PoC non c'è la pre-proposta, quindi i casi
 * d'uso da cercare sono quelli della sezione dei casi d'uso di `proposal.md` (RF-155), e nemmeno la deduzione, quindi i
 * requisiti collegati sono solo quelli che dichiarano il caso d'uso (RF-145, decisione 04).
 */
export function elementiCollegati(change: ChangeLetto, requisiti: readonly Requisito[]): ElementiCollegati[] {
  const proposal = change.proposalSenzaCasiUso;
  // senza `proposal.md` il change non ha casi d'uso da cercare
  if (proposal === undefined) return [];
  return change.casiUso.map((casoUso) => ({
    casoUso,
    proposal,
    ...(change.design === undefined ? {} : { design: change.design }),
    requisiti: requisiti.filter((r) => r.change === change.change && r.casiUso.includes(casoUso)),
  }));
}

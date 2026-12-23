// Discrepanze degli ingressi (RF-31–RF-34, RF-131, RF-158): le calcola la lettura degli ingressi dopo aver letto tutti i file.
// Funzione pura: riceve quello che i lettori hanno trovato e non legge il disco.

import { confronta, confrontaPosizioni, normalizzaNome } from "./casi-d-uso.ts";
import type { Requisito } from "./specifiche.ts";

export type TipoDiscrepanza =
  | "identificativo duplicato"
  | "caso d'uso senza testo"
  | "testo di un caso d'uso assente dai diagrammi"
  | "caso d'uso dichiarato inesistente"
  | "caso d'uso inesistente nella proposta"
  | "requisito in più change";

export interface Posizione {
  readonly file: string;
  readonly riga: number;
}

/** Un caso d'uso trovato in un diagramma, oppure una sezione di testo di un caso d'uso. */
export interface Occorrenza extends Posizione {
  readonly id: string;
  /** Nome senza l'identificativo: dall'etichetta del diagramma o dal titolo del testo. Senza nome non si confronta. */
  readonly nome?: string;
}

/** Un caso d'uso della sezione dei casi d'uso di un `proposal.md`, con il suo change (RF-131). */
export interface CasoDellaProposta extends Posizione {
  readonly change: string;
  readonly id: string;
}

export interface IngressiLetti {
  /** Casi d'uso dei diagrammi: lo stesso identificativo può comparire in più diagrammi. */
  readonly casiNeiDiagrammi: readonly Occorrenza[];
  /** Sezioni di testo dei casi d'uso, una per sezione. */
  readonly sezioniDiTesto: readonly Occorrenza[];
  readonly requisiti: readonly Requisito[];
  /** Casi d'uso delle sezioni dei casi d'uso dei `proposal.md` dei change (RF-131). */
  readonly casiDelleProposte?: readonly CasoDellaProposta[];
  /**
   * I casi d'uso sono un ingresso mancante (RF-29): RF-34 e RF-131 non si calcolano, l'unica causa è già l'avviso dell'ingresso
   * mancante e un problema tecnico non diventa una discrepanza di contenuto (A9; docs#215, punto 6).
   */
  readonly casiDUsoMancanti?: boolean;
}

export interface DiscrepanzaIngressi {
  readonly tipo: TipoDiscrepanza;
  /**
   * Per RF-34 il requisito e poi il caso d'uso inesistente; per RF-131 il change e poi il caso d'uso inesistente; per
   * RF-158 il requisito e poi i change, in ordine di nome; per gli altri tipi un solo identificativo.
   */
  readonly identificativi: readonly string[];
  readonly posizioni: readonly Posizione[];
}

const ORDINE_TIPI: readonly TipoDiscrepanza[] = [
  "identificativo duplicato",
  "caso d'uso senza testo",
  "testo di un caso d'uso assente dai diagrammi",
  "caso d'uso dichiarato inesistente",
  "caso d'uso inesistente nella proposta",
  "requisito in più change",
];

function raggruppa<T>(elementi: readonly T[], chiave: (elemento: T) => string): Map<string, T[]> {
  const gruppi = new Map<string, T[]>();
  for (const elemento of elementi) {
    const k = chiave(elemento);
    const gruppo = gruppi.get(k);
    if (gruppo) gruppo.push(elemento);
    else gruppi.set(k, [elemento]);
  }
  return gruppi;
}

function posizioni(elementi: readonly Posizione[]): Posizione[] {
  return elementi.map(({ file, riga }) => ({ file, riga })).sort(confrontaPosizioni);
}

/** Calcola le discrepanze degli ingressi in un ordine che non dipende dall'ordine degli ingressi (RQ-1). */
export function calcolaDiscrepanzeIngressi(ingressi: IngressiLetti): DiscrepanzaIngressi[] {
  const discrepanze: DiscrepanzaIngressi[] = [];
  const duplicato = (id: string, trovati: readonly Posizione[]) =>
    discrepanze.push({ tipo: "identificativo duplicato", identificativi: [id], posizioni: posizioni(trovati) });

  const diagrammi = raggruppa(ingressi.casiNeiDiagrammi, (c) => c.id);
  const testi = raggruppa(ingressi.sezioniDiTesto, (s) => s.id);
  // RF-31: lo stesso identificativo si unisce se il nome è uguale a meno degli spazi (A3, RF-23); con nomi diversi,
  // tra diagrammi o tra diagramma e titolo del testo, lo usano due casi d'uso (docs#215, punto 3), come con due
  // sezioni di testo. Una sola discrepanza per identificativo.
  const tutte = raggruppa([...ingressi.casiNeiDiagrammi, ...ingressi.sezioniDiTesto], (o) => o.id);
  for (const [id, occorrenze] of tutte) {
    const nomi = new Set(occorrenze.flatMap((o) => (o.nome === undefined ? [] : [normalizzaNome(o.nome)])));
    if (nomi.size > 1) duplicato(id, occorrenze);
    else if ((testi.get(id)?.length ?? 0) > 1) duplicato(id, testi.get(id)!);
  }
  // RF-31: due requisiti delle specifiche principali, o dello stesso change
  for (const requisiti of raggruppa(ingressi.requisiti, (r) => JSON.stringify([r.change ?? null, r.id])).values()) {
    if (requisiti.length > 1) duplicato(requisiti[0]!.id, requisiti);
  }

  // RF-32 e RF-33
  for (const [id, occorrenze] of diagrammi) {
    if (!testi.has(id)) discrepanze.push({ tipo: "caso d'uso senza testo", identificativi: [id], posizioni: posizioni(occorrenze) });
  }
  for (const [id, sezioni] of testi) {
    if (!diagrammi.has(id)) {
      discrepanze.push({ tipo: "testo di un caso d'uso assente dai diagrammi", identificativi: [id], posizioni: posizioni(sezioni) });
    }
  }
  // RF-34 e RF-131: un caso d'uso esiste se compare in un diagramma o ha una sezione di testo
  const esiste = (caso: string) => diagrammi.has(caso) || testi.has(caso);
  for (const requisito of ingressi.casiDUsoMancanti ? [] : ingressi.requisiti) {
    for (const caso of new Set(requisito.casiUso)) {
      if (esiste(caso)) continue;
      discrepanze.push({
        tipo: "caso d'uso dichiarato inesistente",
        identificativi: [requisito.id, caso],
        posizioni: [{ file: requisito.file, riga: requisito.riga }],
      });
    }
  }
  // RF-131, decisione 05: la parte della pre-proposta registrata arriva con il change mvp-pre-proposta
  for (const { change, id, file, riga } of ingressi.casiDUsoMancanti ? [] : (ingressi.casiDelleProposte ?? [])) {
    if (esiste(id)) continue;
    discrepanze.push({ tipo: "caso d'uso inesistente nella proposta", identificativi: [change, id], posizioni: [{ file, riga }] });
  }

  // RF-158 (decisione 05): un change tocca un requisito che le sue specifiche delta aggiungono, modificano, rimuovono
  // o rinominano; i requisiti senza change sono quelli delle specifiche principali
  const delta = ingressi.requisiti.filter((r) => r.change !== undefined);
  for (const [id, toccati] of raggruppa(delta, (r) => r.id)) {
    const change = [...new Set(toccati.map((r) => r.change!))].sort(confronta);
    if (change.length > 1) {
      discrepanze.push({ tipo: "requisito in più change", identificativi: [id, ...change], posizioni: posizioni(toccati) });
    }
  }

  return discrepanze.sort(
    (a, b) =>
      ORDINE_TIPI.indexOf(a.tipo) - ORDINE_TIPI.indexOf(b.tipo) ||
      confrontaPosizioni(a.posizioni[0]!, b.posizioni[0]!) ||
      confronta(a.identificativi.join(" "), b.identificativi.join(" ")),
  );
}

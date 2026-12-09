// Confronto tra i casi d'uso e un change di OpenSpec (decisione VE-2026-11-17.4).
// Il giudizio su ogni caso d'uso lo dà l'LLM, seguendo la skill speccheck-confronto.
// Questo modulo prepara il materiale per l'LLM, controlla la sua risposta e compone il rapporto.

import type { CasoDUso } from "./casi-d-uso.ts";
import type { Change } from "./change.ts";

/** I cinque esiti della decisione VE-2026-11-26.2. */
export const ESITI = ["coperto", "parzialmente coperto", "non coperto", "incoerente", "non determinabile"] as const;
export type Esito = (typeof ESITI)[number];

/** Esito che vuol dire "caso d'uso non trovato in proposal.md e design.md". */
export const NON_TROVATO: Esito = "non coperto";

export interface EsitoCasoDUso {
  readonly id: string;
  readonly esito: Esito;
  readonly motivazione: string;
}

const DEFINIZIONI: Readonly<Record<Esito, string>> = {
  "coperto": "proposal.md o design.md descrivono l'obiettivo del caso d'uso e gli scambi del suo scenario principale, con gli stessi attori.",
  "parzialmente coperto": "proposal.md o design.md descrivono l'obiettivo del caso d'uso, ma mancano passi dello scenario principale, scenari alternativi o attori secondari.",
  "non coperto": "né proposal.md né design.md descrivono l'obiettivo del caso d'uso.",
  "incoerente": "proposal.md o design.md trattano il caso d'uso ma descrivono un comportamento diverso, per esempio un altro attore, un altro dato o un altro esito.",
  "non determinabile": "i testi non bastano per scegliere uno degli altri esiti.",
};

/** Materiale in Markdown da dare all'LLM: istruzioni, casi d'uso, proposal.md e design.md. */
export function preparaConfronto(casi: readonly CasoDUso[], change: Change): string {
  const righe: string[] = [
    `# Confronto di SpecCheck: change ${change.nome}`,
    "",
    "## Istruzioni",
    "",
    `Per ognuno dei ${casi.length} casi d'uso scegli un esito, confrontandolo solo con proposal.md e design.md del change.`,
    "Non usare specs/, tasks.md né il codice. Un caso d'uso incluso o che estende un altro si giudica da solo.",
    "",
    "Esiti ammessi:",
    "",
    ...ESITI.map((esito) => `- \`${esito}\`: ${DEFINIZIONI[esito]}`),
    "",
    "La motivazione cita tra virgolette la frase di proposal.md o di design.md su cui si basa l'esito, con il nome del file.",
    "Per `non coperto` dice invece che cosa del caso d'uso manca in entrambi i file.",
    "",
    "Poi chiama lo strumento `speccheck_rapporto_confronto` con un esito per ogni caso d'uso:",
    "",
    "```json",
    JSON.stringify({ esiti: casi.map((caso) => ({ id: caso.id, esito: "…", motivazione: "…" })) }),
    "```",
    "",
    "## Casi d'uso",
    "",
  ];
  for (const caso of casi) {
    righe.push(`### ${caso.id} ${caso.titolo} (${caso.file})`, "", abbassaTitoli(caso.testo, 3), "");
  }
  righe.push("## proposal.md", "", abbassaTitoli(change.proposal, 2), "", "## design.md", "", abbassaTitoli(change.design, 2));
  return righe.join("\n") + "\n";
}

/** Abbassa di livello i titoli Markdown, così i file inclusi restano sotto la propria sezione. */
function abbassaTitoli(testo: string, livelli: number): string {
  const prefisso = "#".repeat(livelli);
  let inBlocco = false;
  return testo
    .split("\n")
    .map((riga) => {
      if (riga.startsWith("```")) inBlocco = !inBlocco;
      return !inBlocco && /^#{1,6} /.test(riga) ? prefisso + riga : riga;
    })
    .join("\n");
}

/**
 * Controlla la risposta dell'LLM: un esito ammesso e una motivazione per ogni caso d'uso,
 * senza identificativi sconosciuti né ripetuti. Restituisce gli esiti nell'ordine dei casi d'uso.
 */
export function validaEsiti(casi: readonly CasoDUso[], risposta: unknown): EsitoCasoDUso[] {
  if (!Array.isArray(risposta)) {
    throw new Error("Gli esiti devono essere un elenco di oggetti { id, esito, motivazione }");
  }
  const problemi: string[] = [];
  const conosciuti = new Set(casi.map((caso) => caso.id));
  const perId = new Map<string, EsitoCasoDUso>();
  const segnalati = new Set<string>();

  risposta.forEach((voce: unknown, i) => {
    const posizione = `esito ${i + 1}`;
    if (typeof voce !== "object" || voce === null) {
      problemi.push(`${posizione}: non è un oggetto`);
      return;
    }
    const { id, esito, motivazione } = voce as Record<string, unknown>;
    if (typeof id !== "string" || !conosciuti.has(id)) {
      problemi.push(`${posizione}: il caso d'uso ${String(id)} non esiste`);
      return;
    }
    if (perId.has(id)) {
      problemi.push(`${posizione}: ${id} ha già un esito`);
      return;
    }
    if (!ESITI.includes(esito as Esito)) {
      segnalati.add(id);
      problemi.push(`${posizione}: "${String(esito)}" non è un esito ammesso (${ESITI.join(", ")})`);
      return;
    }
    if (typeof motivazione !== "string" || motivazione.trim() === "") {
      segnalati.add(id);
      problemi.push(`${posizione}: ${id} non ha la motivazione`);
      return;
    }
    perId.set(id, { id, esito: esito as Esito, motivazione: motivazione.trim() });
  });

  for (const caso of casi) {
    if (!perId.has(caso.id) && !segnalati.has(caso.id)) {
      problemi.push(`manca l'esito di ${caso.id} ${caso.titolo}`);
    }
  }
  if (problemi.length > 0) {
    throw new Error(`Esiti non validi:\n- ${problemi.join("\n- ")}`);
  }
  return casi.map((caso) => perId.get(caso.id)).filter((voce) => voce !== undefined);
}

/** I casi d'uso che il controllo non ha trovato in proposal.md e design.md. */
export function casiNonTrovati(casi: readonly CasoDUso[], esiti: readonly EsitoCasoDUso[]): CasoDUso[] {
  const mancanti = new Set(esiti.filter((voce) => voce.esito === NON_TROVATO).map((voce) => voce.id));
  return casi.filter((caso) => mancanti.has(caso.id));
}

/** Rapporto in Markdown: prima i casi d'uso non trovati, poi tutti gli esiti, infine l'esito complessivo. */
export function componiRapporto(change: Change, casi: readonly CasoDUso[], esiti: readonly EsitoCasoDUso[]): string {
  const mancanti = casiNonTrovati(casi, esiti);
  const perId = new Map(esiti.map((voce) => [voce.id, voce]));
  const righe: string[] = [
    `# Rapporto di SpecCheck: change ${change.nome}`,
    "",
    `Casi d'uso confrontati con proposal.md e design.md: ${casi.length}.`,
    "",
    "## Casi d'uso non trovati",
    "",
  ];
  if (mancanti.length === 0) {
    righe.push("Nessuno.");
  } else {
    for (const caso of mancanti) {
      righe.push(`- **${caso.id} ${caso.titolo}** (\`${caso.file}\`): ${perId.get(caso.id)?.motivazione ?? ""}`);
    }
  }
  righe.push("", "## Esiti", "", "| Caso d'uso | Esito | Motivazione |", "|---|---|---|");
  for (const caso of casi) {
    const voce = perId.get(caso.id);
    righe.push(`| ${caso.id} ${caso.titolo} | ${voce?.esito ?? ""} | ${(voce?.motivazione ?? "").replaceAll("|", "\\|").replaceAll("\n", " ")} |`);
  }
  righe.push("", esitoComplessivo(esiti));
  return righe.join("\n") + "\n";
}

/**
 * Si può procedere solo se tutti i casi d'uso sono coperti. Un caso d'uso non coperto è mancante;
 * uno parzialmente coperto, incoerente o non determinabile è da controllare.
 */
export function esitoComplessivo(esiti: readonly EsitoCasoDUso[]): string {
  const mancanti = esiti.filter((voce) => voce.esito === NON_TROVATO).length;
  const daControllare = esiti.filter((voce) => voce.esito !== NON_TROVATO && voce.esito !== "coperto").length;
  if (mancanti === 0 && daControllare === 0) {
    return "Esito: tutti i casi d'uso sono coperti. Si può procedere con l'implementazione.";
  }
  const parti: string[] = [];
  if (mancanti > 0) parti.push(mancanti === 1 ? "1 caso d'uso mancante" : `${mancanti} casi d'uso mancanti`);
  if (daControllare > 0) {
    parti.push(daControllare === 1 ? "1 caso d'uso da controllare" : `${daControllare} casi d'uso da controllare`);
  }
  return `Esito: ${parti.join(", ")}. Non procedere con l'implementazione.`;
}

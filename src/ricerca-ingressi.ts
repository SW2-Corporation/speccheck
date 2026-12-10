// Ricerca dei file degli ingressi, parte della lettura degli ingressi (UC4.1): dice quali file leggere per ogni tipo
// di ingresso e registra gli ingressi mancanti (RF-29). I lettori ricevono poi testo e percorso di ogni file.

import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { dentro, type Configurazione, type Ingresso, type TipoDiIngresso } from "./configurazione.ts";

/** File di un change non archiviato; `proposal` e `design` mancano se il change non li ha. */
export interface ChangeDaLeggere {
  readonly nome: string;
  readonly proposal?: string;
  readonly design?: string;
  readonly specifiche: readonly string[];
}

/** Un tipo di ingresso senza alcun file oppure, con `file`, un file mancante di un change (RF-29). */
export interface IngressoMancante {
  readonly tipo: TipoDiIngresso;
  readonly file?: string;
}

/** Percorsi relativi alla radice, con `/` e in ordine di percorso (RQ-1). */
export interface FileDegliIngressi {
  readonly casiDUso: readonly string[];
  readonly specifiche: readonly string[];
  readonly change: readonly ChangeDaLeggere[];
  readonly codice: readonly string[];
  readonly mancanti: readonly IngressoMancante[];
}

const SPECIFICA = /^specs\/[^/]+\/spec\.md$/;
const FILE_DI_UN_CHANGE = /^changes\/([^/]+)\/(proposal\.md|design\.md|specs\/[^/]+\/spec\.md)$/;

/**
 * Cerca i file da leggere: i `.md` dei casi d'uso; in OpenSpec `specs/<capacità>/spec.md` e, per ogni change tranne
 * `archive/`, `proposal.md`, `design.md` e `specs/<capacità>/spec.md`, saltando le cartelle che cominciano con «.»;
 * i `.ts` del codice. Gli esclusi non si leggono.
 */
export async function cercaIngressi(radice: string, configurazione: Configurazione): Promise<FileDegliIngressi> {
  const casiDUso = (await fileDiIngresso(radice, configurazione.casiDUso)).filter((f) => f.endsWith(".md"));
  const codice = (await fileDiIngresso(radice, configurazione.codice)).filter((f) => f.endsWith(".ts"));
  const specifiche: string[] = [];
  const change = new Map<string, { proposal?: string; design?: string; specifiche: string[] }>();
  for (const base of configurazione.openspec.percorsi) {
    for (const file of await fileDiIngresso(radice, { percorsi: [base], escludi: configurazione.openspec.escludi })) {
      const relativo = base === "." ? file : path.posix.relative(base, file);
      // Come OpenSpec 2.1.1 (decisione 01): le cartelle che cominciano con «.» non contengono specifiche né change.
      if (relativo.split("/").some((parte) => parte.startsWith("."))) continue;
      if (SPECIFICA.test(relativo)) specifiche.push(file);
      const parti = FILE_DI_UN_CHANGE.exec(relativo);
      if (!parti || parti[1] === "archive") continue;
      const nome = path.posix.join(base, "changes", parti[1] ?? "");
      const voce = change.get(nome) ?? { specifiche: [] };
      if (parti[2] === "proposal.md") voce.proposal = file;
      else if (parti[2] === "design.md") voce.design = file;
      else voce.specifiche.push(file);
      change.set(nome, voce);
    }
  }
  const elencoChange = [...change.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([cartella, voce]) => ({ nome: path.posix.basename(cartella), cartella, ...voce }));

  const mancanti: IngressoMancante[] = [];
  if (casiDUso.length === 0) mancanti.push({ tipo: "casiDUso" });
  if (specifiche.length === 0 && elencoChange.length === 0) mancanti.push({ tipo: "openspec" });
  for (const c of elencoChange) {
    if (!c.proposal) mancanti.push({ tipo: "openspec", file: `${c.cartella}/proposal.md` });
    if (!c.design) mancanti.push({ tipo: "openspec", file: `${c.cartella}/design.md` });
  }
  if (codice.length === 0) mancanti.push({ tipo: "codice" });

  return {
    casiDUso,
    specifiche: specifiche.sort(),
    change: elencoChange.map(({ nome, proposal, design, specifiche: s }) => ({
      nome,
      ...(proposal ? { proposal } : {}),
      ...(design ? { design } : {}),
      specifiche: s.sort(),
    })),
    codice,
    mancanti,
  };
}

/**
 * File di un ingresso, relativi alla radice e in ordine (stessi file, stesso risultato: RQ-1).
 * Le cartelle escluse non si visitano. Un percorso che non esiste non dà file: l'ingresso mancante
 * (RF-29) e gli errori di lettura (RF-30) li registra la lettura degli ingressi.
 */
export async function fileDiIngresso(radice: string, ingresso: Ingresso): Promise<string[]> {
  const trovati = new Set<string>();
  const visita = async (relativo: string): Promise<void> => {
    if (dentro(relativo, ingresso.escludi)) return;
    const pieno = path.join(radice, relativo);
    const info = await stat(pieno).catch(() => undefined);
    if (info?.isFile()) trovati.add(relativo);
    if (!info?.isDirectory()) return;
    for (const voce of await readdir(pieno, { withFileTypes: true })) {
      if (voce.isFile() || voce.isDirectory()) await visita(path.posix.join(relativo, voce.name));
    }
  };
  for (const percorso of ingresso.percorsi) await visita(percorso);
  return [...trovati].sort();
}

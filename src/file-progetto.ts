// Adattatore verso il file system: legge casi d'uso e change di un progetto.
// È l'unico modulo del confronto che usa il disco. Il rapporto non si scrive su disco: lo restituisce lo strumento.

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { analizzaCasoDUso, ordinaCasiDUso, type CasoDUso } from "./casi-d-uso.ts";
import { controllaNomeChange, creaChange, type Change } from "./change.ts";

export const CARTELLA_CASI_D_USO = "casi-d-uso";

export interface Progetto {
  readonly casi: readonly CasoDUso[];
  readonly change: Change;
}

/**
 * Risolve la cartella del progetto rispetto a quella in cui gira OpenCode.
 * Rifiuta le cartelle esterne, per non leggere né scrivere fuori dal progetto aperto.
 */
export function risolviCartellaProgetto(radice: string, progetto: string): string {
  const cartella = path.resolve(radice, progetto);
  const relativo = path.relative(path.resolve(radice), cartella);
  // `..` o `../...` escono dal progetto; una cartella che si chiama `..qualcosa` no
  if (relativo === ".." || relativo.startsWith(`..${path.sep}`) || path.isAbsolute(relativo)) {
    throw new Error(`La cartella ${progetto} è fuori da ${radice}`);
  }
  return cartella;
}

export function cartellaChange(cartellaProgetto: string, nomeChange: string): string {
  return path.join(cartellaProgetto, "openspec", "changes", controllaNomeChange(nomeChange));
}

export async function leggiProgetto(cartellaProgetto: string, nomeChange: string): Promise<Progetto> {
  return {
    casi: await leggiCasiDUso(path.join(cartellaProgetto, CARTELLA_CASI_D_USO)),
    change: await leggiChange(cartellaChange(cartellaProgetto, nomeChange), nomeChange),
  };
}

async function leggiCasiDUso(cartella: string): Promise<CasoDUso[]> {
  let nomi: string[];
  try {
    nomi = await readdir(cartella);
  } catch {
    throw new Error(`Manca la cartella dei casi d'uso: ${cartella}`);
  }
  const file = nomi.filter((nome) => /^UC.*\.md$/.test(nome));
  if (file.length === 0) {
    throw new Error(`La cartella ${cartella} non contiene casi d'uso (file UC*.md)`);
  }
  const casi = await Promise.all(
    file.map(async (nome) => analizzaCasoDUso(await readFile(path.join(cartella, nome), "utf8"), nome)),
  );
  return ordinaCasiDUso(casi);
}

async function leggiChange(cartella: string, nome: string): Promise<Change> {
  return creaChange(nome, {
    proposal: await leggiSeEsiste(path.join(cartella, "proposal.md")),
    design: await leggiSeEsiste(path.join(cartella, "design.md")),
  });
}

async function leggiSeEsiste(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch {
    return undefined;
  }
}

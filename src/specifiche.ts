// Lettura dei requisiti dalle specifiche di OpenSpec: specifiche principali e specifiche delta dei change non archiviati.
// Il nome di un requisito comincia con il suo identificativo; la descrizione può dichiarare casi d'uso e tipo.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

export type TipoRequisito = "funzionale" | "qualità" | "prestazionale" | "vincolo";

/** Requisito letto da un blocco `### Requirement:`. */
export interface Requisito {
  readonly id: string;
  readonly nome: string;
  /** Descrizione prima del primo scenario, senza le righe dei casi d'uso e del tipo. */
  readonly testo: string;
  /** Nomi degli scenari `#### Scenario:`. */
  readonly scenari: readonly string[];
  /** Assente se la descrizione non lo dichiara. */
  readonly tipo?: TipoRequisito;
  readonly casiUso: readonly string[];
  readonly capacita: string;
  /** Nome del change, solo per le specifiche delta. */
  readonly change?: string;
  /** Percorso relativo alla cartella di OpenSpec, con la barra in avanti. */
  readonly file: string;
  readonly riga: number;
}

export interface ErroreLettura {
  readonly file: string;
  readonly riga: number;
  readonly motivo: string;
}

export interface SpecificheLette {
  readonly requisiti: readonly Requisito[];
  readonly errori: readonly ErroreLettura[];
}

export interface Contesto {
  readonly file: string;
  readonly capacita: string;
  /** Presente per le specifiche delta di un change. */
  readonly change?: string;
}

const TIPI: Readonly<Record<string, TipoRequisito>> = {
  funzionale: "funzionale",
  functional: "funzionale",
  qualità: "qualità",
  quality: "qualità",
  prestazionale: "prestazionale",
  performance: "prestazionale",
  vincolo: "vincolo",
  constraint: "vincolo",
};

const TITOLO = /^(#{1,6})\s+(.*?)\s*$/;
const REQUISITO = /^Requirement:\s*(.*)$/;
const SCENARIO = /^Scenario:\s*(.*)$/;
const ID_REQUISITO = /^([A-Z]+-\d+)(?:\s+(.*))?$/;
const ID_CASO = /^[A-Z]+\d+(?:\.\d+)*$/;
const RIGA_CASI = /^casi d['’]uso\s*:\s*(.*)$/i;
const RIGA_TIPO = /^tipo\s*:\s*(.*)$/i;
const SEZIONE_DELTA = /^(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements$/i;

interface Titolo {
  readonly livello: number;
  readonly testo: string;
  readonly indice: number;
}

/** Titoli Markdown del testo, esclusi quelli dentro i blocchi di codice. */
function titoli(righe: readonly string[]): Titolo[] {
  const trovati: Titolo[] = [];
  let inCodice = false;
  righe.forEach((riga, indice) => {
    if (/^\s*(```|~~~)/.test(riga)) inCodice = !inCodice;
    const titolo = inCodice ? null : TITOLO.exec(riga);
    if (titolo) trovati.push({ livello: titolo[1]!.length, testo: titolo[2]!, indice });
  });
  return trovati;
}

/** Legge i requisiti di un file `spec.md`, principale o delta. */
export function leggiSpecifica(testo: string, contesto: Contesto): SpecificheLette {
  const righe = testo.replace(/\r\n/g, "\n").split("\n");
  const tutti = titoli(righe);
  const requisiti: Requisito[] = [];
  const errori: ErroreLettura[] = [];
  const errore = (indice: number, motivo: string) => errori.push({ file: contesto.file, riga: indice + 1, motivo });

  let sezione = "";
  tutti.forEach((titolo, posizione) => {
    if (titolo.livello === 2) sezione = titolo.testo;
    const intestazione = titolo.livello === 3 ? REQUISITO.exec(titolo.testo) : null;
    if (!intestazione) return;
    if (contesto.change !== undefined) {
      const operazione = SEZIONE_DELTA.exec(sezione)?.[1]?.toUpperCase();
      // shortcut: REMOVED e RENAMED non portano requisiti da leggere; servono quando si calcolano i requisiti in vigore
      if (operazione === "REMOVED" || operazione === "RENAMED") return;
      if (operazione === undefined) {
        errore(titolo.indice, "requisito fuori dalle sezioni ADDED, MODIFIED, REMOVED o RENAMED");
        return;
      }
    }
    const identificato = ID_REQUISITO.exec(intestazione[1]!);
    if (!identificato) {
      errore(titolo.indice, `il nome del requisito non comincia con un identificativo: «${intestazione[1]}»`);
      return;
    }
    const successivo = tutti.slice(posizione + 1).find((t) => t.livello <= 3);
    const fine = successivo?.indice ?? righe.length;
    const scenari = tutti.filter((t) => t.indice > titolo.indice && t.indice < fine && t.livello === 4);
    const inizioScenari = scenari[0]?.indice ?? fine;

    const descrizione: string[] = [];
    let casiUso: string[] = [];
    let tipo: TipoRequisito | undefined;
    for (let i = titolo.indice + 1; i < inizioScenari; i++) {
      const riga = righe[i]!.trim();
      const casi = RIGA_CASI.exec(riga);
      const tipoRiga = RIGA_TIPO.exec(riga);
      if (casi) {
        const dichiarati = casi[1]!.split(",").map((id) => id.trim()).filter((id) => id !== "");
        for (const id of dichiarati.filter((id) => !ID_CASO.test(id))) errore(i, `identificativo di caso d'uso non valido: «${id}»`);
        casiUso = dichiarati.filter((id) => ID_CASO.test(id));
      } else if (tipoRiga) {
        const valore = tipoRiga[1]!.trim();
        tipo = TIPI[valore.toLowerCase()];
        if (tipo === undefined) errore(i, `tipo di requisito sconosciuto: «${valore}»`);
      } else {
        descrizione.push(righe[i]!);
      }
    }
    requisiti.push({
      id: identificato[1]!,
      nome: (identificato[2] ?? "").trim(),
      testo: descrizione.join("\n").trim(),
      scenari: scenari.map((t) => SCENARIO.exec(t.testo)?.[1]?.trim() ?? t.testo),
      ...(tipo === undefined ? {} : { tipo }),
      casiUso,
      capacita: contesto.capacita,
      ...(contesto.change === undefined ? {} : { change: contesto.change }),
      file: contesto.file,
      riga: titolo.indice + 1,
    });
  });
  return { requisiti, errori };
}

/** Sottocartelle in ordine di codice dei caratteri, così la lettura è sempre la stessa (RQ-1). */
function sottocartelle(cartella: string): string[] {
  if (!existsSync(cartella)) return [];
  return readdirSync(cartella, { withFileTypes: true })
    .filter((voce) => voce.isDirectory())
    .map((voce) => voce.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Specifiche di una cartella `specs/`: un file `spec.md` per capacità. */
function leggiCartellaSpecs(radice: string, specs: string, change?: string): SpecificheLette {
  const requisiti: Requisito[] = [];
  const errori: ErroreLettura[] = [];
  for (const capacita of sottocartelle(specs)) {
    const assoluto = path.join(specs, capacita, "spec.md");
    if (!existsSync(assoluto)) continue;
    const file = path.relative(radice, assoluto).split(path.sep).join("/");
    const letto = leggiSpecifica(readFileSync(assoluto, "utf8"), { file, capacita, ...(change === undefined ? {} : { change }) });
    requisiti.push(...letto.requisiti);
    errori.push(...letto.errori);
  }
  return { requisiti, errori };
}

/**
 * Legge i requisiti di una cartella di OpenSpec: prima le specifiche principali (`specs/`), poi le specifiche delta dei
 * change non archiviati (`changes/<change>/specs/`), in ordine di nome. `changes/archive` non si legge.
 */
export function leggiSpecificheOpenSpec(cartella: string): SpecificheLette {
  const parti = [
    leggiCartellaSpecs(cartella, path.join(cartella, "specs")),
    ...sottocartelle(path.join(cartella, "changes"))
      .filter((nome) => nome !== "archive")
      .map((nome) => leggiCartellaSpecs(cartella, path.join(cartella, "changes", nome, "specs"), nome)),
  ];
  return {
    requisiti: parti.flatMap((parte) => parte.requisiti),
    errori: parti.flatMap((parte) => parte.errori),
  };
}

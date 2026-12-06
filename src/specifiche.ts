// Lettura delle specifiche di OpenSpec (progettazione speccheck#12, decisione 01): requisiti delle specifiche principali
// e delta dei change non archiviati, `proposal.md` e `design.md` dei change. Il nome di un requisito comincia con il suo
// identificativo; la descrizione può dichiarare casi d'uso e tipo, solo in italiano.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

export type TipoRequisito = "funzionale" | "qualità" | "prestazionale" | "vincolo";

/** Requisito letto da un blocco `### Requirement:`. */
export interface Requisito {
  readonly id: string;
  readonly nome: string;
  /**
   * Righe prima del primo titolo, come in OpenSpec 2.1.1: senza righe vuote, blocchi di codice, righe `**…**:` e righe
   * dei casi d'uso e del tipo.
   */
  readonly testo: string;
  /** Nomi degli scenari `#### Scenario:` che hanno un contenuto. */
  readonly scenari: readonly string[];
  /** `funzionale` se la descrizione non lo dichiara. */
  readonly tipo: TipoRequisito;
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

const TIPI: readonly TipoRequisito[] = ["funzionale", "qualità", "prestazionale", "vincolo"];

const TITOLO = /^(#{1,6})\s+(.*?)\s*$/;
const REQUISITO = /^Requirement:\s*(.*)$/;
const SCENARIO = /^Scenario:\s*(.*)$/;
const ID_REQUISITO = /^([A-Z]+-\d+)(?:\s+(.*))?$/;
const ID_CASO = /^[A-Z]+\d+(?:\.\d+)*$/;
const RIGA_CASI = /^casi d['’]uso\s*:\s*(.*)$/i;
const RIGA_TIPO = /^tipo\s*:\s*(.*)$/i;
const SEZIONE_DELTA = /^(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements$/i;
const APERTURA = /^\s*(`{3,}|~{3,})(.*)/;
const CHIUSURA = /^\s*(`{3,}|~{3,})\s*$/;
const METADATO = /^\*\*[^*]+\*\*:/;
const SEZIONE_CASI = /^casi d['’]uso$/i;

interface Titolo {
  readonly livello: number;
  readonly testo: string;
  readonly indice: number;
}

/**
 * Righe dentro i blocchi di codice, righe del recinto comprese, con le regole di OpenSpec 2.1.1 (decisione 01): il
 * blocco si chiude solo con lo stesso carattere e un recinto almeno lungo quanto l'apertura, e una riga come
 * ```` ```npm test``` ```` è codice in linea, non un'apertura.
 */
function righeDiCodice(righe: readonly string[]): boolean[] {
  const maschera = righe.map(() => false);
  let aperto: { carattere: string; lunghezza: number } | undefined;
  righe.forEach((riga, indice) => {
    if (aperto === undefined) {
      const apertura = APERTURA.exec(riga);
      if (!apertura || (apertura[1]![0] === "`" && apertura[2]!.includes("`"))) return;
      aperto = { carattere: apertura[1]![0]!, lunghezza: apertura[1]!.length };
      maschera[indice] = true;
      return;
    }
    maschera[indice] = true;
    const chiusura = CHIUSURA.exec(riga);
    if (chiusura && chiusura[1]![0] === aperto.carattere && chiusura[1]!.length >= aperto.lunghezza) aperto = undefined;
  });
  return maschera;
}

/** Titoli Markdown del testo, esclusi quelli dentro i blocchi di codice. */
function titoli(righe: readonly string[], codice = righeDiCodice(righe)): Titolo[] {
  const trovati: Titolo[] = [];
  righe.forEach((riga, indice) => {
    const titolo = codice[indice] ? null : TITOLO.exec(riga);
    if (titolo) trovati.push({ livello: titolo[1]!.length, testo: titolo[2]!, indice });
  });
  return trovati;
}

/** Legge i requisiti di un file `spec.md`, principale o delta. */
export function leggiSpecifica(testo: string, contesto: Contesto): SpecificheLette {
  const righe = testo.replace(/\r\n/g, "\n").split("\n");
  const codice = righeDiCodice(righe);
  const tutti = titoli(righe, codice);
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
    const fineTesto = tutti[posizione + 1]?.indice ?? righe.length;
    // uno scenario ha contenuto fino al titolo successivo di livello 1-4, come in OpenSpec 2.1.1
    const scenari = tutti.filter(
      (t, i) => t.indice > titolo.indice && t.indice < fine && t.livello === 4 &&
        righe.slice(t.indice + 1, tutti.slice(i + 1).find((s) => s.livello <= 4)?.indice ?? righe.length)
          .some((r) => r.trim() !== ""),
    );

    const descrizione: string[] = [];
    let casiUso: string[] = [];
    let tipo: TipoRequisito = "funzionale";
    let valido = true;
    for (let i = titolo.indice + 1; i < fineTesto; i++) {
      const riga = righe[i]!.trim();
      if (codice[i] || riga === "" || METADATO.test(riga)) continue;
      const casi = RIGA_CASI.exec(riga);
      const tipoRiga = RIGA_TIPO.exec(riga);
      if (casi) {
        casiUso = casi[1]!.split(",").map((id) => id.trim()).filter((id) => id !== "");
        for (const id of casiUso.filter((id) => !ID_CASO.test(id))) {
          errore(i, `identificativo di caso d'uso non valido: «${id}»`);
          valido = false;
        }
      } else if (tipoRiga) {
        const valore = tipoRiga[1]!.trim();
        const trovato = TIPI.find((nome) => nome === valore.toLowerCase());
        if (trovato === undefined) {
          errore(i, `tipo di requisito sconosciuto: «${valore}»`);
          valido = false;
        } else {
          tipo = trovato;
        }
      } else {
        descrizione.push(riga);
      }
    }
    // decisione 01: una dichiarazione non valida esclude il requisito; l'errore di lettura resta tra gli avvisi
    if (!valido) return;
    requisiti.push({
      id: identificato[1]!,
      nome: (identificato[2] ?? "").trim(),
      testo: descrizione.join("\n"),
      scenari: scenari.map((t) => SCENARIO.exec(t.testo)?.[1]?.trim() ?? t.testo),
      tipo,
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

/** Testo e percorso di un file, relativo alla radice del progetto verificato e con la barra in avanti. */
export interface Documento {
  readonly file: string;
  readonly testo: string;
}

/** Avviso della lettura, che non è un errore: per esempio un change senza casi d'uso (RF-132). */
export interface Avviso {
  readonly change: string;
  readonly motivo: string;
}

export interface ChangeLetto {
  readonly change: string;
  readonly proposal: Documento;
  readonly design: Documento;
  /** Identificativi dei casi d'uso della sezione `## Casi d'uso` di `proposal.md`, nell'ordine e senza ripetizioni. */
  readonly casiUso: readonly string[];
}

export interface LetturaChange {
  readonly change: ChangeLetto;
  readonly errori: readonly ErroreLettura[];
  readonly avvisi: readonly Avviso[];
}

/**
 * Legge `proposal.md` e `design.md` di un change, interi, e ricava i casi d'uso della sezione `## Casi d'uso` di
 * `proposal.md`: una sottosezione `###` per caso d'uso, con il titolo che comincia con l'identificativo (RF-129, RV-33).
 * Senza la sezione il risultato ha l'avviso «change senza casi d'uso» (RF-132). Non legge il disco.
 */
export function leggiChange(change: string, proposal: Documento, design: Documento): LetturaChange {
  const righe = proposal.testo.replace(/\r\n/g, "\n").split("\n");
  const tutti = titoli(righe);
  const errori: ErroreLettura[] = [];
  const casiUso: string[] = [];
  const inizio = tutti.findIndex((t) => t.livello === 2 && SEZIONE_CASI.test(t.testo));
  if (inizio >= 0) {
    for (const titolo of tutti.slice(inizio + 1)) {
      if (titolo.livello <= 2) break;
      if (titolo.livello !== 3) continue;
      const id = titolo.testo.split(/\s+/)[0]!;
      if (!ID_CASO.test(id)) {
        errori.push({ file: proposal.file, riga: titolo.indice + 1, motivo: `il titolo non comincia con l'identificativo di un caso d'uso: «${titolo.testo}»` });
      } else if (!casiUso.includes(id)) {
        casiUso.push(id);
      }
    }
  }
  return {
    change: { change, proposal, design, casiUso },
    errori,
    avvisi: inizio >= 0 ? [] : [{ change, motivo: "change senza casi d'uso" }],
  };
}

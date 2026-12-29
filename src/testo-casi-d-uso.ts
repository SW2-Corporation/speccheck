// Lettura dei casi d'uso, parte del testo (decisione 04, modello dei casi d'uso di speccheck#1, punto 1 della risposta
// del Progettista in docs#215): legge titolo, Descrizione, Scenario principale, Scenari alternativi, Scenari di errore,
// Relazioni e Termini di un file dei casi d'uso (RF-24, RF-25, RV-11). Gli scenari di errore, facoltativi, sono quelli
// che terminano senza le postcondizioni dello scenario principale (annuncio del prof. Cardin del 2026-12-12, speccheck#255).
// Funzione pura: riceve testo e percorso del file e non legge il disco. Il diagramma lo legge diagrammi-casi-d-uso.ts;
// l'unione per identificativo (RF-23) è fuori da questo modulo.

import type { ErroreLettura, FileCasiDUso } from "./diagrammi-casi-d-uso.ts";

/** Voce della sezione Descrizione, per esempio «Attore principale» e il suo testo. */
export interface Voce {
  readonly nome: string;
  readonly testo: string;
}

/** Passo numerato dello scenario principale (RF-25, RF-53). */
export interface Passo {
  readonly numero: number;
  readonly testo: string;
}

/** Scenario alternativo, con l'identificativo del passo da cui parte e una lettera, per esempio `2a` (RF-25, RF-53). */
export interface ScenarioAlternativo {
  readonly id: string;
  readonly testo: string;
}

/**
 * Scenario di errore: termina senza le postcondizioni dello scenario principale. Ha la stessa numerazione degli scenari
 * alternativi, per esempio `3b`, e la lettera è unica nel caso d'uso tra le due sezioni (RF-25, RF-53, RV-11).
 */
export type ScenarioDiErrore = ScenarioAlternativo;

/** Testo di un caso d'uso: uno per file, con identificativo e nome dal titolo `# UCn Titolo` (RF-24). */
export interface TestoCasoDUso {
  readonly id: string;
  readonly nome: string;
  readonly file: string;
  /** Riga del titolo nel file. */
  readonly riga: number;
  readonly voci: readonly Voce[];
  readonly passi: readonly Passo[];
  readonly scenariAlternativi: readonly ScenarioAlternativo[];
  /** Sezione Scenari di errore, vuota se manca: un testo senza la sezione resta valido (RF-25). */
  readonly scenariDiErrore: readonly ScenarioDiErrore[];
  /** Sezione Relazioni come testo, vuota se manca. */
  readonly relazioni: string;
  /** Sezione Termini come testo. */
  readonly termini: string;
}

export interface TestiLetti {
  readonly testi: readonly TestoCasoDUso[];
  readonly errori: readonly ErroreLettura[];
}

const TITOLO = /^#[ \t]+(UC\d+(?:\.\d+)?)[ \t]+(\S.*?)[ \t]*$/;
const SEZIONE = /^##[ \t]+(\S.*?)[ \t]*$/;
const VOCE = /^-[ \t]+(?:\*\*)?([^:*]+?)(?:\*\*)?[ \t]*:(?:\*\*)?[ \t]+(\S.*?)[ \t]*$/;
const PASSO = /^(\d+)\.[ \t]+(\S.*?)[ \t]*$/;
const SCENARIO = /^-[ \t]+(?:\*\*)?(\d+[a-z])\.(?:\*\*)?[ \t]+(\S.*?)[ \t]*$/;

/** Sezioni del modello, in ordine; il Diagramma lo controlla la lettura dei diagrammi. */
const OBBLIGATORIE = ["Descrizione", "Scenario principale", "Termini"];

/** Legge il testo di ogni file, nell'ordine dato: un file con errori non ferma gli altri (RF-30). */
export function leggiTesti(files: readonly FileCasiDUso[]): TestiLetti {
  const testi: TestoCasoDUso[] = [];
  const errori: ErroreLettura[] = [];
  for (const file of files) {
    const letto = leggiTesto(file);
    testi.push(...letto.testi);
    errori.push(...letto.errori);
  }
  return { testi, errori };
}

/** Legge il testo di un file dei casi d'uso. Una riga che non rispetta il modello è un errore e non si legge (RF-30). */
export function leggiTesto({ file, testo }: FileCasiDUso): TestiLetti {
  const righe = testo.replace(/\r\n?/g, "\n").split("\n");
  const errori: ErroreLettura[] = [];
  const errore = (riga: number, motivo: string) => errori.push({ file, riga, motivo });

  // il titolo si cerca fuori dai blocchi di codice, come i titoli delle sezioni
  let nelBloccoTitolo = false;
  const indiceTitolo = righe.findIndex((r) => {
    if (/^```/.test(r)) nelBloccoTitolo = !nelBloccoTitolo;
    return !nelBloccoTitolo && /^#[ \t]/.test(r);
  });
  const titolo = indiceTitolo < 0 ? null : TITOLO.exec(righe[indiceTitolo] as string);
  if (!titolo) {
    errore(indiceTitolo < 0 ? 1 : indiceTitolo + 1, "manca il titolo «# UCn Titolo» del modello dei casi d'uso");
    return { testi: [], errori };
  }

  // sezioni di secondo livello: nome, riga del titolo (indice) e righe del contenuto
  const sezioni = new Map<string, { inizio: number; righe: { indice: number; testo: string }[] }>();
  let corrente: { inizio: number; righe: { indice: number; testo: string }[] } | null = null;
  let nelBlocco = false;
  for (let i = indiceTitolo + 1; i < righe.length; i++) {
    const riga = righe[i] as string;
    if (/^```/.test(riga)) nelBlocco = !nelBlocco;
    const sezione = nelBlocco ? null : SEZIONE.exec(riga);
    if (sezione) {
      corrente = { inizio: i, righe: [] };
      // il modello vuole ogni sezione una volta: una ripetuta non si legge ed è un errore (RF-30)
      if (!sezioni.has(sezione[1] as string)) sezioni.set(sezione[1] as string, corrente);
      else errore(i + 1, `la sezione «## ${sezione[1]}» compare più volte: si legge solo la prima`);
      continue;
    }
    if (corrente && riga.trim() !== "") corrente.righe.push({ indice: i, testo: riga });
  }
  for (const nome of OBBLIGATORIE) {
    if (!sezioni.has(nome)) errore(indiceTitolo + 1, `manca la sezione «## ${nome}» del modello dei casi d'uso`);
  }

  /** Righe di una sezione lette con un'espressione; quelle che non la rispettano sono errori. */
  const elenco = <T>(nome: string, forma: RegExp, attesa: string, crea: (m: RegExpExecArray) => T): T[] => {
    const letti: T[] = [];
    for (const { indice, testo: riga } of sezioni.get(nome)?.righe ?? []) {
      const m = forma.exec(riga);
      if (m) letti.push(crea(m));
      else errore(indice + 1, `la riga della sezione «## ${nome}» non è nella forma «${attesa}» del modello`);
    }
    return letti;
  };
  const testoDi = (nome: string) => (sezioni.get(nome)?.righe ?? []).map((r) => r.testo.trim()).join("\n");

  const [, id = "", nome = ""] = titolo;
  const voci = elenco("Descrizione", VOCE, "- Voce: testo", (m) => ({ nome: m[1] as string, testo: m[2] as string }));
  const passi = elenco("Scenario principale", PASSO, "n. Passo", (m) => ({
    numero: Number(m[1]),
    testo: m[2] as string,
  }));
  // la lettera di uno scenario è unica nel caso d'uso, tra alternativi e di errore: il secondo con la stessa non si legge
  const visti = new Set<string>();
  const scenari = (sezione: string) => {
    const letti: ScenarioAlternativo[] = [];
    for (const { indice, testo: riga } of sezioni.get(sezione)?.righe ?? []) {
      const m = SCENARIO.exec(riga);
      if (!m) {
        errore(indice + 1, `la riga della sezione «## ${sezione}» non è nella forma «- **na.** Scenario» del modello`);
        continue;
      }
      const id = m[1] as string;
      if (visti.has(id)) {
        errore(indice + 1, `lo scenario «${id}» compare più volte tra scenari alternativi e di errore: si legge solo il primo`);
        continue;
      }
      visti.add(id);
      letti.push({ id, testo: m[2] as string });
    }
    return letti;
  };
  const scenariAlternativi = scenari("Scenari alternativi");
  const scenariDiErrore = scenari("Scenari di errore");
  return {
    testi: [
      {
        id,
        nome,
        file,
        riga: indiceTitolo + 1,
        voci,
        passi,
        scenariAlternativi,
        scenariDiErrore,
        relazioni: testoDi("Relazioni"),
        termini: testoDi("Termini"),
      },
    ],
    errori,
  };
}

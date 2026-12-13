// Lettura dell'input degli strumenti del confronto. OpenCode lo passa come valore non tipizzato.

import path from "node:path";

export interface RichiestaConfronto {
  /** Cartella del progetto, relativa a quella in cui gira OpenCode. */
  readonly progetto: string;
  readonly change: string;
}

export interface RichiestaRapporto extends RichiestaConfronto {
  /** Giudizi del modello, ancora da controllare con validaGiudizi. */
  readonly giudizi: unknown;
}

export function leggiRichiestaConfronto(input: unknown): RichiestaConfronto {
  const campi = comeOggetto(input);
  return {
    progetto:
      testoFacoltativo(
        campi,
        "progetto",
        'una cartella con un percorso relativo dentro quella aperta in OpenCode (per esempio "esempi/progetto-cinema"), ' +
          "oppure omettilo per usare la cartella aperta",
      ) ?? ".",
    change: testoObbligatorio(
      campi,
      "change",
      'il nome del change di OpenSpec, cioè della sua cartella in openspec/changes/ (per esempio "gestione-biglietteria")',
    ),
  };
}

export function leggiRichiestaRapporto(input: unknown): RichiestaRapporto {
  const campi = comeOggetto(input);
  if (!("giudizi" in campi)) {
    throw new Error(
      `Manca il campo "giudizi": indica un giudizio per ogni caso d'uso da giudicare, come chiede la richiesta di ` +
        "speccheck_prepara_confronto",
    );
  }
  return { ...leggiRichiestaConfronto(campi), giudizi: daTestoJson(campi["giudizi"]) };
}

/**
 * Risolve la cartella del progetto rispetto a quella in cui gira OpenCode.
 * Rifiuta le cartelle esterne, per non leggere fuori dal progetto aperto.
 */
export function risolviCartellaProgetto(radice: string, progetto: string): string {
  const cartella = path.resolve(radice, progetto);
  const relativo = path.relative(path.resolve(radice), cartella);
  // `..` o `../...` escono dal progetto; una cartella che si chiama `..qualcosa` no
  if (relativo === ".." || relativo.startsWith(`..${path.sep}`) || path.isAbsolute(relativo)) {
    throw new Error(
      `La cartella ${progetto} è fuori da ${radice}, la cartella aperta in OpenCode: nel campo "progetto" indica una ` +
        'cartella al suo interno con un percorso relativo (per esempio "esempi/progetto-cinema"), oppure omettilo per ' +
        "usare la cartella aperta.",
    );
  }
  return cartella;
}

/** Alcuni modelli passano l'elenco come testo JSON invece che come elenco. */
function daTestoJson(valore: unknown): unknown {
  if (typeof valore !== "string") return valore;
  try {
    return JSON.parse(valore);
  } catch {
    throw new Error(
      `Il campo "giudizi" non è un elenco né un testo JSON valido: passa l'elenco dei giudizi, oppure lo stesso elenco ` +
        "scritto per intero come testo JSON",
    );
  }
}

function comeOggetto(input: unknown): Record<string, unknown> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error(
      `L'input deve essere un oggetto con i campi dello strumento, per esempio { "change": "gestione-biglietteria" }`,
    );
  }
  return input as Record<string, unknown>;
}

/** `cosa` dice all'agente che cosa scrivere nel campo vuoto o non testo. */
function testoFacoltativo(campi: Record<string, unknown>, nome: string, cosa: string): string | undefined {
  const valore = campi[nome];
  if (valore === undefined) return undefined;
  if (typeof valore !== "string" || valore.trim() === "") {
    throw new Error(`Il campo "${nome}" deve essere un testo non vuoto: indica ${cosa}`);
  }
  return valore.trim();
}

/** `cosa` dice all'agente che cosa scrivere nel campo mancante. */
function testoObbligatorio(campi: Record<string, unknown>, nome: string, cosa: string): string {
  const valore = testoFacoltativo(campi, nome, cosa);
  if (valore === undefined) throw new Error(`Manca il campo "${nome}": indica ${cosa}`);
  return valore;
}

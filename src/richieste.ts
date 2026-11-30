// Lettura dell'input degli strumenti del confronto. OpenCode lo passa come valore non tipizzato.

export interface RichiestaConfronto {
  /** Cartella del progetto, relativa a quella in cui gira OpenCode. */
  readonly progetto: string;
  readonly change: string;
}

export interface RichiestaRapporto extends RichiestaConfronto {
  /** Esiti dell'LLM, ancora da controllare con validaEsiti. */
  readonly esiti: unknown;
}

export function leggiRichiestaConfronto(input: unknown): RichiestaConfronto {
  const campi = comeOggetto(input);
  return {
    progetto: testoFacoltativo(campi, "progetto") ?? ".",
    change: testoObbligatorio(campi, "change"),
  };
}

export function leggiRichiestaRapporto(input: unknown): RichiestaRapporto {
  const campi = comeOggetto(input);
  if (!("esiti" in campi)) throw new Error('Manca il campo "esiti"');
  return { ...leggiRichiestaConfronto(campi), esiti: daTestoJson(campi["esiti"]) };
}

/** Alcuni modelli passano l'elenco come testo JSON invece che come elenco. */
function daTestoJson(valore: unknown): unknown {
  if (typeof valore !== "string") return valore;
  try {
    return JSON.parse(valore);
  } catch {
    throw new Error('Il campo "esiti" non è un elenco né un testo JSON valido');
  }
}

function comeOggetto(input: unknown): Record<string, unknown> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("L'input deve essere un oggetto");
  }
  return input as Record<string, unknown>;
}

function testoFacoltativo(campi: Record<string, unknown>, nome: string): string | undefined {
  const valore = campi[nome];
  if (valore === undefined) return undefined;
  if (typeof valore !== "string" || valore.trim() === "") {
    throw new Error(`Il campo "${nome}" deve essere un testo non vuoto`);
  }
  return valore.trim();
}

function testoObbligatorio(campi: Record<string, unknown>, nome: string): string {
  const valore = testoFacoltativo(campi, nome);
  if (valore === undefined) throw new Error(`Manca il campo "${nome}"`);
  return valore;
}

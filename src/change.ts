// Change di OpenSpec confrontato con i casi d'uso.
// Il controllo legge solo proposal.md e design.md (decisione VE-2026-11-17.4): tasks.md non interessa.

export interface Change {
  readonly nome: string;
  readonly proposal: string;
  readonly design: string;
}

const NOME_CHANGE = /^[a-z0-9][a-z0-9-]*$/;

/** Rifiuta i nomi che non sono quelli di un change di OpenSpec, compresi i percorsi come "../altro". */
export function controllaNomeChange(nome: string): string {
  if (!NOME_CHANGE.test(nome)) {
    throw new Error(`"${nome}" non è un nome di change di OpenSpec: servono lettere minuscole, cifre e trattini`);
  }
  return nome;
}

export function creaChange(nome: string, file: { readonly proposal?: string; readonly design?: string }): Change {
  controllaNomeChange(nome);
  const mancanti = (["proposal", "design"] as const).filter((chiave) => !file[chiave]?.trim());
  if (mancanti.length > 0) {
    const elenco = mancanti.map((chiave) => `${chiave}.md`).join(" e ");
    throw new Error(`Il change ${nome} non ha ${elenco}, oppure ${mancanti.length > 1 ? "sono vuoti" : "è vuoto"}`);
  }
  return {
    nome,
    proposal: normalizza(file.proposal ?? ""),
    design: normalizza(file.design ?? ""),
  };
}

function normalizza(testo: string): string {
  return testo.replace(/\r\n?/g, "\n").trim();
}

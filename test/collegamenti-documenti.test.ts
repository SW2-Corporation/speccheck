import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// I documenti del repository (README, decisioni/, modello-casi-d-uso/) si collegano con percorsi relativi:
// un file rinominato o spostato non deve lasciare collegamenti rotti.
const RADICE = fileURLToPath(new URL("..", import.meta.url));
const CARTELLE_ESCLUSE = new Set([".git", "node_modules"]);

// [testo](destinazione) e ![testo](destinazione), con il titolo facoltativo dopo la destinazione
const COLLEGAMENTO = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const BLOCCO_DI_CODICE = /^\s*(```|~~~)/;

function fileMarkdown(cartella: string): string[] {
  return readdirSync(cartella, { withFileTypes: true }).flatMap((voce) => {
    const percorso = join(cartella, voce.name);
    if (voce.isDirectory()) return CARTELLE_ESCLUSE.has(voce.name) ? [] : fileMarkdown(percorso);
    return voce.name.endsWith(".md") ? [percorso] : [];
  });
}

/** Destinazioni relative dei collegamenti del testo, senza ancora, fuori dai blocchi di codice. */
function collegamentiRelativi(testo: string): string[] {
  const destinazioni: string[] = [];
  let inCodice = false;
  for (const riga of testo.split(/\r?\n/)) {
    if (BLOCCO_DI_CODICE.test(riga)) inCodice = !inCodice;
    if (inCodice) continue;
    // `codice` in linea non contiene collegamenti
    for (const [, destinazione] of riga.replace(/`[^`]*`/g, "").matchAll(COLLEGAMENTO)) {
      const percorso = decodeURI((destinazione as string).split("#")[0] as string);
      // esterni (https:, mailto:) e ancore nella stessa pagina
      if (percorso === "" || /^[a-z][a-z0-9+.-]*:/i.test(percorso)) continue;
      destinazioni.push(percorso);
    }
  }
  return destinazioni;
}

/** Collegamenti relativi del file che non portano a un file o a una cartella esistente. */
function collegamentiRotti(file: string): string[] {
  return collegamentiRelativi(readFileSync(file, "utf8"))
    .filter((percorso) => !existsSync(join(dirname(file), percorso)))
    .map((percorso) => `${relative(RADICE, file).replaceAll("\\", "/")} -> ${percorso}`);
}

test("ogni collegamento relativo dei file Markdown del repository porta a un file o a una cartella esistente", () => {
  const documenti = fileMarkdown(RADICE);
  assert.ok(documenti.some((f) => relative(RADICE, f) === "README.md"), "il README è tra i documenti controllati");
  const controllati = documenti.flatMap((f) => collegamentiRelativi(readFileSync(f, "utf8")));
  assert.ok(controllati.length > 0, "i documenti hanno collegamenti relativi da controllare");
  assert.deepEqual(documenti.flatMap(collegamentiRotti), []);
});

test("il controllo riconosce i collegamenti relativi e salta esterni, ancore e codice", () => {
  const testo = [
    "Vedi [il modello](modello-casi-d-uso/modello.md#diagramma) e ![figura](immagini/figura%201.png \"Figura\").",
    "Esterni: [OpenSpec](https://openspec.dev/docs/), [posta](mailto:a@b.it); ancora: [sopra](#struttura).",
    "In linea: `[non](conta.md)`.",
    "```md",
    "[nemmeno](questo.md)",
    "```",
    "Dopo il blocco: [scheletro](<scheletro.md>).",
  ].join("\n");
  assert.deepEqual(collegamentiRelativi(testo), ["modello-casi-d-uso/modello.md", "immagini/figura 1.png", "scheletro.md"]);
});

test("il controllo segnala il collegamento a un file che non esiste e accetta quello a un file presente", () => {
  const cartella = mkdtempSync(join(tmpdir(), "speccheck-collegamenti-"));
  try {
    writeFileSync(join(cartella, "presente.md"), "# Presente");
    const documento = join(cartella, "documento.md");
    writeFileSync(documento, "[sì](presente.md) e [no](manca.md)");
    const rotti = collegamentiRotti(documento);
    assert.equal(rotti.length, 1);
    assert.match(rotti[0] as string, /documento\.md -> manca\.md$/);
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
});

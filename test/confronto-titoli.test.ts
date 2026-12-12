import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiPerConfronto, preparaConfronto } from "../src/confronto.ts";

// Nel materiale del confronto i titoli dei documenti collegati si abbassano sotto la sezione del loro caso d'uso. I
// blocchi di codice seguono le regole di OpenSpec 2.1.1, come nella Lettura delle specifiche (decisione 01): si chiudono
// solo con lo stesso carattere e un recinto lungo almeno quanto l'apertura; una riga di soli apici con testo è codice in linea.
const CINEMA = path.join(fileURLToPath(new URL("..", import.meta.url)), "esempi", "progetto-cinema");
const DESIGN = path.join("openspec", "changes", "gestione-biglietteria", "design.md");

/** Materiale del confronto del progetto cinema con `blocco` aggiunto in fondo a design.md. */
async function materialeConDesign(blocco: string): Promise<string[]> {
  const radice = await mkdtemp(path.join(tmpdir(), "speccheck-titoli-"));
  try {
    await cp(CINEMA, radice, { recursive: true });
    const design = path.join(radice, DESIGN);
    await writeFile(design, `${await readFile(design, "utf8")}\n${blocco}\n## Dopo il blocco\nTesto finale.\n`);
    const lettura = await leggiPerConfronto(radice, "gestione-biglietteria");
    assert.equal(lettura.stato, "pronta");
    return preparaConfronto(lettura).split("\n");
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
}

const casi: Array<[string, string, string[]]> = [
  [
    "un blocco di quattro apici che contiene l'apertura di un blocco di tre",
    "````markdown\n```mermaid\n# UC9 Esempio\n````",
    ["```mermaid", "# UC9 Esempio"],
  ],
  ["un blocco con le tilde", "~~~sh\n# commento\n~~~", ["# commento"]],
  ["una riga di codice in linea fatta di soli apici", "```npm test```", ["```npm test```"]],
];

for (const [nome, blocco, invariate] of casi) {
  test(`decisioni 01 e 04: i titoli di design.md si abbassano anche dopo ${nome}`, async () => {
    const righe = await materialeConDesign(blocco);
    // design.md sta sotto «#### design.md»: i suoi titoli scendono di quattro livelli
    assert.ok(righe.includes("###### Dopo il blocco"), "titolo dopo il blocco abbassato");
    assert.ok(!righe.includes("## Dopo il blocco"), "titolo dopo il blocco rimasto al livello delle sezioni del materiale");
    for (const riga of invariate) assert.ok(righe.includes(riga), `riga del blocco cambiata: ${riga}`);
  });
}

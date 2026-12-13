import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiPerConfronto, preparaConfronto } from "../src/confronto.ts";

// I titoli dei documenti collegati si abbassano sotto la sezione del loro caso d'uso anche quando il file va a capo
// con il solo ritorno carrello, come già accade con CRLF e come leggono le righe la Lettura delle specifiche
// (decisione 01, OpenSpec 2.1.1) e i lettori dei casi d'uso.
const CINEMA = path.join(fileURLToPath(new URL("..", import.meta.url)), "esempi", "progetto-cinema");
const DESIGN = path.join("openspec", "changes", "gestione-biglietteria", "design.md");

/** Righe del materiale del confronto del progetto cinema con design.md riscritto da `riscrivi`. */
async function righeDelMateriale(riscrivi: (design: string) => string): Promise<string[]> {
  const radice = await mkdtemp(path.join(tmpdir(), "speccheck-titoli-cr-"));
  try {
    await cp(CINEMA, radice, { recursive: true });
    const design = path.join(radice, DESIGN);
    await writeFile(design, riscrivi(`${await readFile(design, "utf8")}\n## Ultima decisione\nTesto finale.\n`));
    const lettura = await leggiPerConfronto(radice, "gestione-biglietteria");
    assert.equal(lettura.stato, "pronta");
    return preparaConfronto(lettura).split("\n");
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
}

const fineRiga: Array<[string, string]> = [
  ["il solo ritorno carrello", "\r"],
  ["CRLF", "\r\n"],
];

for (const [nome, separatore] of fineRiga) {
  test(`decisioni 01 e 04: con ${nome} i titoli di design.md si abbassano e le righe restano separate`, async () => {
    const righe = await righeDelMateriale((design) => design.replace(/\r?\n/g, separatore));
    // design.md sta sotto «#### design.md»: i suoi titoli scendono di quattro livelli
    assert.ok(righe.includes("###### Ultima decisione"), "titolo di design.md abbassato");
    assert.ok(righe.includes("Testo finale."), "riga di design.md separata dalle altre");
    assert.ok(!righe.some((riga) => riga.includes("\r")), "ritorno carrello rimasto nel materiale");
  });
}

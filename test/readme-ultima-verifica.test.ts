import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { COMANDO_ULTIMA_VERIFICA, testoUltimaVerifica } from "../src/ultima-verifica.ts";
import { CARTELLA_VERIFICHE } from "../src/verifiche.ts";

// Il README è la guida del comando: questi test lo tengono allineato al codice.
const README = await readFile(new URL("../README.md", import.meta.url), "utf8");
const TITOLO = `## Comando ${COMANDO_ULTIMA_VERIFICA}`;
const sezione = README.split(/^## /m).find((parte) => `## ${parte.split(/\r?\n/, 1)[0]?.trim()}` === TITOLO) ?? "";

test("RV-35 il README ha la sezione del comando con il suo nome", () => {
  assert.ok(sezione, `nel README manca la sezione «${TITOLO}»`);
  assert.ok(sezione.includes(`/${COMANDO_ULTIMA_VERIFICA}`), "la sezione deve mostrare come si scrive il comando");
});

test("RV-35 il README dice da quale cartella il comando legge le verifiche", () => {
  assert.ok(sezione.includes(`\`${CARTELLA_VERIFICHE.replaceAll("\\", "/")}/\``));
});

test("RV-35 i messaggi senza verifiche del README sono quelli del comando", () => {
  assert.ok(sezione.includes(`«${testoUltimaVerifica([])}»`));
  assert.ok(sezione.includes(`«${testoUltimaVerifica([], "<nome>")}»`));
});

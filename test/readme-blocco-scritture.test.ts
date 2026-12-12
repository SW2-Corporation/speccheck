import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { AZIONE_SCRITTURA, rispostaScrittura } from "../src/blocco-scritture.ts";
import { COMANDO_ULTIMA_VERIFICA } from "../src/ultima-verifica.ts";
import { CARTELLA_VERIFICHE } from "../src/verifiche.ts";

// Il README è la guida del blocco delle scritture (RV-36, decisione 04): questi test lo tengono allineato al codice.
const README = await readFile(new URL("../README.md", import.meta.url), "utf8");
const TITOLO = "## Blocco delle scritture";
const sezione = README.split(/^## /m).find((parte) => `## ${parte.split(/\r?\n/, 1)[0]?.trim()}` === TITOLO) ?? "";

test("RV-36 il README ha la sezione del blocco delle scritture con l'azione bloccata", () => {
  assert.ok(sezione, `nel README manca la sezione «${TITOLO}»`);
  assert.ok(sezione.includes(`azione \`${AZIONE_SCRITTURA}\``), "la sezione deve nominare l'azione delle scritture rifiutate");
});

test("RV-36 il README dice da dove il blocco rilegge le verifiche e quale comando ne mostra il riepilogo", () => {
  assert.ok(sezione.includes(`\`${CARTELLA_VERIFICHE.replaceAll("\\", "/")}/\``));
  assert.ok(sezione.includes(`/${COMANDO_ULTIMA_VERIFICA} <change>`));
});

test("RV-36 il messaggio di rifiuto del README è quello del codice per il progetto cinema", () => {
  const rifiuto = rispostaScrittura(
    { azione: AZIONE_SCRITTURA, risorse: ["codice/biglietteria-service.ts"] },
    ["gestione-biglietteria"],
    { percorsi: ["codice"], escludi: [] },
    "/progetto-cinema",
  );
  assert.ok(rifiuto, "con un change bloccato la scrittura del codice è rifiutata");
  assert.ok(sezione.includes(rifiuto.message), "il README deve riportare il messaggio esatto");
});

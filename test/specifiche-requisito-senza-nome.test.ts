import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiSpecifica } from "../src/specifiche.ts";

// Decisione 01: il titolo `### Requirement:` comincia con l'identificativo; l'errore di lettura c'è solo senza identificativo.
const contesto = { file: "specs/prestiti/spec.md", capacita: "prestiti" };

test("RF-26 un titolo con il solo identificativo dà un requisito con il nome vuoto, senza errori di lettura", () => {
  const testo = ["## Requirements", "", "### Requirement: REQ-7", "SHALL: Il sistema registra il prestito.", ""].join("\n");
  const letto = leggiSpecifica(testo, contesto);
  assert.deepEqual(letto.errori, []);
  assert.equal(letto.requisiti.length, 1);
  assert.equal(letto.requisiti[0]!.id, "REQ-7");
  assert.equal(letto.requisiti[0]!.nome, "");
  assert.equal(letto.requisiti[0]!.riga, 3);
});

test("RF-26 gli spazi dopo il solo identificativo non entrano nel nome", () => {
  const testo = ["## Requirements", "", "### Requirement: REQ-7   ", "SHALL: Il sistema registra il prestito.", ""].join("\n");
  const letto = leggiSpecifica(testo, contesto);
  assert.deepEqual(letto.errori, []);
  assert.equal(letto.requisiti[0]!.id, "REQ-7");
  assert.equal(letto.requisiti[0]!.nome, "");
});

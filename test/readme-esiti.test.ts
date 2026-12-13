import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ESITI_CASO_D_USO } from "../src/verifiche.ts";

// La sezione «Esiti dei casi d'uso» del README elenca le regole dell'assunzione A9 che applica `esitoCasoDUso`.
// Questi test la tengono uguale all'Analisi dei Requisiti e al codice.
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");

/** Esito di ogni regola della sezione: il testo tra apici inversi alla fine della voce numerata. */
function esitiDelleRegole(): string[] {
  const inizio = readme.indexOf("\n### Esiti dei casi d'uso\n");
  assert.notEqual(inizio, -1, "il README non ha la sezione «Esiti dei casi d'uso»");
  const fine = readme.indexOf("\n#", inizio + 1);
  const testo = readme.slice(inizio, fine === -1 ? undefined : fine);
  return [...testo.matchAll(/^\d+\. .*: `([^`]+)`[;.]$/gm)].map((voce) => voce[1] as string);
}

test("RF-42: il README elenca le regole di A9 nell'ordine in cui si applicano", () => {
  assert.deepEqual(esitiDelleRegole(), [
    "non giudicato",
    "non coperto",
    "incoerente",
    "non coperto",
    "non determinabile",
    "parzialmente coperto",
    "coperto",
  ]);
});

test("RF-42: gli esiti delle regole del README sono tutti e soli gli esiti di un caso d'uso del codice", () => {
  assert.deepEqual(new Set(esitiDelleRegole()), new Set(ESITI_CASO_D_USO));
});


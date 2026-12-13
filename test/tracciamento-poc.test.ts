import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// Requisiti obbligatori dei change del Proof of Concept (poc-pacchetto, poc-lettura-ingressi, poc-verifica-change)
// nell'Analisi dei Requisiti, `documenti/esterni/tecnici/analisi-requisiti/requisiti.toml` del repository docs
// (commit 49ff438). Se l'Analisi cambia questi requisiti, l'elenco cambia con lei.
const OBBLIGATORI_POC = [
  "RF-1", "RF-5", "RF-17", "RF-18", "RF-19", "RF-20", "RF-21", "RF-22", "RF-23", "RF-24", "RF-25", "RF-26", "RF-29",
  "RF-30", "RF-31", "RF-32", "RF-33", "RF-34", "RF-40", "RF-41", "RF-42", "RF-51", "RF-52", "RF-53", "RF-54", "RF-55",
  "RF-57", "RF-58", "RF-76", "RF-78", "RF-129", "RF-132", "RF-144", "RF-145", "RF-146", "RF-148", "RF-151", "RF-152",
  "RF-155", "RQ-1", "RV-1", "RV-6", "RV-9", "RV-10", "RV-11", "RV-12", "RV-15", "RV-17", "RV-28", "RV-33",
];

// Requisiti desiderabili degli stessi change e di poc-verifica-codice e poc-prove-opencode (stesso requisiti.toml).
// Un desiderabile già realizzato non deve perdere il suo test senza che il tracciamento lo dica.
const DESIDERABILI_POC = ["RF-56", "RQ-14", "RV-27", "RV-29", "RV-30", "RV-35", "RV-36"];

const cartella = new URL("./", import.meta.url);
const QUESTO_FILE = "tracciamento-poc.test.ts";

/** Titoli dei test di un file: il primo argomento di `test(...)`, tra virgolette, apici o accenti gravi. */
function titoliDeiTest(testo: string): string[] {
  return [...testo.matchAll(/\btest\(\s*(["'`])([\s\S]*?)\1/g)].map((m) => m[2] ?? "");
}

const titoli = readdirSync(cartella)
  .filter((f) => f.endsWith(".test.ts") && f !== QUESTO_FILE)
  .flatMap((f) => titoliDeiTest(readFileSync(new URL(f, cartella), "utf8")));

/** Vero se il codice compare come parola intera: RF-1 non vale per RF-17. */
const citato = (codice: string, titolo: string) =>
  new RegExp(String.raw`(?<![\w-])` + codice + String.raw`(?!\d)`).test(titolo);

test("tracciamento: ogni requisito obbligatorio del PoC ha almeno un test con il suo codice nel titolo", () => {
  const senzaTest = OBBLIGATORI_POC.filter((codice) => !titoli.some((titolo) => citato(codice, titolo)));
  assert.deepEqual(senzaTest, []);
});

test("tracciamento: ogni requisito desiderabile del PoC ha almeno un test con il suo codice nel titolo", () => {
  const senzaTest = DESIDERABILI_POC.filter((codice) => !titoli.some((titolo) => citato(codice, titolo)));
  assert.deepEqual(senzaTest, []);
});

test("tracciamento: l'elenco dei requisiti del PoC non ha doppioni e i titoli si leggono", () => {
  const tutti = [...OBBLIGATORI_POC, ...DESIDERABILI_POC];
  assert.equal(new Set(tutti).size, tutti.length);
  assert.ok(titoli.length > OBBLIGATORI_POC.length, "nessun titolo letto dai file dei test");
});

test("tracciamento: un codice conta solo come parola intera", () => {
  assert.equal(citato("RF-1", "RF-17 lettura della configurazione"), false);
  assert.equal(citato("RF-1", "@req RF-1 installazione"), true);
  assert.equal(citato("RV-1", "RV-17, RV-1: il plugin installato"), true);
});

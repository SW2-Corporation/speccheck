import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PAROLE_MINIME_CITAZIONE } from "../src/citazioni.ts";
import { LIMITE_CARATTERI_RICHIESTA } from "../src/limite-richiesta.ts";

// La sezione «Skill speccheck-confronto» del README scrive i numeri dei controlli del secondo strumento: parole minime
// di una citazione (RF-55) e limite di dimensione di una richiesta (RF-58). Questi test li tengono uguali al codice.
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const skill = readFileSync(new URL("../.opencode/skills/speccheck-confronto/SKILL.md", import.meta.url), "utf8");

/** Testo della sezione «Skill speccheck-confronto», fino al titolo di secondo livello che segue. */
function sezione(): string {
  const inizio = readme.indexOf("\n## Skill speccheck-confronto\n");
  assert.notEqual(inizio, -1, "il README non ha la sezione «Skill speccheck-confronto»");
  const fine = readme.indexOf("\n## ", inizio + 1);
  return readme.slice(inizio, fine === -1 ? undefined : fine);
}

test("RF-55: il README e la skill scrivono le parole minime di una citazione del controllo", () => {
  assert.match(sezione(), new RegExp(`ogni citazione ha almeno ${PAROLE_MINIME_CITAZIONE} parole`));
  assert.match(skill, new RegExp(`citazione di almeno ${PAROLE_MINIME_CITAZIONE} parole`));
});

test("RF-58: il README scrive il limite di dimensione di una richiesta del codice", () => {
  const scritto = LIMITE_CARATTERI_RICHIESTA.toLocaleString("it-IT");
  assert.match(sezione(), new RegExp(`oltre ${scritto.replace(".", "\.")} caratteri la richiesta non parte`));
});

test("il README non presenta più come mancanti controlli già fatti", () => {
  assert.doesNotMatch(sezione(), /Non sono ancora fatti/);
});

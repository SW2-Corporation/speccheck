import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// La sezione «Installazione in un progetto» del README dice quando installa.sh si ferma e con quale codice d'uscita:
// questo test la tiene allineata ai codici che lo script usa davvero (RF-1).
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8").replace(/\r\n?/g, "\n");
const script = readFileSync(new URL("../installa.sh", import.meta.url), "utf8");

/** Testo della sezione di secondo livello con il titolo dato, fino alla sezione successiva. */
function sezione(titolo: string): string {
  const inizio = readme.indexOf(`\n## ${titolo}\n`);
  assert.ok(inizio >= 0, `manca la sezione «${titolo}» nel README`);
  const fine = readme.indexOf("\n## ", inizio + 1);
  return readme.slice(inizio, fine < 0 ? undefined : fine);
}

const installazione = sezione("Installazione in un progetto");

test("RF-1 il README dice ogni codice d'uscita di errore di installa.sh e nessun altro", () => {
  const nelloScript = [...new Set([...script.matchAll(/\bexit (\d+)\b/g)].map((m) => Number(m[1])))]
    .filter((codice) => codice !== 0)
    .sort();
  const nelReadme = [...new Set([...installazione.matchAll(/codice d'uscita (\d+)/g)].map((m) => Number(m[1])))].sort();
  assert.deepEqual(nelloScript, [1, 2]);
  assert.deepEqual(nelReadme, nelloScript);
});

test("RF-1 il README elenca i casi in cui installa.sh si ferma", () => {
  for (const caso of ["mostra l'uso", "non esiste", "non è una cartella", "repository di SpecCheck", "`npm ci` non riesce"]) {
    assert.ok(installazione.includes(caso), `il README non dice il caso «${caso}»`);
  }
});

test("RF-1 lo script ha i messaggi dei casi che il README elenca", () => {
  for (const messaggio of ["Uso: ", "non esiste.", "non è una cartella", "è il repository di SpecCheck", "Installazione delle dipendenze non riuscita"]) {
    assert.ok(script.includes(messaggio), `installa.sh non ha il messaggio «${messaggio}»`);
  }
});

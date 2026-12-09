import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// La tabella «Comandi» del README descrive gli script di package.json: questi test la tengono allineata.
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const script: Readonly<Record<string, string>> =
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).scripts ?? {};

/** Testo della sezione «## Comandi», fino alla sezione successiva. */
function sezioneComandi(testo: string): string {
  const inizio = testo.indexOf("\n## Comandi\n");
  assert.notEqual(inizio, -1, "il README non ha la sezione «Comandi»");
  const fine = testo.indexOf("\n## ", inizio + 1);
  return testo.slice(inizio, fine === -1 ? undefined : fine);
}

/** Nome dello script di ogni riga della tabella: `npm test` è lo script test, `npm run x …` lo script x. */
function scriptDellaTabella(sezione: string): string[] {
  return [...sezione.matchAll(/^\| `npm (?:run ([\w:-]+)|(test))\b[^`]*` \|/gm)].map((r) => r[1] ?? r[2] ?? "");
}

test("la tabella «Comandi» del README elenca ogni script di package.json, una volta sola", () => {
  const elencati = scriptDellaTabella(sezioneComandi(readme));
  assert.deepEqual([...elencati].sort(), Object.keys(script).sort());
});

test("le soglie di copertura scritte nel README sono quelle dello script copertura", () => {
  const riga = sezioneComandi(readme).split("\n").find((r) => r.startsWith("| `npm run copertura`")) ?? "";
  const [righeEFunzioni, rami] = [...riga.matchAll(/(\d+)%/g)].map((r) => r[1]);
  const copertura = script["copertura"] ?? "";
  assert.match(copertura, new RegExp(`--test-coverage-lines=${righeEFunzioni}\\b`));
  assert.match(copertura, new RegExp(`--test-coverage-functions=${righeEFunzioni}\\b`));
  assert.match(copertura, new RegExp(`--test-coverage-branches=${rami}\\b`));
});

test("lo script verifica esegue tipi e copertura, come dice il README", () => {
  assert.match(sezioneComandi(readme), /\| `npm run verifica` \| tipi, test e copertura \(`tipi` e `copertura`\)/);
  assert.equal(script["verifica"], "npm run tipi && npm run copertura");
});

test("una riga di comando senza script corrispondente non passa il confronto", () => {
  const tabella = "\n## Comandi\n\n| Comando | Cosa fa |\n|---|---|\n| `npm run sparito` | niente |\n| `npm test` | test |\n";
  assert.deepEqual(scriptDellaTabella(sezioneComandi(tabella)), ["sparito", "test"]);
  assert.throws(() => sezioneComandi("# Senza comandi\n"), /sezione «Comandi»/);
});

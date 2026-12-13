import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// La sezione «Workflow Verifica» del README descrive i job e i passi di .github/workflows/verifica.yml
// (SW2-Corporation/docs#438): questi test la tengono allineata al workflow.
const leggi = (percorso: string) => readFileSync(new URL(percorso, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const readme = leggi("../README.md");
const workflow = leggi("../.github/workflows/verifica.yml");

/** «job: passo» per ogni passo con nome del workflow, nell'ordine del file. */
function passiDelWorkflow(testo: string): string[] {
  const passi: string[] = [];
  let neiJob = false;
  let job = "";
  for (const riga of testo.split("\n")) {
    if (/^jobs:\s*$/.test(riga)) neiJob = true;
    else if (/^\S/.test(riga)) neiJob = false;
    if (!neiJob) continue;
    job = /^ {2}([\w-]+):\s*$/.exec(riga)?.[1] ?? job;
    const passo = /^ {6}- name: (.+)$/.exec(riga)?.[1];
    if (passo) passi.push(`${job}: ${passo.trim()}`);
  }
  return passi;
}

/** «job: passo» per ogni riga della tabella della sezione «## Workflow Verifica», nell'ordine del README. */
function passiDelReadme(testo: string): string[] {
  const inizio = testo.indexOf("\n## Workflow Verifica\n");
  assert.notEqual(inizio, -1, "il README non ha la sezione «Workflow Verifica»");
  const fine = testo.indexOf("\n## ", inizio + 1);
  const sezione = testo.slice(inizio, fine === -1 ? undefined : fine);
  return [...sezione.matchAll(/^\| `([\w-]+)` \| ([^|]+?) \|/gm)].map((m) => `${m[1]}: ${m[2]}`);
}

test("la sezione «Workflow Verifica» del README ha i job e i passi del workflow, nello stesso ordine", () => {
  const delWorkflow = passiDelWorkflow(workflow);
  assert.ok(delWorkflow.length > 0, "nessun passo con nome nel workflow");
  assert.deepEqual(passiDelReadme(readme), delWorkflow);
});

test("la lettura del workflow prende solo i passi con nome dei job", () => {
  const esempio = [
    "name: Prova",
    "jobs:",
    "  primo:",
    "    steps:",
    "      - uses: azione@v1",
    "      - name: Uno",
    "  # commento",
    "  secondo:",
    "    steps:",
    "      - name: Due",
    "altro:",
    "      - name: Fuori",
  ].join("\n");
  assert.deepEqual(passiDelWorkflow(esempio), ["primo: Uno", "secondo: Due"]);
});

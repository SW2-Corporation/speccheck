import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// Le azioni dei workflow si citano con il commit completo e la versione in commento (SW2-Corporation/docs#419):
// un'etichetta come v7 si sposta a ogni rilascio dell'azione e cambierebbe i controlli senza una pull request.
const CARTELLA = new URL("../.github/workflows/", import.meta.url);
const FISSATA = /^[\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/;

/** Le azioni citate in un workflow, con il numero di riga. */
function azioni(testo: string): { readonly riga: number; readonly azione: string }[] {
  return testo.split(/\r?\n/).flatMap((riga, i) => {
    const trovata = /^\s*(?:-\s+)?uses:\s*(.+?)\s*$/.exec(riga);
    return trovata ? [{ riga: i + 1, azione: trovata[1] as string }] : [];
  });
}

test("le azioni dei workflow sono fissate al commit completo con la versione in commento", () => {
  const workflow = readdirSync(CARTELLA).filter((nome) => /\.ya?ml$/.test(nome));
  assert.ok(workflow.length > 0, "nessun workflow trovato");
  for (const nome of workflow) {
    const trovate = azioni(readFileSync(new URL(nome, CARTELLA), "utf8"));
    assert.ok(trovate.length > 0, `${nome}: nessuna azione`);
    for (const { riga, azione } of trovate) assert.match(azione, FISSATA, `${nome}:${riga}`);
  }
});

test("la regola delle azioni fissate rifiuta etichette, commit abbreviati e versioni mancanti", () => {
  const fissata = "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1";
  assert.deepEqual(azioni(`steps:\n  - uses: ${fissata}\n    with:\n      uses: x`), [
    { riga: 2, azione: fissata },
    { riga: 4, azione: "x" },
  ]);
  assert.match(fissata, FISSATA);
  for (const sbagliata of [
    "actions/checkout@v7",
    "actions/checkout@3d3c42e",
    "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1",
    "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7",
  ]) {
    assert.doesNotMatch(sbagliata, FISSATA, sbagliata);
  }
});

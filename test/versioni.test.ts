import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// La versione di OpenCode è fissata per tutto il progetto (VE-2026-11-26.4): la CI controlla il binario,
// questi test anche l'interfaccia dei plugin e le versioni risolte.
const VERSIONE_OPENCODE = "2.3.2";
const PACCHETTI = ["@opencode/cli", "@opencode/plugin"];

// Solo i campi di package.json e package-lock.json che i test leggono.
interface Pacchetto {
  readonly version?: string;
  readonly devDependencies?: Readonly<Record<string, string>>;
  readonly packages?: Readonly<Record<string, { readonly version?: string }>>;
}

function leggiJson(percorso: string): Pacchetto {
  return JSON.parse(readFileSync(new URL(percorso, import.meta.url), "utf8"));
}

test("RV-17 package.json fissa OpenCode e la sua interfaccia dei plugin alla versione esatta 2.3.2", () => {
  const dipendenze = leggiJson("../package.json").devDependencies ?? {};
  for (const pacchetto of PACCHETTI) assert.equal(dipendenze[pacchetto], VERSIONE_OPENCODE, pacchetto);
});

test("RV-17 package-lock.json e le dipendenze installate risolvono OpenCode alla 2.3.2", () => {
  const blocco = leggiJson("../package-lock.json").packages ?? {};
  for (const pacchetto of PACCHETTI) {
    assert.equal(blocco[`node_modules/${pacchetto}`]?.version, VERSIONE_OPENCODE, `${pacchetto} in package-lock.json`);
    assert.equal(leggiJson(`../node_modules/${pacchetto}/package.json`).version, VERSIONE_OPENCODE, `${pacchetto} installato`);
  }
});

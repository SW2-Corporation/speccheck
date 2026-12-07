import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Vincoli della decisione 04 «Architettura del PoC», sezione «Conseguenze»: chi importa OpenCode, chi usa il
// disco, chi usa `.speccheck/` e verso delle dipendenze tra i componenti del diagramma.
const SRC = join(import.meta.dirname, "..", "src");
const moduli = readdirSync(SRC)
  .filter((nome) => nome.endsWith(".ts"))
  .sort()
  .map((nome) => ({ nome, testo: readFileSync(join(SRC, nome), "utf8") }));

/** Moduli importati (statici, dinamici e solo tipi), come scritti nel sorgente. */
function importati(testo: string): string[] {
  const trovati = [...testo.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?\sfrom\s+["']([^"']+)["']/g)];
  const dinamici = [...testo.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)];
  return [...trovati, ...dinamici].map((m) => m[1] as string);
}

const interni = (testo: string) => importati(testo).filter((m) => m.startsWith("./") || m.startsWith("../"));

test("decisione 04: solo il Plugin importa @opencode/plugin", () => {
  const altri = moduli
    .filter(({ nome, testo }) => nome !== "plugin.ts" && importati(testo).some((m) => m.startsWith("@opencode/")))
    .map(({ nome }) => nome);
  assert.deepEqual(altri, []);
});

test("decisione 04: nessun componente usa il Plugin", () => {
  const altri = moduli
    .filter(({ testo }) => interni(testo).some((m) => /(?:^|\/)plugin(?:\.ts)?$/.test(m)))
    .map(({ nome }) => nome);
  assert.deepEqual(altri, []);
});

test("decisione 04: solo il Registro delle verifiche usa la cartella .speccheck", () => {
  const altri = moduli
    .filter(({ nome, testo }) => nome !== "verifiche.ts" && /["'`/]\.speccheck\b/.test(testo))
    .map(({ nome }) => nome);
  assert.deepEqual(altri, []);
});

/** Vero se il modulo importato è il file system di Node.js (`node:fs`, `node:fs/promises`, `fs`). */
const eDisco = (modulo: string) => /^(?:node:)?fs(?:\/promises)?$/.test(modulo);

test("decisione 04: il disco lo usano solo Lettura degli ingressi e Registro delle verifiche", () => {
  // Lettura degli ingressi: ingressi.ts e ricerca-ingressi.ts; i lettori e l'analisi di speccheck.json sono puri
  const ammessi = ["ingressi.ts", "ricerca-ingressi.ts", "verifiche.ts"];
  const altri = moduli
    .filter(({ nome, testo }) => !ammessi.includes(nome) && importati(testo).some(eDisco))
    .map(({ nome }) => nome);
  assert.deepEqual(altri, []);
});

test("decisione 04: Lettura delle specifiche e Registro delle verifiche non usano altri componenti", () => {
  for (const nome of ["specifiche.ts", "verifiche.ts"]) {
    const modulo = moduli.find((m) => m.nome === nome);
    assert.ok(modulo, `${nome} non trovato in src/`);
    assert.deepEqual(interni(modulo.testo), [], `${nome} importa altri moduli di src/`);
  }
});

test("il controllo degli import riconosce le forme usate nel codice", () => {
  const esempio = [
    'import { Plugin } from "@opencode/plugin";',
    'import type { Requisito } from "./specifiche.ts";',
    "import {\n  a,\n  b,\n} from './configurazione.ts';",
    'export { c } from "../src/stato.ts";',
    'const m = await import("./plugin.ts");',
    'import { join } from "node:path";',
  ].join("\n");
  assert.deepEqual(importati(esempio), [
    "@opencode/plugin",
    "./specifiche.ts",
    "./configurazione.ts",
    "../src/stato.ts",
    "node:path",
    "./plugin.ts",
  ]);
  assert.deepEqual(interni(esempio), ["./specifiche.ts", "./configurazione.ts", "../src/stato.ts", "./plugin.ts"]);
  assert.deepEqual(
    ["node:fs", "node:fs/promises", "fs", "fs/promises", "node:path", "./fs.ts", "node:fsx"].map(eDisco),
    [true, true, true, true, false, false, false],
  );
});

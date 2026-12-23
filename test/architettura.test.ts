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

test("decisione 05: Lettura del codice TypeScript è una funzione pura che non usa altri componenti", () => {
  const modulo = moduli.find((m) => m.nome === "codice-typescript.ts");
  assert.ok(modulo, "codice-typescript.ts non trovato in src/");
  assert.deepEqual(importati(modulo.testo), []);
});

test("decisione 04: Lettura delle specifiche e Registro delle verifiche non usano altri componenti", () => {
  for (const nome of ["specifiche.ts", "verifiche.ts"]) {
    const modulo = moduli.find((m) => m.nome === nome);
    assert.ok(modulo, `${nome} non trovato in src/`);
    assert.deepEqual(interni(modulo.testo), [], `${nome} importa altri moduli di src/`);
  }
});

// Componente dei moduli di src/ di cui è certo (tabella dei componenti della decisione 04); gli altri non si controllano.
const COMPONENTE_DEL_MODULO: Record<string, string> = {
  "plugin.ts": "Plugin",
  "richieste.ts": "Plugin",
  "casi-d-uso.ts": "Lettura dei casi d'uso",
  "codice-typescript.ts": "Lettura del codice TypeScript",
  "controllo-ingressi.ts": "Controllo degli ingressi",
  "confronto.ts": "Verifica di un change",
  "change-inesistente.ts": "Verifica di un change",
  "citazioni.ts": "Verifica di un change",
  "configurazione.ts": "Lettura degli ingressi",
  "tentativi-giudizio.ts": "Verifica di un change",
  "diagrammi-casi-d-uso.ts": "Lettura dei casi d'uso",
  "testo-casi-d-uso.ts": "Lettura dei casi d'uso",
  "discrepanze.ts": "Lettura degli ingressi",
  "elementi-change.ts": "Verifica di un change",
  "limite-richiesta.ts": "Verifica di un change",
  "ingressi.ts": "Lettura degli ingressi",
  "esito-caso-d-uso.ts": "Verifica di un change",
  "ricerca-ingressi.ts": "Lettura degli ingressi",
  "requisiti-in-vigore.ts": "Lettura degli ingressi",
  // decisione 04 (SW2-Corporation/docs#354): la memoria tra i due tool la tiene Verifica di un change
  "memoria-verifiche.ts": "Verifica di un change",
  "specifiche.ts": "Lettura delle specifiche",
  "segnalazioni-lettura.ts": "Verifica di un change",
  "verifiche.ts": "Registro delle verifiche",
  "riepilogo-change.ts": "Verifica di un change",
  "ultima-verifica.ts": "Verifica di un change",
  "verifica-confronto.ts": "Verifica di un change",
  "blocco-scritture.ts": "Verifica di un change",
};

// Dipendenze «use» tra componenti del diagramma «Struttura» della decisione 04, con la Lettura del codice TypeScript
// e il Controllo degli ingressi della decisione 05 (il Controllo non usa il Registro delle verifiche).
const USA: Record<string, string[]> = {
  "Plugin": ["Verifica di un change", "Registro delle verifiche", "Controllo degli ingressi"],
  "Controllo degli ingressi": ["Lettura degli ingressi"],
  "Verifica di un change": ["Lettura degli ingressi", "Registro delle verifiche"],
  "Lettura degli ingressi": ["Lettura dei casi d'uso", "Lettura delle specifiche", "Lettura del codice TypeScript"],
  "Lettura dei casi d'uso": [],
  "Lettura delle specifiche": [],
  "Lettura del codice TypeScript": [],
  "Registro delle verifiche": [],
};

/** File di src/ importato, dal percorso scritto nel sorgente (`./x.ts`, `../src/x`). */
const fileImportato = (modulo: string) => {
  const nome = modulo.split("/").pop() as string;
  return nome.endsWith(".ts") ? nome : `${nome}.ts`;
};

test("decisione 04: le dipendenze tra componenti seguono il verso del diagramma", () => {
  const fuoriVerso: string[] = [];
  for (const { nome, testo } of moduli) {
    const da = COMPONENTE_DEL_MODULO[nome];
    if (!da) continue;
    for (const importato of interni(testo).map(fileImportato)) {
      const a = COMPONENTE_DEL_MODULO[importato];
      if (a && a !== da && !USA[da]?.includes(a)) fuoriVerso.push(`${nome} (${da}) usa ${importato} (${a})`);
    }
  }
  assert.deepEqual(fuoriVerso, []);
});

test("decisione 04: i moduli con un componente esistono e i componenti sono quelli del diagramma", () => {
  const nomi = moduli.map((m) => m.nome);
  assert.deepEqual(Object.keys(COMPONENTE_DEL_MODULO).filter((n) => !nomi.includes(n)), []);
  assert.deepEqual(Object.values(COMPONENTE_DEL_MODULO).filter((c) => !(c in USA)), []);
  assert.deepEqual(fileImportato("./specifiche.ts"), "specifiche.ts");
  assert.deepEqual(fileImportato("../src/verifiche"), "verifiche.ts");
});

test("decisione 04: il controllo degli import riconosce le forme usate nel codice", () => {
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

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

// Il catalogo delle discrepanze attese (RV-20) è il metro della misura di A18: se cita un file, un requisito o un nome
// del codice che non esiste più, SpecCheck viene confrontato con un elenco sbagliato.
const cinema = fileURLToPath(new URL("../esempi/progetto-cinema", import.meta.url));
const catalogo = readFileSync(join(cinema, "discrepanze.md"), "utf8");
const change = join(cinema, "openspec", "changes", "gestione-biglietteria");

function citati(espressione: RegExp, testo = catalogo): string[] {
  return [...new Set([...testo.matchAll(espressione)].map((m) => m[1] as string))];
}

function testiDi(cartella: string): string {
  return readdirSync(cartella)
    .map((nome) => readFileSync(join(cartella, nome), "utf8"))
    .join("\n");
}

test("RV-20 ogni percorso citato nel catalogo delle discrepanze esiste nel progetto di prova", () => {
  const percorsi = citati(/`((?:casi-d-uso|openspec|codice)\/[^`]*)`/g);
  assert.ok(percorsi.length > 0);
  assert.deepEqual(percorsi.filter((p) => !existsSync(join(cinema, p))), []);
});

test("RV-20 i casi d'uso citati con identificativo e titolo sono i titoli dei file dei casi d'uso", () => {
  const titoli = readdirSync(join(cinema, "casi-d-uso")).map(
    (nome) => readFileSync(join(cinema, "casi-d-uso", nome), "utf8").split(/\r\n|\r|\n/)[0],
  );
  const casi = citati(/`(UC\d+(?:\.\d+)* [^`]+)`/g);
  assert.ok(casi.length > 0);
  assert.deepEqual(casi.filter((c) => !titoli.includes(`# ${c}`)), []);
});

test("RV-20 i requisiti citati nel catalogo sono requisiti della specifica del change", () => {
  const specifica = readFileSync(join(change, "specs", "biglietteria", "spec.md"), "utf8");
  const requisiti = citati(/requisito \*(RF-\d+ [^*]+)\*/g);
  assert.ok(requisiti.length > 0);
  assert.deepEqual(requisiti.filter((r) => !specifica.includes(`### Requirement: ${r}\n`)), []);
});

test("RV-20 i componenti citati nel catalogo sono componenti del design del change", () => {
  const design = readFileSync(join(change, "design.md"), "utf8");
  const componenti = citati(/componente \*([^*]+)\*/g);
  assert.ok(componenti.length > 0);
  assert.deepEqual(componenti.filter((c) => !design.includes(`**${c}**`)), []);
});

test("RV-20 i nomi del codice TypeScript citati nel catalogo esistono nel codice target", () => {
  const codice = testiDi(join(cinema, "codice"));
  const righe = catalogo.split(/\r\n|\r|\n/).filter((r) => r.includes("**Codice TypeScript coinvolto:**"));
  const nomi = righe.flatMap((r) => citati(/`([A-Za-z_]\w*(?:\.\w+)*)`/g, r)).flatMap((n) => n.split("."));
  assert.ok(nomi.length > 0);
  assert.deepEqual([...new Set(nomi)].filter((n) => !new RegExp(`\\b${n}\\b`).test(codice)), []);
});

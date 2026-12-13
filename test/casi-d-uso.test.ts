import { test } from "node:test";
import assert from "node:assert/strict";
import { ordinaCasiDUso } from "../src/casi-d-uso.ts";

// Ordine dei testi dei casi d'uso per le richieste di giudizio (src/casi-d-uso.ts). Il testo si legge una volta sola,
// con il lettore di testo-casi-d-uso.ts (docs#215, «Lettore predefinito», punto 2): i suoi test sono in
// testo-casi-d-uso.test.ts e formato-testo-casi-d-uso.test.ts.

const voce = (id: string, file = `${id}.md`, nome = "Titolo") => ({ id, file, nome });

test("RQ-1 ordinaCasiDUso ordina per numero e, a parità, per file", () => {
  assert.deepEqual(
    ordinaCasiDUso([voce("UC10"), voce("UC2"), voce("UC1.1"), voce("UC1", "b.md"), voce("UC1", "a.md")]).map((c) => `${c.id} ${c.file}`),
    ["UC1 a.md", "UC1 b.md", "UC1.1 UC1.1.md", "UC2 UC2.md", "UC10 UC10.md"],
  );
});

test("RQ-1 ordinaCasiDUso: sotto-casi dopo il caso padre, a parità di identificativo per file, e non cambia l'elenco ricevuto", () => {
  const elenco = [voce("UC1.10", "e.md"), voce("UC1", "c.md"), voce("UC1.2", "d.md"), voce("UC1", "a.md"), voce("UC1", "b.md")];
  const copia = [...elenco];
  assert.deepEqual(
    ordinaCasiDUso(elenco).map((c) => `${c.id} ${c.file}`),
    ["UC1 a.md", "UC1 b.md", "UC1 c.md", "UC1.2 d.md", "UC1.10 e.md"],
  );
  assert.deepEqual(elenco, copia);
});

test("RQ-1 ordinaCasiDUso tiene nell'ordine ricevuto due voci con stesso identificativo e stesso file", () => {
  const prima = voce("UC7", "UC7.md", "Prima");
  const seconda = voce("UC7", "UC7.md", "Seconda");
  assert.deepEqual(ordinaCasiDUso([seconda, prima]).map((c) => c.nome), ["Seconda", "Prima"]);
});

test("RQ-1 ordinaCasiDUso mette il caso padre prima del sotto-caso anche quando il sotto-caso sta in un file che viene prima", () => {
  for (const elenco of [
    [voce("UC1.1", "a.md"), voce("UC1", "z.md")],
    [voce("UC1", "z.md"), voce("UC1.1", "a.md")],
  ]) {
    assert.deepEqual(ordinaCasiDUso(elenco).map((c) => `${c.id} ${c.file}`), ["UC1 z.md", "UC1.1 a.md"]);
  }
});

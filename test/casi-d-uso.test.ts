import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { analizzaCasoDUso, ordinaCasiDUso } from "../src/casi-d-uso.ts";

const CASI = new URL("../esempi/progetto-cinema/casi-d-uso/", import.meta.url);

test("analizzaCasoDUso legge identificativo, titolo e sezioni di un caso d'uso del modello", async () => {
  const testo = await readFile(new URL("UC3-applicare-un-codice-sconto.md", CASI), "utf8");
  const caso = analizzaCasoDUso(testo, "UC3-applicare-un-codice-sconto.md");
  assert.equal(caso.id, "UC3");
  assert.equal(caso.titolo, "Applicare un codice sconto");
  assert.deepEqual(
    [...caso.sezioni.keys()],
    ["Diagramma", "Descrizione", "Scenario principale", "Scenari alternativi", "Relazioni", "Termini"],
  );
  assert.match(caso.sezioni.get("Scenario principale") ?? "", /^1\. Lo Spettatore chiede di inserire un codice sconto\./);
});

test("analizzaCasoDUso accetta gli a capo di Windows e i sotto-casi d'uso", () => {
  const caso = analizzaCasoDUso("# UC1.2 Scegliere la poltrona\r\n\r\n## Descrizione\r\n\r\n- Attore principale: Spettatore.\r\n", "UC1.2.md");
  assert.equal(caso.id, "UC1.2");
  assert.equal(caso.titolo, "Scegliere la poltrona");
  assert.equal(caso.sezioni.get("Descrizione"), "- Attore principale: Spettatore.");
});

test("analizzaCasoDUso non confonde i titoli dentro il diagramma con le sezioni", () => {
  const caso = analizzaCasoDUso("# UC1 Prova\n\n## Diagramma\n\n```mermaid\nusecase-beta\n```\n\n## Termini\n\n- **A**: b.\n", "UC1.md");
  assert.deepEqual([...caso.sezioni.keys()], ["Diagramma", "Termini"]);
});

test("analizzaCasoDUso rifiuta un file senza titolo UCn", () => {
  assert.throws(() => analizzaCasoDUso("# Acquistare un biglietto\n", "senza-id.md"), /senza-id\.md: manca il titolo/);
  assert.throws(() => analizzaCasoDUso("## UC1 Sezione, non titolo\n", "sezione.md"), /manca il titolo/);
});

test("ordinaCasiDUso ordina per numero e rifiuta gli identificativi ripetuti", () => {
  const caso = (id: string, file = `${id}.md`) => analizzaCasoDUso(`# ${id} Titolo\n`, file);
  assert.deepEqual(
    ordinaCasiDUso([caso("UC10"), caso("UC2"), caso("UC1.1"), caso("UC1")]).map((c) => c.id),
    ["UC1", "UC1.1", "UC2", "UC10"],
  );
  assert.throws(() => ordinaCasiDUso([caso("UC1", "a.md"), caso("UC1", "b.md")]), /UC1 compare in a\.md e in b\.md/);
});

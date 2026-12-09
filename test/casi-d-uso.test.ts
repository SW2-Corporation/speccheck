import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { analizzaCasoDUso, leggiCasiDUso, ordinaCasiDUso, type CasoDUso } from "../src/casi-d-uso.ts";

const CASI = new URL("../esempi/progetto-cinema/casi-d-uso/", import.meta.url);

async function documentiCinema() {
  const nomi = (await readdir(CASI)).sort();
  return Promise.all(nomi.map(async (nome) => ({ file: `casi-d-uso/${nome}`, testo: await readFile(new URL(nome, CASI), "utf8") })));
}

function caso(testo: string, file: string): CasoDUso {
  const letto = analizzaCasoDUso(testo, file);
  assert.ok(letto, `${file} senza titolo`);
  return letto;
}

test("analizzaCasoDUso legge identificativo, titolo, riga e sezioni di un caso d'uso del modello", async () => {
  const letto = caso(await readFile(new URL("UC3-applicare-un-codice-sconto.md", CASI), "utf8"), "UC3.md");
  assert.equal(letto.id, "UC3");
  assert.equal(letto.titolo, "Applicare un codice sconto");
  assert.equal(letto.riga, 1);
  assert.deepEqual(
    [...letto.sezioni.keys()],
    ["Diagramma", "Descrizione", "Scenario principale", "Scenari alternativi", "Relazioni", "Termini"],
  );
  assert.match(letto.sezioni.get("Scenario principale") ?? "", /^1\. Lo Spettatore chiede di inserire un codice sconto\./);
});

test("analizzaCasoDUso accetta gli a capo di Windows, i sotto-casi d'uso e righe vuote prima del titolo", () => {
  const letto = caso("\r\n\r\n# UC1.2 Scegliere la poltrona\r\n\r\n## Descrizione\r\n\r\n- Attore principale: Spettatore.\r\n", "UC1.2.md");
  assert.equal(letto.id, "UC1.2");
  assert.equal(letto.titolo, "Scegliere la poltrona");
  assert.equal(letto.riga, 3);
  assert.equal(letto.sezioni.get("Descrizione"), "- Attore principale: Spettatore.");
});

test("analizzaCasoDUso non confonde i titoli dentro il diagramma con le sezioni", () => {
  const letto = caso("# UC1 Prova\n\n## Diagramma\n\n```mermaid\nusecase-beta\n```\n\n## Termini\n\n- **A**: b.\n", "UC1.md");
  assert.deepEqual([...letto.sezioni.keys()], ["Diagramma", "Termini"]);
});

test("analizzaCasoDUso non dà un caso d'uso senza il titolo UCn", () => {
  assert.equal(analizzaCasoDUso("# Acquistare un biglietto\n", "senza-id.md"), undefined);
  assert.equal(analizzaCasoDUso("## UC1 Sezione, non titolo\n", "sezione.md"), undefined);
});

test("ordinaCasiDUso ordina per numero e, a parità, per file", () => {
  const voce = (id: string, file = `${id}.md`) => caso(`# ${id} Titolo\n`, file);
  assert.deepEqual(
    ordinaCasiDUso([voce("UC10"), voce("UC2"), voce("UC1.1"), voce("UC1", "b.md"), voce("UC1", "a.md")]).map((c) => `${c.id} ${c.file}`),
    ["UC1 a.md", "UC1 b.md", "UC1.1 UC1.1.md", "UC2 UC2.md", "UC10 UC10.md"],
  );
});

test("leggiCasiDUso legge diagrammi e testi del progetto cinema", async () => {
  const letti = await leggiCasiDUso(await documentiCinema());
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(letti.testi.map((c) => c.id), ["UC1", "UC2", "UC3"]);
  assert.deepEqual(letti.sezioniDiTesto, [
    { id: "UC1", file: "casi-d-uso/UC1-acquistare-un-biglietto.md", riga: 1 },
    { id: "UC2", file: "casi-d-uso/UC2-autenticarsi.md", riga: 1 },
    { id: "UC3", file: "casi-d-uso/UC3-applicare-un-codice-sconto.md", riga: 1 },
  ]);
  const nelDiagrammaDiUC1 = letti.casiNeiDiagrammi.filter((o) => o.file.includes("UC1-")).map((o) => o.id);
  assert.deepEqual(nelDiagrammaDiUC1.sort(), ["UC1", "UC2", "UC3"]);
});

test("leggiCasiDUso segnala un file senza titolo e un diagramma che non si legge", async () => {
  const letti = await leggiCasiDUso([
    { file: "casi-d-uso/senza-titolo.md", testo: "Testo senza titolo.\n" },
    { file: "casi-d-uso/UC9-prova.md", testo: "# UC9 Prova\n\n## Diagramma\n\n```mermaid\nnon è mermaid\n```\n" },
  ]);
  assert.deepEqual(letti.testi.map((c) => c.id), ["UC9"]);
  assert.ok(letti.errori.some((e) => e.file === "casi-d-uso/senza-titolo.md" && /manca il titolo/.test(e.motivo)));
  assert.ok(letti.errori.some((e) => e.file === "casi-d-uso/UC9-prova.md"));
});

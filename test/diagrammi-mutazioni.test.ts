import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiDiagramma, motivoSintassiMermaid } from "../src/diagrammi-casi-d-uso.ts";

// Casi della lettura dei diagrammi (RV-10, RF-19, RF-30) che nessun test fissava: titolo della sezione con altro
// testo dopo «Diagramma», blocco chiuso da un'altra apertura, ordine degli errori, riga di un caso d'uso dichiarato
// dentro una relazione accanto a identificativi che lo contengono.

/** File dei casi d'uso con il diagramma dato; `apertura` e `chiusura` sono le righe del blocco di codice. */
const fileCon = (righe: readonly string[], apertura = "```mermaid", chiusura = "```") =>
  ["# UC1 Prenotare un posto", "", "## Diagramma", "", apertura, ...righe, chiusura].join("\n");

// riga del file della prima riga del diagramma
const R = 6;

test("RV-10 «## Diagramma» seguito da altro testo non è il titolo della sezione", async () => {
  const letti = await leggiDiagramma({
    file: "c.md",
    testo: "# UC1 A\n\n## Diagramma dei casi d'uso\n\n```mermaid\nusecase-beta\nUC1(\"UC1 A\")\n```\n",
  });
  assert.deepEqual(letti.casiDUso, []);
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: 1, motivo: "manca la sezione «## Diagramma» del modello dei casi d'uso" },
  ]);
});

test("RV-10 RF-30 una riga «```mermaid» non chiude il blocco aperto: il blocco non è chiuso", async () => {
  const letti = await leggiDiagramma({
    file: "c.md",
    testo: fileCon(["usecase-beta", 'UC1("UC1 Prenotare")'], "```mermaid", "```mermaid"),
  });
  assert.deepEqual(letti.casiDUso, []);
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: R - 1, motivo: "il blocco di codice della sezione «## Diagramma» non è chiuso" },
  ]);
});

test("RF-30 gli errori di un file sono in ordine di riga, anche quando il blocco in più viene dopo un'etichetta errata", async () => {
  const testo = `${fileCon(["usecase-beta", 'UC1("Prenotare")'])}\n\n\`\`\`text\nx\n\`\`\`\n`;
  const letti = await leggiDiagramma({ file: "c.md", testo });
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: R + 1, motivo: "l'etichetta «Prenotare» non è nella forma «UCn Titolo» del modello" },
    { file: "c.md", riga: R + 4, motivo: "la sezione «## Diagramma» ha più di un blocco di codice" },
  ]);
});

test("RF-19 un caso d'uso dichiarato in una relazione ha la riga della relazione, non quella di UC10 che lo contiene", async () => {
  const letti = await leggiDiagramma({
    file: "c.md",
    testo: fileCon(["usecase-beta", "actor S", 'UC10("UC10 Altro")', 'S -- UC1("UC1 Prenotare")']),
  });
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(letti.casiDUso, [
    { id: "UC10", nome: "Altro", file: "c.md", riga: R + 2 },
    { id: "UC1", nome: "Prenotare", file: "c.md", riga: R + 3 },
  ]);
  assert.deepEqual(letti.relazioni, [{ tipo: "associazione", da: "S", a: "UC1", file: "c.md" }]);
});

test("RF-19 un caso d'uso dichiarato in una relazione non prende la riga di un attore che finisce con il suo identificativo", async () => {
  const letti = await leggiDiagramma({
    file: "c.md",
    testo: fileCon(["usecase-beta", "actor XUC1", 'XUC1 -- UC1("UC1 Prenotare")']),
  });
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(letti.attori, [{ id: "XUC1", nome: "XUC1" }]);
  assert.deepEqual(letti.casiDUso, [{ id: "UC1", nome: "Prenotare", file: "c.md", riga: R + 2 }]);
});

test("RV-10 la sezione «## Diagramma» si legge anche nella prima riga del file", async () => {
  const testo = ["## Diagramma", "", "```mermaid", "usecase-beta", 'UC1("UC1 Prenotare")', "```", ""].join("\n");
  const letti = await leggiDiagramma({ file: "c.md", testo });
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(letti.casiDUso, [{ id: "UC1", nome: "Prenotare", file: "c.md", riga: 5 }]);
});

test("RF-30 un secondo blocco senza lingua è un solo errore, alla riga della sua apertura", async () => {
  const testo = [fileCon(["usecase-beta", 'UC1("UC1 Prenotare")']), "", "```", "x", "```", ""].join("\n");
  const letti = await leggiDiagramma({ file: "c.md", testo });
  assert.deepEqual(letti.casiDUso, [{ id: "UC1", nome: "Prenotare", file: "c.md", riga: R + 1 }]);
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: R + 4, motivo: "la sezione «## Diagramma» ha più di un blocco di codice" },
  ]);
});

test("RV-16 un messaggio del parser con atteso e trovato ma senza colonna si riporta com'è, su una riga", () => {
  const messaggio = "Parse error: Expecting token of type --> NEWLINE <-- but found --> 'x' <-- at line 2";
  assert.equal(motivoSintassiMermaid(messaggio), `sintassi di Mermaid non valida: ${messaggio}`);
});

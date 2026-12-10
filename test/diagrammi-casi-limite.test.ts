import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiDiagramma } from "../src/diagrammi-casi-d-uso.ts";

// Casi limite della lettura dei diagrammi (RV-10, RF-19, RF-30): elementi non dichiarati, identificativi a più cifre,
// spazi in più ed etichette fuori dal modello. Il comportamento è quello di Mermaid 12.3.0 letto dal lettore.

/** File dei casi d'uso con il diagramma dato; `apertura` e `chiusura` sono le righe del blocco di codice. */
const fileCon = (righe: readonly string[], apertura = "```mermaid", chiusura = "```") =>
  ["# UC1 Prenotare un posto", "", "## Diagramma", "", apertura, ...righe, chiusura].join("\n");

// riga del file della prima riga del diagramma
const R = 6;

test("RF-19 RF-30 un caso d'uso usato in una relazione e mai dichiarato è un errore alla riga della relazione", async () => {
  const letti = await leggiDiagramma({
    file: "c.md",
    testo: fileCon(["usecase-beta", "actor Studente", 'UC1("UC1 Prenotare")', "Studente -- UC1", "Studente -- UC2"]),
  });
  assert.deepEqual(letti.attori, [{ id: "Studente", nome: "Studente" }]);
  assert.deepEqual(letti.casiDUso, [{ id: "UC1", nome: "Prenotare", file: "c.md", riga: R + 2 }]);
  assert.deepEqual(letti.relazioni, [{ tipo: "associazione", da: "Studente", a: "UC1", file: "c.md" }]);
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: R + 4, motivo: "l'etichetta «UC2» non è nella forma «UCn Titolo» del modello" },
  ]);
});

test("RV-10 RF-30 un attore senza «actor» è un caso d'uso per Mermaid: errore e relazione esclusa", async () => {
  const letti = await leggiDiagramma({
    file: "c.md",
    testo: fileCon(["usecase-beta", 'UC1("UC1 Prenotare")', "Docente -- UC1"]),
  });
  assert.deepEqual(letti.attori, []);
  assert.deepEqual(letti.casiDUso, [{ id: "UC1", nome: "Prenotare", file: "c.md", riga: R + 1 }]);
  assert.deepEqual(letti.relazioni, []);
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: R + 2, motivo: "l'etichetta «Docente» non è nella forma «UCn Titolo» del modello" },
  ]);
});

test("RF-19 RF-21 identificativi e sotto-casi d'uso con più cifre si leggono con il punto", async () => {
  const letti = await leggiDiagramma({
    file: "c.md",
    testo: fileCon([
      "usecase-beta",
      "actor A",
      'UC10("UC10 Annullare")',
      'UC10_12("UC10.12 Annullare tutto")',
      "A -- UC10",
      "UC10 ..> : include UC10_12",
    ]),
  });
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(letti.casiDUso, [
    { id: "UC10", nome: "Annullare", file: "c.md", riga: R + 2 },
    { id: "UC10.12", nome: "Annullare tutto", file: "c.md", riga: R + 3 },
  ]);
  assert.deepEqual(letti.relazioni, [
    { tipo: "associazione", da: "A", a: "UC10", file: "c.md" },
    { tipo: "inclusione", da: "UC10", a: "UC10.12", file: "c.md" },
  ]);
});

test("RF-19 gli spazi in più dell'etichetta non entrano nel nome, anche con spazi in fondo alle righe del blocco", async () => {
  const letti = await leggiDiagramma({
    file: "c.md",
    testo: fileCon(["usecase-beta", "actor A", 'UC1("UC1   Prenotare un posto   ")', "A -- UC1"], "```mermaid   ", "```  "),
  });
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(letti.casiDUso, [{ id: "UC1", nome: "Prenotare un posto", file: "c.md", riga: R + 2 }]);
});

test("RV-10 RF-30 un identificativo minuscolo o un'etichetta senza titolo sono fuori dal modello", async () => {
  for (const [dichiarazione, etichetta] of [
    ['uc1("uc1 Prenotare")', "uc1 Prenotare"],
    ['UC1("UC1")', "UC1"],
  ] as const) {
    const id = dichiarazione.slice(0, 3);
    const letti = await leggiDiagramma({
      file: "c.md",
      testo: fileCon(["usecase-beta", "actor A", dichiarazione, `A -- ${id}`]),
    });
    assert.deepEqual(letti.casiDUso, [], etichetta);
    assert.deepEqual(letti.relazioni, [], etichetta);
    assert.deepEqual(letti.errori, [
      { file: "c.md", riga: R + 2, motivo: `l'etichetta «${etichetta}» non è nella forma «UCn Titolo» del modello` },
    ]);
  }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiDiagramma, motivoSintassiMermaid } from "../src/diagrammi-casi-d-uso.ts";

/** File dei casi d'uso secondo il modello di speccheck#1, con il diagramma dato. */
const fileCon = (diagramma: string) =>
  ["# UC1 Prenotare un posto", "", "## Diagramma", "", "```mermaid", ...diagramma.split("\n"), "```", "", "## Descrizione", ""].join("\n");

// prima riga del sorgente del diagramma nei file di fileCon
const R = 6;

const motivoDi = async (diagramma: string) => {
  const letti = await leggiDiagramma({ file: "c.md", testo: fileCon(diagramma) });
  assert.equal(letti.errori.length, 1);
  return letti.errori[0];
};

const SENZA_INGLESE = /Expecting|found|Error parsing|No diagram type/;

test("RV-16 RF-30 sintassi di Mermaid non valida: colonna, elementi attesi e testo trovato in italiano", async () => {
  const errore = await motivoDi("usecase-beta\ndirection LR\nactor A\n  A -- -- UC1");
  assert.equal(errore?.riga, R + 3);
  assert.equal(
    errore?.motivo,
    "sintassi di Mermaid non valida alla colonna 8: atteso `IDENTIFIER`, `PLAIN_STRING` o `MARKDOWN_STRING`, trovato «--»",
  );
  assert.doesNotMatch(errore?.motivo ?? "", SENZA_INGLESE);
});

test("RV-16 RF-30 un solo elemento atteso e la riga che finisce prima: «trovato la fine della riga»", async () => {
  const errore = await motivoDi('usecase-beta\nactor A\nA --> UC1("UC1 Prenotare"');
  assert.equal(errore?.riga, R + 2);
  assert.equal(errore?.motivo, "sintassi di Mermaid non valida alla colonna 26: atteso `RPAREN`, trovato la fine della riga");
});

test("RV-16 RF-30 un'inclusione senza i due punti dice che cosa si aspettava al loro posto", async () => {
  const errore = await motivoDi('usecase-beta\nUC1("UC1 Prenotare")\nUC1 ..> UC2 : <<include');
  assert.equal(errore?.riga, R + 2);
  assert.equal(errore?.motivo, "sintassi di Mermaid non valida alla colonna 9: atteso `COLON`, trovato «UC2»");
});

test("RV-16 RF-30 un testo che non dichiara un tipo di diagramma di Mermaid non ripete il diagramma", async () => {
  const errore = await motivoDi("casi d'uso\nStudente -- UC1");
  assert.equal(errore?.riga, R);
  assert.equal(
    errore?.motivo,
    "sintassi di Mermaid non valida: la prima riga non dichiara un tipo di diagramma (per i casi d'uso `usecase-beta`)",
  );
});

test("RV-16 un messaggio del parser di forma non prevista resta su una riga, senza dettagli inventati", () => {
  assert.equal(
    motivoSintassiMermaid("Errore\n  imprevisto   del parser"),
    "sintassi di Mermaid non valida: Errore imprevisto del parser",
  );
});

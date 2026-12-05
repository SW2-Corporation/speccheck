import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { leggiSpecifica, leggiSpecificheOpenSpec } from "../src/specifiche.ts";

const PRINCIPALE = `# Prestiti

## Purpose
Prestiti della biblioteca.

## Requirements

### Requirement: REQ-1 Prestito di un libro
Il sistema SHALL registrare il prestito di un libro disponibile.
Casi d'uso: UC1, UC1.2
Tipo: funzionale

#### Scenario: Libro disponibile
- **WHEN** il bibliotecario registra il prestito di un libro disponibile
- **THEN** il libro risulta in prestito

#### Scenario: Libro già in prestito
- **WHEN** il libro è già in prestito
- **THEN** il sistema rifiuta il prestito

### Requirement: REQ-2 Tempo di risposta
Il sistema SHALL rispondere entro 2 secondi.
Tipo: performance

#### Scenario: Ricerca
- **WHEN** il bibliotecario cerca un libro
- **THEN** il risultato arriva entro 2 secondi
`;

const DELTA = `# Delta

## ADDED Requirements

### Requirement: REQ-3 Restituzione
Il sistema SHALL registrare la restituzione.
Casi d'uso: UC2

#### Scenario: Restituzione
- **WHEN** il bibliotecario registra la restituzione
- **THEN** il libro torna disponibile

## REMOVED Requirements

### Requirement: REQ-2 Tempo di risposta
**Reason**: non serve più
`;

test("RF-26 legge identificativo, nome, testo, scenari, tipo e casi d'uso dalle specifiche principali", () => {
  const letto = leggiSpecifica(PRINCIPALE, { file: "specs/prestiti/spec.md", capacita: "prestiti" });
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti[0], {
    id: "REQ-1",
    nome: "Prestito di un libro",
    testo: "Il sistema SHALL registrare il prestito di un libro disponibile.",
    scenari: ["Libro disponibile", "Libro già in prestito"],
    tipo: "funzionale",
    casiUso: ["UC1", "UC1.2"],
    capacita: "prestiti",
    file: "specs/prestiti/spec.md",
    riga: 8,
  });
});

test("RV-12 accetta i tipi in inglese e lascia senza tipo e senza casi d'uso un requisito che non li dichiara", () => {
  const letto = leggiSpecifica(PRINCIPALE, { file: "spec.md", capacita: "prestiti" });
  assert.equal(letto.requisiti[1]?.tipo, "prestazionale");
  assert.deepEqual(letto.requisiti[1]?.casiUso, []);
  const senza = leggiSpecifica("## Requirements\n\n### Requirement: REQ-9 Nome\nTesto.\n", { file: "spec.md", capacita: "c" });
  assert.equal(senza.requisiti[0]?.tipo, undefined);
  assert.deepEqual(senza.requisiti[0]?.scenari, []);
});

test("RF-26 legge dalle specifiche delta i requisiti ADDED e MODIFIED con il nome del change, non quelli REMOVED", () => {
  const letto = leggiSpecifica(DELTA, { file: "changes/c1/specs/prestiti/spec.md", capacita: "prestiti", change: "c1" });
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(
    letto.requisiti.map((r) => [r.id, r.change, r.casiUso]),
    [["REQ-3", "c1", ["UC2"]]],
  );
});

test("RV-12 un nome senza identificativo è un errore di lettura con file e riga, e il requisito non si legge", () => {
  const testo = "## Requirements\n\n### Requirement: Prestito senza codice\nTesto.\n\n### Requirement: REQ-4 Con codice\nTesto.\n";
  const letto = leggiSpecifica(testo, { file: "specs/a/spec.md", capacita: "a" });
  assert.deepEqual(letto.errori, [
    { file: "specs/a/spec.md", riga: 3, motivo: "il nome del requisito non comincia con un identificativo: «Prestito senza codice»" },
  ]);
  assert.deepEqual(letto.requisiti.map((r) => r.id), ["REQ-4"]);
});

test("RF-30 tipo sconosciuto, caso d'uso non valido e requisito delta fuori sezione sono errori di lettura con la riga", () => {
  const testo = "## Requirements\n\n### Requirement: REQ-5 Nome\nTipo: sicurezza\nCasi d'uso: UC1, caso uno\n";
  const letto = leggiSpecifica(testo, { file: "f.md", capacita: "a" });
  assert.deepEqual(letto.errori.map((e) => [e.riga, e.motivo]), [
    [4, "tipo di requisito sconosciuto: «sicurezza»"],
    [5, "identificativo di caso d'uso non valido: «caso uno»"],
  ]);
  assert.deepEqual(letto.requisiti[0]?.casiUso, ["UC1"]);
  const fuori = leggiSpecifica("## Altro\n\n### Requirement: REQ-6 Nome\n", { file: "d.md", capacita: "a", change: "c" });
  assert.deepEqual(fuori.errori.map((e) => e.riga), [3]);
  assert.deepEqual(fuori.requisiti, []);
});

test("RF-26 ignora i titoli dentro i blocchi di codice e accetta le righe con CRLF", () => {
  const testo = "## Requirements\r\n\r\n### Requirement: REQ-7 Nome\r\nTesto.\r\n```\r\n### Requirement: finto\r\n```\r\n";
  const letto = leggiSpecifica(testo, { file: "f.md", capacita: "a" });
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti.map((r) => r.id), ["REQ-7"]);
});

test("RF-26 legge specifiche principali e change non archiviati di una cartella di OpenSpec, non l'archivio", () => {
  const cartella = mkdtempSync(path.join(tmpdir(), "speccheck-"));
  try {
    const scrivi = (rel: string, testo: string) => {
      mkdirSync(path.dirname(path.join(cartella, rel)), { recursive: true });
      writeFileSync(path.join(cartella, rel), testo);
    };
    scrivi("specs/prestiti/spec.md", PRINCIPALE);
    scrivi("changes/c1/specs/prestiti/spec.md", DELTA);
    scrivi("changes/archive/2026-01-01-vecchio/specs/prestiti/spec.md", "## ADDED Requirements\n\n### Requirement: REQ-99 Vecchio\n");
    scrivi("changes/c2/proposal.md", "# Senza specifiche\n");
    const letto = leggiSpecificheOpenSpec(cartella);
    assert.deepEqual(letto.errori, []);
    assert.deepEqual(
      letto.requisiti.map((r) => [r.id, r.file, r.change ?? null]),
      [
        ["REQ-1", "specs/prestiti/spec.md", null],
        ["REQ-2", "specs/prestiti/spec.md", null],
        ["REQ-3", "changes/c1/specs/prestiti/spec.md", "c1"],
      ],
    );
    assert.deepEqual(leggiSpecificheOpenSpec(cartella), letto, "RQ-1: la stessa lettura dà lo stesso risultato");
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
});

test("RF-26 una cartella di OpenSpec senza specifiche dà un risultato vuoto", () => {
  assert.deepEqual(leggiSpecificheOpenSpec(path.join(tmpdir(), "speccheck-cartella-inesistente")), { requisiti: [], errori: [] });
});

// Nomi dei requisiti e sezioni delta come in OpenSpec 2.1.1 (decisione 01, RF-26): il prefisso «Requirement:» con
// qualunque maiuscola, la chiusura «#» del titolo che non fa parte del nome, «## ADDED Requirements ##» come sezione delta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiSpecifica } from "../src/specifiche.ts";

const CONTESTO = { file: "f.md", capacita: "prestiti" };

const TITOLI = [
  "## Requirements",
  "",
  "### Requirement: REQ-1 Prestito di un libro ##",
  "SHALL: Il sistema registra il prestito di un libro disponibile.",
  "",
  "#### Scenario: Libro disponibile",
  "- **WHEN** il bibliotecario registra il prestito",
  "- **THEN** il libro risulta in prestito",
  "",
  "### requirement: REQ-2 Restituzione",
  "SHALL: Il sistema registra la restituzione di un libro in prestito.",
  "",
  "#### Scenario: Libro restituito",
  "- **WHEN** il bibliotecario registra la restituzione",
  "- **THEN** il libro risulta disponibile",
  "",
  "### REQUIREMENT: REQ-3 ###",
  "SHALL: Il sistema mostra i prestiti scaduti.",
  "",
  "#### Scenario: Prestito scaduto",
  "- **WHEN** un prestito supera la data di restituzione",
  "- **THEN** il prestito compare tra gli scaduti",
  "",
  "### Requirement: REQ-4 Catalogo in C#",
  "SHALL: Il sistema esporta il catalogo per un programma in C#.",
  "",
  "#### Scenario: Esportazione",
  "- **WHEN** il bibliotecario esporta il catalogo",
  "- **THEN** il file contiene tutti i libri",
  "",
].join("\n");

/** Nomi dei requisiti di `openspec show --json` (CLI 2.1.1) per una specifica principale. */
function nomiDiOpenSpec(specifica: string): string[] {
  const cartella = mkdtempSync(path.join(tmpdir(), "speccheck-openspec-"));
  try {
    mkdirSync(path.join(cartella, "openspec", "specs", "prestiti"), { recursive: true });
    const intestazione = "# Prestiti\n\n## Purpose\nPrestiti della biblioteca, per la prova dei nomi dei requisiti.\n\n";
    writeFileSync(path.join(cartella, "openspec", "specs", "prestiti", "spec.md"), intestazione + specifica);
    const cli = fileURLToPath(new URL("../node_modules/@fission-ai/openspec/bin/openspec.js", import.meta.url));
    const json = execFileSync(process.execPath, [cli, "show", "prestiti", "--type", "spec", "--json"], {
      cwd: cartella,
      encoding: "utf8",
      env: { ...process.env, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", OPENSPEC_NO_UPDATE_CHECK: "1" },
    });
    return (JSON.parse(json) as { requirements: { name: string }[] }).requirements.map((r) => r.name);
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
}

test("RF-26 il prefisso «Requirement:» vale con qualunque maiuscola e la chiusura «#» non fa parte del nome", () => {
  const letto = leggiSpecifica(TITOLI, CONTESTO);
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(
    letto.requisiti.map((r) => [r.id, r.nome]),
    [["REQ-1", "Prestito di un libro"], ["REQ-2", "Restituzione"], ["REQ-3", ""], ["REQ-4", "Catalogo in C#"]],
  );
});

test("RF-26 identificativi e nomi dei requisiti coincidono con quelli di openspec show --json della CLI di OpenSpec 2.1.1", () => {
  const letti = leggiSpecifica(TITOLI, CONTESTO).requisiti.map((r) => `${r.id} ${r.nome}`.trim());
  assert.deepEqual(letti, nomiDiOpenSpec(TITOLI));
});

test("RF-26 una sezione delta con la chiusura «#» è la stessa sezione senza chiusura", () => {
  const delta = [
    "## ADDED Requirements ##",
    "",
    "### requirement: REQ-9 Rinnovo di un prestito ##",
    "SHALL: Il sistema rinnova un prestito non scaduto.",
    "",
    "#### Scenario: Rinnovo",
    "- **WHEN** il lettore chiede il rinnovo",
    "- **THEN** la data di restituzione si sposta",
    "",
    "## REMOVED Requirements ##",
    "",
    "### Requirement: REQ-2 Restituzione",
    "**Reason**: sostituito",
    "",
  ].join("\n");
  const letto = leggiSpecifica(delta, { ...CONTESTO, change: "rinnovi" });
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti.map((r) => [r.id, r.nome, r.change]), [["REQ-9", "Rinnovo di un prestito", "rinnovi"]]);
});

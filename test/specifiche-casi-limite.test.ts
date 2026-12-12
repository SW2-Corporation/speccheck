// Casi limite della lettura delle specifiche di OpenSpec (decisione 01): scenari senza il prefisso «Scenario:», con il
// prefisso in altre maiuscole o con la chiusura «#», fine riga CRLF, tipo con le maiuscole, titoli «Requirement:» fuori
// dal livello 3.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiSpecifica } from "../src/specifiche.ts";

const CONTESTO = { file: "f.md", capacita: "prestiti" };

/** Nomi degli scenari di `openspec show --json` (CLI 2.1.1) per una specifica principale. */
function scenariDiOpenSpec(specifica: string): string[][] {
  const cartella = mkdtempSync(path.join(tmpdir(), "speccheck-openspec-"));
  try {
    mkdirSync(path.join(cartella, "openspec", "specs", "prestiti"), { recursive: true });
    const intestazione = "# Prestiti\n\n## Purpose\nPrestiti della biblioteca, per la prova dei casi limite.\n\n";
    writeFileSync(path.join(cartella, "openspec", "specs", "prestiti", "spec.md"), intestazione + specifica);
    const cli = fileURLToPath(new URL("../node_modules/@fission-ai/openspec/bin/openspec.js", import.meta.url));
    const json = execFileSync(process.execPath, [cli, "show", "prestiti", "--type", "spec", "--json"], {
      cwd: cartella,
      encoding: "utf8",
      env: { ...process.env, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", OPENSPEC_NO_UPDATE_CHECK: "1" },
    });
    const requisiti = (JSON.parse(json) as { requirements: { scenarios: { name: string }[] }[] }).requirements;
    return requisiti.map((r) => r.scenarios.map((s) => s.name));
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
}

const SENZA_PREFISSO = [
  "## Requirements",
  "",
  "### Requirement: REQ-1 Prestito di un libro",
  "SHALL: Il sistema registra il prestito di un libro disponibile.",
  "",
  "#### Libro disponibile",
  "- **WHEN** il bibliotecario registra il prestito",
  "- **THEN** il libro risulta in prestito",
  "",
  "#### Scenario: Libro già in prestito",
  "- **WHEN** il libro è già in prestito",
  "- **THEN** il sistema rifiuta il prestito",
  "",
].join("\n");

test("RF-26 un titolo di livello 4 senza «Scenario:» con un contenuto è uno scenario, con il titolo intero come nome", () => {
  const letto = leggiSpecifica(SENZA_PREFISSO, CONTESTO);
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti[0]?.scenari, ["Libro disponibile", "Libro già in prestito"]);
});

test("RF-26 gli scenari senza «Scenario:» coincidono con quelli di openspec show --json della CLI di OpenSpec 2.1.1", () => {
  assert.deepEqual(
    leggiSpecifica(SENZA_PREFISSO, CONTESTO).requisiti.map((r) => r.scenari),
    scenariDiOpenSpec(SENZA_PREFISSO),
  );
});

const PREFISSI_E_CHIUSURE = [
  "## Requirements",
  "",
  "### Requirement: REQ-1 Prestito di un libro",
  "SHALL: Il sistema registra il prestito di un libro disponibile.",
  "",
  "#### scenario: Prefisso minuscolo",
  "- **WHEN** il bibliotecario registra il prestito",
  "- **THEN** il libro risulta in prestito",
  "",
  "#### SCENARIO:   Prefisso maiuscolo",
  "- **WHEN** il libro è già in prestito",
  "- **THEN** il sistema rifiuta il prestito",
  "",
  "#### Titolo chiuso ##",
  "- **WHEN** il libro non esiste",
  "- **THEN** il sistema rifiuta il prestito",
  "",
  "#### Scenario: Prefisso e chiusura #",
  "- **WHEN** il bibliotecario annulla",
  "- **THEN** il prestito non è registrato",
  "",
  "#### C#",
  "- **WHEN** il cancelletto segue una lettera",
  "- **THEN** resta nel nome",
  "",
].join("\n");

test("RF-26 il nome di uno scenario non ha il prefisso «Scenario:» con qualunque maiuscola né la chiusura «#»", () => {
  const letto = leggiSpecifica(PREFISSI_E_CHIUSURE, CONTESTO);
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti[0]?.scenari, [
    "Prefisso minuscolo",
    "Prefisso maiuscolo",
    "Titolo chiuso",
    "Prefisso e chiusura",
    "C#",
  ]);
});

test("RF-26 prefissi e chiusure degli scenari danno gli stessi nomi di openspec show --json della CLI di OpenSpec 2.1.1", () => {
  assert.deepEqual(
    leggiSpecifica(PREFISSI_E_CHIUSURE, CONTESTO).requisiti.map((r) => r.scenari),
    scenariDiOpenSpec(PREFISSI_E_CHIUSURE),
  );
});

test("RF-26 un file con fine riga CRLF si legge come lo stesso file con fine riga LF", () => {
  const lf = leggiSpecifica(SENZA_PREFISSO, CONTESTO);
  const crlf = leggiSpecifica(SENZA_PREFISSO.replace(/\n/g, "\r\n"), CONTESTO);
  assert.deepEqual(crlf, lf);
  assert.ok(!crlf.requisiti[0]?.testo.includes("\r"), "il testo non tiene il ritorno a capo");
});

test("RF-26 il tipo dichiarato si legge senza distinguere le maiuscole", () => {
  const testo = [
    "## Requirements",
    "",
    "### Requirement: REQ-1 Tempo di risposta",
    "SHALL: Il sistema risponde entro 2 secondi.",
    "Tipo: Prestazionale",
    "",
    "### Requirement: REQ-2 Vincolo di piattaforma",
    "SHALL: Il sistema funziona su Node.js 26.",
    "tipo: VINCOLO",
    "",
  ].join("\n");
  const letto = leggiSpecifica(testo, CONTESTO);
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti.map((r) => [r.id, r.tipo]), [["REQ-1", "prestazionale"], ["REQ-2", "vincolo"]]);
});

test("RF-26 un titolo «Requirement:» che non è di livello 3 non è un requisito, e un «##» chiude la sezione Requirements", () => {
  const testo = [
    "## Requirements",
    "",
    "## Requirement: REQ-1 Di livello 2",
    "SHALL: Testo.",
    "",
    "#### Requirement: REQ-2 Di livello 4",
    "SHALL: Testo.",
    "",
    "### Requirement: REQ-3 Di livello 3",
    "SHALL: Il sistema registra il prestito.",
    "",
  ].join("\n");
  const letto = leggiSpecifica(testo, CONTESTO);
  // come in OpenSpec 2.1.1 (decisione 01): «## Requirement: REQ-1» chiude «## Requirements», quindi REQ-3 ne è fuori
  assert.deepEqual(letto.errori, [
    { file: "f.md", riga: 9, motivo: "requisito fuori dalla sezione Requirements: OpenSpec 2.1.1 lo ignora" },
  ]);
  assert.deepEqual(letto.requisiti, []);
});

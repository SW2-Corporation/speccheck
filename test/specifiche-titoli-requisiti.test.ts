// Titoli dei requisiti come in OpenSpec 2.1.1 (decisione 01, aggiornata in speccheck#139; RF-26, RF-30): nelle
// specifiche principali ogni titolo `###` della prima sezione `## Requirements`, con o senza `Requirement:`; nelle
// sezioni ADDED, MODIFIED e REMOVED delle delta solo `### Requirement:` (REMOVED dalla decisione 05), e un altro
// titolo `###` è un errore di lettura.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiSpecifica } from "../src/specifiche.ts";

const PRINCIPALE = { file: "f.md", capacita: "prestiti" };
const DELTA = { file: "f.md", capacita: "prestiti", change: "restituzione" };
const CLI = fileURLToPath(new URL("../node_modules/@fission-ai/openspec/bin/openspec.js", import.meta.url));
const AMBIENTE = { ...process.env, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", OPENSPEC_NO_UPDATE_CHECK: "1" };

function requisito(titolo: string): string {
  return [titolo, "SHALL: Il sistema registra il prestito.", "", "#### Scenario: Prestito", "- **WHEN** il bibliotecario registra", "- **THEN** il libro risulta in prestito", ""].join("\n");
}

/** Nomi dei requisiti di `openspec show --json` (CLI 2.1.1) per una specifica principale. */
function nomiDiOpenSpec(specifica: string): string[] {
  const cartella = mkdtempSync(path.join(tmpdir(), "speccheck-openspec-"));
  try {
    mkdirSync(path.join(cartella, "openspec", "specs", "prestiti"), { recursive: true });
    const intestazione = "# Prestiti\n\n## Purpose\nPrestiti della biblioteca, per la prova dei titoli dei requisiti.\n\n";
    writeFileSync(path.join(cartella, "openspec", "specs", "prestiti", "spec.md"), intestazione + specifica);
    const json = execFileSync(process.execPath, [CLI, "show", "prestiti", "--type", "spec", "--json"], { cwd: cartella, encoding: "utf8", env: AMBIENTE });
    return (JSON.parse(json) as { requirements: { name: string }[] }).requirements.map((r) => r.name);
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
}

/** Uscita di `openspec validate <change> --type change --strict` (CLI 2.1.1) per un change con una sola delta. */
function validaChange(delta: string): { codice: number; uscita: string } {
  const cartella = mkdtempSync(path.join(tmpdir(), "speccheck-openspec-"));
  try {
    const change = path.join(cartella, "openspec", "changes", "restituzione");
    mkdirSync(path.join(change, "specs", "prestiti"), { recursive: true });
    writeFileSync(path.join(change, "proposal.md"), "# Restituzione\n\n## Why\nServe la restituzione dei libri.\n\n## What Changes\n- Restituzione di un libro.\n");
    writeFileSync(path.join(change, "specs", "prestiti", "spec.md"), delta);
    try {
      const uscita = execFileSync(process.execPath, [CLI, "validate", "restituzione", "--type", "change", "--strict"], { cwd: cartella, encoding: "utf8", env: AMBIENTE, stdio: "pipe" });
      return { codice: 0, uscita };
    } catch (e) {
      const errore = e as { status: number; stdout: string; stderr: string };
      return { codice: errore.status, uscita: `${errore.stdout}${errore.stderr}` };
    }
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
}

const PRINCIPALE_MISTA = [
  requisito("### Requirement: REQ-0 Prima della sezione"),
  "## Requirements",
  "",
  requisito("### REQ-1 Prestito di un libro"),
  requisito("### Requirement: REQ-2 Restituzione di un libro"),
  requisito("### REQ-3 Rinnovo ##"),
  "# Altro",
  "",
  requisito("### REQ-5 Dopo un titolo di livello 1"),
  "## Requirements",
  "",
  requisito("### REQ-6 Nella seconda sezione"),
].join("\n");

test("RF-26 nelle specifiche principali ogni titolo ### della sezione Requirements è un requisito, con o senza «Requirement:»", () => {
  const letta = leggiSpecifica(PRINCIPALE_MISTA, PRINCIPALE);
  assert.deepEqual(letta.requisiti.map((r) => [r.id, r.nome, r.scenari]), [
    ["REQ-1", "Prestito di un libro", ["Prestito"]],
    ["REQ-2", "Restituzione di un libro", ["Prestito"]],
    ["REQ-3", "Rinnovo", ["Prestito"]],
  ]);
});

test("RF-26 i nomi dei requisiti di una specifica principale coincidono con quelli di openspec show --json della CLI di OpenSpec 2.1.1", () => {
  const letti = leggiSpecifica(PRINCIPALE_MISTA, PRINCIPALE).requisiti.map((r) => `${r.id} ${r.nome}`.trim());
  assert.deepEqual(letti, nomiDiOpenSpec(PRINCIPALE_MISTA));
});

test("RF-30 un «### Requirement:» fuori dalla prima sezione Requirements è un errore di lettura; un altro titolo ### no", () => {
  const letta = leggiSpecifica(PRINCIPALE_MISTA, PRINCIPALE);
  assert.deepEqual(letta.errori, [{ file: "f.md", riga: 1, motivo: "requisito fuori dalla sezione Requirements: OpenSpec 2.1.1 lo ignora" }]);
});

test("RF-30 nelle specifiche principali un titolo ### della sezione Requirements senza identificativo è un errore di lettura", () => {
  const letta = leggiSpecifica(["## Requirements", "", requisito("### Prestito di un libro"), requisito("### REQ-2 Restituzione")].join("\n"), PRINCIPALE);
  assert.deepEqual(letta.requisiti.map((r) => r.id), ["REQ-2"]);
  assert.deepEqual(letta.errori, [{ file: "f.md", riga: 3, motivo: "il nome del requisito non comincia con un identificativo: «Prestito di un libro»" }]);
});

test("RF-26 la sezione Requirements vale con qualunque maiuscola e con la chiusura «#», come in OpenSpec 2.1.1", () => {
  const testo = ["## requirements ##", "", requisito("### REQ-1 Prestito")].join("\n");
  assert.deepEqual(leggiSpecifica(testo, PRINCIPALE).requisiti.map((r) => `${r.id} ${r.nome}`), nomiDiOpenSpec(testo));
  assert.deepEqual(nomiDiOpenSpec(testo), ["REQ-1 Prestito"]);
});

const DELTA_MISTA = [
  "## ADDED Requirements",
  "",
  requisito("### REQ-3 Sollecito"),
  requisito("### Requirement: REQ-4 Avviso"),
  "## MODIFIED Requirements",
  "",
  requisito("### REQ-1 Prestito"),
  "## REMOVED Requirements",
  "",
  "### REQ-2 Restituzione",
  "**Reason**: sostituito",
  "",
].join("\n");

test("RF-30 nelle sezioni ADDED, MODIFIED e REMOVED delle delta un titolo ### senza «Requirement:» è un errore di lettura", () => {
  const letta = leggiSpecifica(DELTA_MISTA, DELTA);
  assert.deepEqual(letta.requisiti.map((r) => [r.id, r.change]), [["REQ-4", "restituzione"]]);
  assert.deepEqual(letta.rimossiORinominati, []);
  assert.deepEqual(letta.errori, [
    { file: "f.md", riga: 3, motivo: "titolo senza «Requirement:» nella sezione ADDED: OpenSpec 2.1.1 lo ignora: «REQ-3 Sollecito»" },
    { file: "f.md", riga: 19, motivo: "titolo senza «Requirement:» nella sezione MODIFIED: OpenSpec 2.1.1 lo ignora: «REQ-1 Prestito»" },
    { file: "f.md", riga: 28, motivo: "titolo senza «Requirement:» nella sezione REMOVED: OpenSpec 2.1.1 lo ignora: «REQ-2 Restituzione»" },
  ]);
});

test("RF-26 OpenSpec 2.1.1 ignora nelle delta un titolo ### senza «Requirement:», come la lettura di SpecCheck", () => {
  const soloSenzaPrefisso = ["## ADDED Requirements", "", requisito("### REQ-3 Sollecito")].join("\n");
  const esito = validaChange(soloSenzaPrefisso);
  assert.notEqual(esito.codice, 0);
  assert.match(esito.uscita, /is not a "### Requirement:" header and is ignored/);
  assert.deepEqual(leggiSpecifica(soloSenzaPrefisso, DELTA).requisiti, []);

  const conPrefisso = ["## ADDED Requirements", "", requisito("### Requirement: REQ-3 Sollecito")].join("\n");
  assert.equal(validaChange(conPrefisso).codice, 0);
  assert.deepEqual(leggiSpecifica(conPrefisso, DELTA).requisiti.map((r) => r.id), ["REQ-3"]);
});

// Righe che finiscono con il solo ritorno carrello (CR, U+000D), come nei file salvati dai vecchi editor del Mac: OpenSpec
// 2.1.1 normalizza «\r\n» e «\r» in «\n» prima di leggere specifiche e change, quindi SpecCheck li legge allo stesso modo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiChange, leggiSpecifica } from "../src/specifiche.ts";

const CONTESTO = { file: "f.md", capacita: "prestiti" };

const SPECIFICA = [
  "## Requirements",
  "",
  "### Requirement: REQ-1 Prestito di un libro",
  "SHALL: Il sistema registra il prestito di un libro disponibile.",
  "Casi d'uso: UC1",
  "",
  "#### Scenario: Libro disponibile",
  "- **WHEN** il bibliotecario registra il prestito",
  "- **THEN** il libro risulta in prestito",
  "",
  "### Requirement: REQ-2 Restituzione di un libro",
  "SHALL: Il sistema registra la restituzione di un libro in prestito.",
  "",
  "#### Scenario: Libro in prestito",
  "- **WHEN** il bibliotecario registra la restituzione",
  "- **THEN** il libro torna disponibile",
  "",
].join("\n");

const soloCr = (testo: string) => testo.replace(/\n/g, "\r");

/** Nomi dei requisiti e dei loro scenari secondo `openspec show --json` (CLI 2.1.1) per una specifica principale. */
function requisitiDiOpenSpec(specifica: string): { nome: string; scenari: string[] }[] {
  const cartella = mkdtempSync(path.join(tmpdir(), "speccheck-openspec-"));
  try {
    mkdirSync(path.join(cartella, "openspec", "specs", "prestiti"), { recursive: true });
    const intestazione = "# Prestiti\n\n## Purpose\nPrestiti della biblioteca, per la prova delle righe con il solo CR.\n\n";
    writeFileSync(path.join(cartella, "openspec", "specs", "prestiti", "spec.md"), soloCr(intestazione) + specifica);
    const cli = fileURLToPath(new URL("../node_modules/@fission-ai/openspec/bin/openspec.js", import.meta.url));
    const json = execFileSync(process.execPath, [cli, "show", "prestiti", "--type", "spec", "--json"], {
      cwd: cartella,
      encoding: "utf8",
      env: { ...process.env, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", OPENSPEC_NO_UPDATE_CHECK: "1" },
    });
    const requisiti = (JSON.parse(json) as { requirements: { text: string; scenarios: { name: string }[] }[] }).requirements;
    return requisiti.map((r) => ({ nome: r.text, scenari: r.scenarios.map((s) => s.name) }));
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
}

test("RF-26 una specifica con le righe che finiscono con il solo CR si legge come con le righe LF", () => {
  const lf = leggiSpecifica(SPECIFICA, CONTESTO);
  const cr = leggiSpecifica(soloCr(SPECIFICA), CONTESTO);
  assert.equal(lf.requisiti.length, 2);
  assert.deepEqual(cr, lf);
  assert.ok(!cr.requisiti.some((r) => r.testo.includes("\r")), "il testo non tiene il ritorno carrello");
});

test("RF-26 con il solo CR SpecCheck trova gli stessi requisiti e scenari di openspec show --json della CLI di OpenSpec 2.1.1", () => {
  const openspec = requisitiDiOpenSpec(soloCr(SPECIFICA));
  const letti = leggiSpecifica(soloCr(SPECIFICA), CONTESTO).requisiti;
  assert.equal(openspec.length, letti.length);
  assert.deepEqual(letti.map((r) => r.scenari), openspec.map((r) => r.scenari));
});

test("RF-129 i casi d'uso di proposal.md con le righe che finiscono con il solo CR si leggono come con le righe LF", () => {
  const testo = "# Restituzione\n\n## Why\nMotivo.\n\n## Casi d'uso\n\n### UC2 Restituzione di un libro\n\n### UC3 Rinnovo\n\n## What Changes\n- restituzione\n";
  const design = { file: "openspec/changes/restituzione/design.md", testo: "# Design\n\nDecisioni.\n" };
  const file = "openspec/changes/restituzione/proposal.md";
  const lf = leggiChange("restituzione", { file, testo }, design);
  const cr = leggiChange("restituzione", { file, testo: soloCr(testo) }, design);
  assert.deepEqual(lf.change.casiUso, ["UC2", "UC3"]);
  assert.deepEqual(cr.change.casiUso, lf.change.casiUso);
  assert.deepEqual(cr.errori, lf.errori);
  assert.deepEqual(cr.avvisi, lf.avvisi);
});

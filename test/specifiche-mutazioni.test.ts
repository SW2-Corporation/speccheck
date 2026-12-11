// Casi della Lettura delle specifiche che nessun test provava (decisione 01, RF-26, RF-129): trovati cambiando a mano
// `src/specifiche.ts` e vedendo i test restare verdi. Dove la decisione 01 chiede di fare come OpenSpec 2.1.1, il test
// confronta la lettura con `openspec show --json`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiChange, leggiSpecifica } from "../src/specifiche.ts";

const PRINCIPALE = { file: "f.md", capacita: "prestiti" };
const DELTA = { file: "f.md", capacita: "prestiti", change: "prova" };

/** Requisito con testo e uno scenario, oppure con gli scenari indicati. */
function requisito(titolo: string, scenari = "#### Scenario: Prestito\n- **WHEN** il bibliotecario registra\n- **THEN** il libro risulta in prestito\n"): string {
  return `${titolo}\nIl sistema SHALL registrare il prestito.\n\n${scenari}\n`;
}

/** Nomi dei requisiti e numero dei loro scenari secondo `openspec show --json` (CLI 2.1.1), per una specifica principale. */
function requisitiDiOpenSpec(corpo: string): string[] {
  const cartella = mkdtempSync(path.join(tmpdir(), "speccheck-openspec-"));
  try {
    mkdirSync(path.join(cartella, "openspec", "specs", "prestiti"), { recursive: true });
    const intestazione = "# Prestiti\n\n## Purpose\nPrestiti della biblioteca, per la prova dei casi limite.\n\n";
    writeFileSync(path.join(cartella, "openspec", "specs", "prestiti", "spec.md"), intestazione + corpo);
    const cli = fileURLToPath(new URL("../node_modules/@fission-ai/openspec/bin/openspec.js", import.meta.url));
    const json = execFileSync(process.execPath, [cli, "show", "prestiti", "--type", "spec", "--json"], {
      cwd: cartella,
      encoding: "utf8",
      env: { ...process.env, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", OPENSPEC_NO_UPDATE_CHECK: "1" },
    });
    const letti = (JSON.parse(json) as { requirements: { name?: string; scenarios: unknown[] }[] }).requirements;
    return letti.filter((r) => r.name?.startsWith("REQ-")).map((r) => `${r.name} (${r.scenarios.length})`);
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
}

/** Gli stessi dati letti da SpecCheck: nome completo e numero degli scenari. */
function requisitiDiSpecCheck(corpo: string): string[] {
  const { requisiti } = leggiSpecifica(corpo, PRINCIPALE);
  return requisiti.map((r) => `${r.id}${r.nome === "" ? "" : ` ${r.nome}`} (${r.scenari.length})`);
}

const RECINTI = [
  "## Requirements",
  "",
  "``",
  "### Requirement: REQ-1 Dopo una riga con due apici",
  "Il sistema SHALL registrare il prestito.",
  "",
  "#### Scenario: Prestito",
  "- **WHEN** il bibliotecario registra",
  "- **THEN** il libro risulta in prestito",
  "",
  "```",
  "### Requirement: REQ-8 Dentro il blocco",
  "````",
  "",
  "### Requirement: REQ-2 Dopo un blocco chiuso da un recinto più lungo",
  "Il sistema SHALL registrare la restituzione.",
  "",
  "#### Scenario: Vuoto",
  "#### Scenario: Restituzione",
  "- **WHEN** il bibliotecario registra la restituzione",
  "- **THEN** il libro risulta disponibile",
  "",
  "###Requirement: REQ-9 Senza spazio dopo i cancelletti",
  "Il sistema SHALL mostrare i prestiti scaduti.",
  "",
].join("\n");

test("RF-26 recinti e titoli come OpenSpec 2.1.1: due apici non aprono un blocco, un recinto più lungo lo chiude, «###Requirement:» senza spazio non è un titolo", () => {
  const { requisiti, errori } = leggiSpecifica(RECINTI, PRINCIPALE);
  assert.deepEqual(requisiti.map((r) => r.id), ["REQ-1", "REQ-2"]);
  assert.deepEqual(requisiti[1]!.scenari, ["Restituzione"], "uno scenario senza contenuto prima di un altro non conta");
  assert.deepEqual(errori, []);
  assert.deepEqual(requisitiDiSpecCheck(RECINTI), requisitiDiOpenSpec(RECINTI));
});

test("RF-26 una specifica con gli a capo di Windows si legge come con quelli di Unix, come in OpenSpec 2.1.1", () => {
  const unix = ["## Requirements", "", requisito("### Requirement: REQ-1 Prestito"), requisito("### Requirement: REQ-2 Restituzione")].join("\n");
  const windows = unix.replace(/\n/g, "\r\n");
  const letta = leggiSpecifica(windows, PRINCIPALE);
  assert.deepEqual(letta, leggiSpecifica(unix, PRINCIPALE));
  assert.deepEqual(letta.requisiti.map((r) => [r.nome, r.testo, r.scenari]), [
    ["Prestito", "Il sistema SHALL registrare il prestito.", ["Prestito"]],
    ["Restituzione", "Il sistema SHALL registrare il prestito.", ["Prestito"]],
  ]);
  assert.deepEqual(requisitiDiSpecCheck(windows), requisitiDiOpenSpec(windows));
});

test("RF-26 una sezione delta vale solo con il titolo esatto, e un titolo di livello 1 non la chiude, come in OpenSpec 2.1.1", () => {
  const nonEsatta = leggiSpecifica(`## ADDED Requirements in più\n\n${requisito("### Requirement: REQ-1 Prestito")}`, DELTA);
  assert.deepEqual(nonEsatta.requisiti, []);
  assert.deepEqual(nonEsatta.errori, [{ file: "f.md", riga: 3, motivo: "requisito fuori dalle sezioni ADDED, MODIFIED, REMOVED o RENAMED" }]);

  const livelloUno = leggiSpecifica(`## ADDED Requirements\n\n# Altro\n\n${requisito("### Requirement: REQ-1 Prestito")}`, DELTA);
  assert.deepEqual(livelloUno.errori, []);
  assert.deepEqual(livelloUno.requisiti.map((r) => [r.id, r.change]), [["REQ-1", "prova"]]);
});

test("RF-26 il nome di un requisito comincia con lettere maiuscole, trattino e cifre: «REQ1» non è un identificativo", () => {
  const { requisiti, errori } = leggiSpecifica(`## Requirements\n\n${requisito("### Requirement: REQ1 Prestito")}`, PRINCIPALE);
  assert.deepEqual(requisiti, []);
  assert.deepEqual(errori, [{ file: "f.md", riga: 3, motivo: "il nome del requisito non comincia con un identificativo: «REQ1 Prestito»" }]);
});

test("RF-26 un caso d'uso dichiarato può avere più livelli; uno non valido esclude il requisito e resta tra gli errori", () => {
  const corpo = [
    "## Requirements",
    "",
    "### Requirement: REQ-1 Prestito",
    "Casi d'uso: UC1.2.3",
    "Il sistema SHALL registrare il prestito.",
    "",
    "### Requirement: REQ-2 Restituzione",
    "Casi d'uso: UC2, restituzione",
    "Il sistema SHALL registrare la restituzione.",
    "",
  ].join("\n");
  const { requisiti, errori } = leggiSpecifica(corpo, PRINCIPALE);
  assert.deepEqual(requisiti.map((r) => [r.id, r.casiUso]), [["REQ-1", ["UC1.2.3"]]]);
  assert.deepEqual(errori, [{ file: "f.md", riga: 8, motivo: "identificativo di caso d'uso non valido: «restituzione»" }]);
});

test("RF-129 la sezione dei casi d'uso di proposal.md è solo quella di livello 2: «### Casi d'uso» non la sostituisce", () => {
  const proposal = { file: "openspec/changes/prova/proposal.md", testo: "## Why\nServe la prova.\n\n### Casi d'uso\n\n### UC1 Prestito di un libro\n" };
  const letto = leggiChange("prova", proposal, undefined);
  assert.deepEqual(letto.change.casiUso, []);
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.avvisi, [{ change: "prova", motivo: "change senza casi d'uso" }]);
});

test("RF-129 la sezione «Casi d'uso» vale anche come prima sezione di proposal.md: casi d'uso letti, nessun avviso", () => {
  const proposal = {
    file: "openspec/changes/prova/proposal.md",
    testo: "## Casi d'uso\n\n### UC1 Prestito di un libro\n\n## Why\nServe la prova.\n",
  };
  const letto = leggiChange("prova", proposal, undefined);
  assert.deepEqual(letto.change.casiUso, ["UC1"]);
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.avvisi, []);
  // RF-145: l'elemento collegato è il testo di proposal.md senza la sezione dei casi d'uso
  assert.equal(letto.change.proposalSenzaCasiUso?.testo, "## Why\nServe la prova.\n");
});

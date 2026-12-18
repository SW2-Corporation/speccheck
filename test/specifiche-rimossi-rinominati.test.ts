// Requisiti rimossi e rinominati delle specifiche delta (decisione 05, «Requisiti in vigore»; RF-130, RF-30): ogni
// requisito di una delta ha un'operazione; un rimosso ha solo identificativo, change, file e riga; un rinominato,
// con le righe FROM: e TO: di OpenSpec 2.1.1, ha anche il nome di TO:. OpenSpec 2.1.1 vuole nel MODIFIED dello stesso
// change il nome nuovo, quello di TO:.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiSpecifica } from "../src/specifiche.ts";

const DELTA = { file: "openspec/changes/restituzione/specs/prestiti/spec.md", capacita: "prestiti", change: "restituzione" };
const CLI = fileURLToPath(new URL("../node_modules/@fission-ai/openspec/bin/openspec.js", import.meta.url));
const AMBIENTE = { ...process.env, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", OPENSPEC_NO_UPDATE_CHECK: "1" };

function requisito(titolo: string): string {
  return [titolo, "SHALL: Il sistema registra il prestito.", "", "#### Scenario: Prestito", "- **WHEN** il bibliotecario registra", "- **THEN** il libro risulta in prestito", ""].join("\n");
}

const PRINCIPALE = [
  "# Prestiti", "", "## Purpose", "Prestiti della biblioteca, per la prova dei requisiti rimossi e rinominati.", "",
  "## Requirements", "", requisito("### Requirement: REQ-1 Prestito"), requisito("### Requirement: REQ-2 Tempo di risposta"),
].join("\n");

const DELTA_COMPLETA = [
  "## ADDED Requirements", "", requisito("### Requirement: REQ-3 Restituzione"),
  "## MODIFIED Requirements", "", requisito("### Requirement: REQ-1 Prestito di un libro"),
  "## REMOVED Requirements", "", "### Requirement: REQ-2 Tempo di risposta", "**Reason**: non serve più", "**Migration**: nessuna", "",
  "## RENAMED Requirements", "", "- FROM: `### Requirement: REQ-1 Prestito`", "- TO: `### Requirement: REQ-1 Prestito di un libro`", "",
].join("\n");

/** Delta di `openspec show <change> --type change --json` (CLI 2.1.1): operazione e nome di ogni requisito. */
function deltaDiOpenSpec(delta: string): string[] {
  const cartella = mkdtempSync(path.join(tmpdir(), "speccheck-openspec-"));
  try {
    const change = path.join(cartella, "openspec", "changes", "restituzione");
    mkdirSync(path.join(change, "specs", "prestiti"), { recursive: true });
    mkdirSync(path.join(cartella, "openspec", "specs", "prestiti"), { recursive: true });
    writeFileSync(path.join(cartella, "openspec", "specs", "prestiti", "spec.md"), PRINCIPALE);
    writeFileSync(path.join(change, "proposal.md"), "# Restituzione\n\n## Why\nServe la restituzione dei libri.\n\n## What Changes\n- Restituzione di un libro.\n");
    writeFileSync(path.join(change, "specs", "prestiti", "spec.md"), delta);
    execFileSync(process.execPath, [CLI, "validate", "restituzione", "--type", "change", "--strict"], { cwd: cartella, encoding: "utf8", env: AMBIENTE, stdio: "pipe" });
    const json = execFileSync(process.execPath, [CLI, "show", "restituzione", "--type", "change", "--json"], { cwd: cartella, encoding: "utf8", env: AMBIENTE });
    const delte = (JSON.parse(json) as { deltas: { operation: string; requirements?: { name: string }[]; rename?: { from: string; to: string } }[] }).deltas;
    return delte.flatMap((d) => d.rename ? [`RENAMED ${d.rename.from} -> ${d.rename.to}`] : (d.requirements ?? []).map((r) => `${d.operation} ${r.name}`));
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
}

test("RF-130 ogni requisito di una delta ha la sua operazione: aggiunto, modificato, rimosso o rinominato", () => {
  const letta = leggiSpecifica(DELTA_COMPLETA, DELTA);
  assert.deepEqual(letta.errori, []);
  assert.deepEqual(letta.requisiti.map((r) => [r.id, r.operazione]), [["REQ-3", "aggiunto"], ["REQ-1", "modificato"]]);
  assert.deepEqual(letta.rimossiORinominati, [
    { id: "REQ-2", operazione: "rimosso", capacita: "prestiti", change: "restituzione", file: DELTA.file, riga: 21 },
    { id: "REQ-1", operazione: "rinominato", nome: "Prestito di un libro", capacita: "prestiti", change: "restituzione", file: DELTA.file, riga: 27 },
  ]);
});

test("RF-130 la lettura di REMOVED e RENAMED coincide con quella di OpenSpec 2.1.1 sulla stessa delta", () => {
  const letta = leggiSpecifica(DELTA_COMPLETA, DELTA);
  const nostra = [
    ...letta.requisiti.map((r) => `${r.operazione === "aggiunto" ? "ADDED" : "MODIFIED"} ${r.id} ${r.nome}`),
    ...letta.rimossiORinominati.map((r) => r.operazione === "rimosso" ? `REMOVED ${r.id}` : `RENAMED ${r.id} -> ${r.id} ${r.nome}`),
  ];
  const diOpenSpec = deltaDiOpenSpec(DELTA_COMPLETA)
    .map((voce) => voce.replace(/^REMOVED (\S+).*$/, "REMOVED $1").replace(/^RENAMED (\S+).* -> /, "RENAMED $1 -> "));
  assert.deepEqual([...nostra].sort(), [...diOpenSpec].sort());
});

test("RF-130 le specifiche principali non hanno requisiti rimossi o rinominati, nemmeno con una sezione RENAMED", () => {
  const testo = [PRINCIPALE, "## RENAMED Requirements", "", "- FROM: `### Requirement: REQ-1 Prestito`", "- TO: `### Requirement: REQ-1 Prestito di un libro`", ""].join("\n");
  const letta = leggiSpecifica(testo, { file: "openspec/specs/prestiti/spec.md", capacita: "prestiti" });
  assert.deepEqual(letta.rimossiORinominati, []);
  assert.deepEqual(letta.requisiti.map((r) => [r.id, r.operazione]), [["REQ-1", undefined], ["REQ-2", undefined]]);
});

test("RF-130 un requisito rimosso ha solo identificativo, change, file e riga, e non è tra i requisiti letti", () => {
  const testo = ["## REMOVED Requirements", "", "### Requirement: REQ-2 Tempo di risposta ##", "**Reason**: non serve più", "Casi d'uso: UC1", "Tipo: vincolo", ""].join("\n");
  const letta = leggiSpecifica(testo, DELTA);
  assert.deepEqual(letta.requisiti, []);
  assert.deepEqual(letta.rimossiORinominati, [{ id: "REQ-2", operazione: "rimosso", capacita: "prestiti", change: "restituzione", file: DELTA.file, riga: 3 }]);
  assert.deepEqual(letta.errori, []);
});

test("RF-130 le righe FROM: e TO: valgono con o senza elenco e apici inversi, come in OpenSpec 2.1.1", () => {
  const testo = [
    "## RENAMED Requirements", "",
    "FROM: ### Requirement: REQ-1 Prestito", "TO: ### Requirement: REQ-1 Prestito di un libro",
    "* FROM: `### Requirement: REQ-2 Tempo`", "* TO: `### Requirement: REQ-2 Tempo di risposta`",
    "+ FROM: `### Requirement: REQ-4 Avviso`", "", "+ TO: `### Requirement: REQ-4 Avviso di scadenza ##`", "",
  ].join("\n");
  const letta = leggiSpecifica(testo, DELTA);
  assert.deepEqual(letta.errori, []);
  assert.deepEqual(letta.rimossiORinominati.map((r) => [r.id, r.nome, r.riga]), [
    ["REQ-1", "Prestito di un libro", 3], ["REQ-2", "Tempo di risposta", 5], ["REQ-4", "Avviso di scadenza", 7],
  ]);
});

test("RF-30 nella sezione RENAMED una riga FROM: senza la sua TO: è un errore di lettura con file e riga", () => {
  const testo = [
    "## RENAMED Requirements", "",
    "- FROM: `### Requirement: REQ-1 Prestito`",
    "- FROM: `### Requirement: REQ-2 Tempo`", "- TO: `### Requirement: REQ-2 Tempo di risposta`",
    "- FROM: `### Requirement: REQ-4 Avviso`", "",
    "## ADDED Requirements", "", requisito("### Requirement: REQ-3 Restituzione"),
  ].join("\n");
  const letta = leggiSpecifica(testo, DELTA);
  assert.deepEqual(letta.rimossiORinominati.map((r) => r.id), ["REQ-2"]);
  assert.deepEqual(letta.requisiti.map((r) => r.id), ["REQ-3"]);
  assert.deepEqual(letta.errori, [
    { file: DELTA.file, riga: 3, motivo: "riga FROM: senza la sua riga TO: nella sezione RENAMED" },
    { file: DELTA.file, riga: 6, motivo: "riga FROM: senza la sua riga TO: nella sezione RENAMED" },
  ]);
});

test("RF-30 nella sezione RENAMED una riga TO: senza FROM: e un cambio di identificativo sono errori di lettura", () => {
  const testo = [
    "## RENAMED Requirements", "",
    "- TO: `### Requirement: REQ-1 Prestito di un libro`",
    "- FROM: `### Requirement: REQ-2 Tempo`", "- TO: `### Requirement: REQ-5 Tempo di risposta`", "",
  ].join("\n");
  const letta = leggiSpecifica(testo, DELTA);
  assert.deepEqual(letta.rimossiORinominati, []);
  assert.deepEqual(letta.errori, [
    { file: DELTA.file, riga: 3, motivo: "riga TO: senza una riga FROM: prima, nella sezione RENAMED" },
    { file: DELTA.file, riga: 5, motivo: "il requisito rinominato cambia identificativo: da REQ-2 a REQ-5" },
  ]);
});

test("RF-30 un nome senza identificativo in FROM: o TO: è un solo errore di lettura e la coppia non vale", () => {
  const testo = [
    "## RENAMED Requirements", "",
    "- FROM: `### Requirement: Prestito`", "- TO: `### Requirement: REQ-1 Prestito di un libro`",
    "- FROM: `### Requirement: REQ-2 Tempo`", "- TO: `### Requirement: Tempo di risposta`", "",
  ].join("\n");
  const letta = leggiSpecifica(testo, DELTA);
  assert.deepEqual(letta.rimossiORinominati, []);
  assert.deepEqual(letta.errori, [
    { file: DELTA.file, riga: 3, motivo: "il nome del requisito non comincia con un identificativo: «Prestito»" },
    { file: DELTA.file, riga: 6, motivo: "il nome del requisito non comincia con un identificativo: «Tempo di risposta»" },
  ]);
});

test("RF-130 righe FROM: e TO: nei blocchi di codice o fuori dalla sezione RENAMED non sono rinomine; un titolo # non chiude la sezione", () => {
  const testo = [
    "## MODIFIED Requirements", "", "- FROM: `### Requirement: REQ-9 Fuori sezione`", "- TO: `### Requirement: REQ-9 Altro`", "",
    "## RENAMED Requirements", "", "```", "- FROM: `### Requirement: REQ-8 Nel codice`", "- TO: `### Requirement: REQ-8 Esempio`", "```",
    "# Note", "", "- FROM: `### Requirement: REQ-1 Prestito`", "- TO: `### Requirement: REQ-1 Prestito di un libro`", "",
  ].join("\n");
  const letta = leggiSpecifica(testo, DELTA);
  assert.deepEqual(letta.errori, []);
  assert.deepEqual(letta.rimossiORinominati.map((r) => [r.id, r.nome, r.riga]), [["REQ-1", "Prestito di un libro", 14]]);
});

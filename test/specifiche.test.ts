import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiChange, leggiSpecifica } from "../src/specifiche.ts";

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
Tipo: prestazionale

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

test("RV-12 senza la riga del tipo il requisito è funzionale, senza la riga dei casi d'uso non ne dichiara", () => {
  const letto = leggiSpecifica(PRINCIPALE, { file: "spec.md", capacita: "prestiti" });
  assert.equal(letto.requisiti[1]?.tipo, "prestazionale");
  assert.deepEqual(letto.requisiti[1]?.casiUso, []);
  const senza = leggiSpecifica("## Requirements\n\n### Requirement: REQ-9 Nome\nTesto.\n", { file: "spec.md", capacita: "c" });
  assert.equal(senza.requisiti[0]?.tipo, "funzionale");
  assert.deepEqual(senza.requisiti[0]?.scenari, []);
});

test("RV-15 le dichiarazioni si leggono in italiano: un tipo in inglese è un errore di lettura ed esclude il requisito", () => {
  const letto = leggiSpecifica("## Requirements\n\n### Requirement: REQ-8 Nome\nTesto.\nTipo: performance\n", { file: "f.md", capacita: "a" });
  assert.deepEqual(letto.errori, [{ file: "f.md", riga: 5, motivo: "tipo di requisito sconosciuto: «performance»" }]);
  assert.deepEqual(letto.requisiti, []);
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
  const testo = "## Requirements\n\n### Requirement: REQ-5 Nome\nTipo: sicurezza\nCasi d'uso: UC1, caso uno\n\n### Requirement: REQ-6 Valido\nTesto.\n";
  const letto = leggiSpecifica(testo, { file: "f.md", capacita: "a" });
  assert.deepEqual(letto.errori.map((e) => [e.riga, e.motivo]), [
    [4, "tipo di requisito sconosciuto: «sicurezza»"],
    [5, "identificativo di caso d'uso non valido: «caso uno»"],
  ]);
  assert.deepEqual(letto.requisiti.map((r) => r.id), ["REQ-6"], "una dichiarazione non valida esclude il requisito");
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

const CON_METADATI = [
  "## Requirements",
  "",
  "### Requirement: REQ-1 Prestito di un libro",
  "",
  "SHALL: Il sistema registra il prestito di un libro disponibile.",
  "",
  "Casi d'uso: UC1, UC1.2",
  "Tipo: funzionale",
  "**Priorità**: obbligatorio",
  "",
  "```",
  "blocco di codice",
  "```",
  "Seconda riga del testo.",
  "",
  "#### Scenario: Prestito di un libro",
  "",
  "- **WHEN** il bibliotecario registra il prestito",
  "- **THEN** il libro risulta in prestito",
  "",
  "#### Scenario: Senza contenuto",
  "",
  "### Requirement: REQ-2 Restituzione",
  "SHALL: Il sistema registra la restituzione.",
  "",
  "#### Scenario: Restituzione",
  "- **WHEN** il bibliotecario registra la restituzione",
  "- **THEN** il libro torna disponibile",
  "",
].join("\n");

test("RF-26 il testo non ha righe vuote, blocchi di codice, righe **…**: e dichiarazioni; contano gli scenari con un contenuto", () => {
  const letto = leggiSpecifica(CON_METADATI, { file: "f.md", capacita: "prestiti" });
  assert.deepEqual(letto.errori, []);
  assert.equal(letto.requisiti[0]?.testo, "SHALL: Il sistema registra il prestito di un libro disponibile.\nSeconda riga del testo.");
  assert.deepEqual(letto.requisiti[0]?.scenari, ["Prestito di un libro"]);
  assert.deepEqual(letto.requisiti[0]?.casiUso, ["UC1", "UC1.2"]);
});

/** Testo e scenari di `openspec show --json` (CLI 2.1.1), senza le righe delle dichiarazioni, come chiede la decisione 01. */
function mostratiDaOpenSpec(specifica: string): { testo: string; scenari: string[] }[] {
  const cartella = mkdtempSync(path.join(tmpdir(), "speccheck-openspec-"));
  try {
    mkdirSync(path.join(cartella, "openspec", "specs", "prestiti"), { recursive: true });
    const intestazione = "# Prestiti\n\n## Purpose\nPrestiti della biblioteca, per la prova del confronto.\n\n";
    writeFileSync(path.join(cartella, "openspec", "specs", "prestiti", "spec.md"), intestazione + specifica);
    const cli = fileURLToPath(new URL("../node_modules/@fission-ai/openspec/bin/openspec.js", import.meta.url));
    const json = execFileSync(process.execPath, [cli, "show", "prestiti", "--type", "spec", "--json"], {
      cwd: cartella,
      encoding: "utf8",
      env: { ...process.env, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", OPENSPEC_NO_UPDATE_CHECK: "1" },
    });
    const mostrati = (JSON.parse(json) as { requirements: { text: string; scenarios: { name: string }[] }[] }).requirements;
    // decisione 01: prima del confronto si tolgono dal testo di OpenSpec le righe delle dichiarazioni
    return mostrati.map((r) => ({
      testo: r.text.split("\n").filter((riga) => !/^(casi d['’]uso|tipo)\s*:/i.test(riga)).join("\n"),
      scenari: r.scenarios.map((s) => s.name),
    }));
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
}

function lettiDaSpecCheck(specifica: string): { testo: string; scenari: readonly string[] }[] {
  return leggiSpecifica(specifica, { file: "f.md", capacita: "prestiti" }).requisiti.map((r) => ({ testo: r.testo, scenari: r.scenari }));
}

test("RF-26 testo e scenari coincidono con quelli di openspec show --json della CLI di OpenSpec 2.1.1", () => {
  assert.deepEqual(lettiDaSpecCheck(CON_METADATI), mostratiDaOpenSpec(CON_METADATI));
});

// Recinti di codice e scenari come li legge OpenSpec 2.1.1: codice in linea con tre apici inversi, un blocco `~~~` che
// contiene una riga di apici inversi, uno scenario il cui contenuto comincia con un titolo di livello 5.
const BLOCCHI_DI_CODICE = [
  "## Requirements",
  "",
  "### Requirement: REQ-1 Comando in linea",
  "SHALL: Il sistema esegue",
  "```npm test```",
  "prima di registrare il prestito.",
  "",
  "#### Scenario: Esecuzione",
  "- **WHEN** il bibliotecario registra un prestito",
  "- **THEN** il sistema esegue i test",
  "",
  "### Requirement: REQ-2 Blocchi annidati",
  "SHALL: Il sistema mostra l'esempio.",
  "",
  "~~~markdown",
  "```",
  "### Requirement: REQ-9 Dentro il blocco",
  "#### Scenario: Finto",
  "~~~",
  "",
  "#### Scenario: Vero",
  "- **WHEN** il bibliotecario apre l'esempio",
  "- **THEN** lo vede",
  "",
  "### Requirement: REQ-3 Scenario con sottotitolo",
  "SHALL: Il sistema registra la restituzione.",
  "",
  "#### Scenario: Con dettaglio",
  "##### Dettaglio",
  "- **WHEN** il libro torna",
  "- **THEN** risulta restituito",
  "",
].join("\n");

test("RF-26 una riga di codice in linea non apre un blocco: i requisiti che seguono si leggono tutti", () => {
  const letto = leggiSpecifica(BLOCCHI_DI_CODICE, { file: "f.md", capacita: "prestiti" });
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti.map((r) => r.id), ["REQ-1", "REQ-2", "REQ-3"]);
  assert.equal(letto.requisiti[0]?.testo, "SHALL: Il sistema esegue\n```npm test```\nprima di registrare il prestito.");
  assert.deepEqual(letto.requisiti.map((r) => r.scenari), [["Esecuzione"], ["Vero"], ["Con dettaglio"]]);
});

test("RF-26 recinti e scenari coincidono con quelli di openspec show --json della CLI di OpenSpec 2.1.1", () => {
  assert.deepEqual(lettiDaSpecCheck(BLOCCHI_DI_CODICE), mostratiDaOpenSpec(BLOCCHI_DI_CODICE));
});

const PROPOSAL = [
  "# Restituzione dei libri",
  "",
  "## Why",
  "Serve registrare la restituzione.",
  "",
  "## Casi d'uso",
  "",
  "### UC2 Restituzione di un libro",
  "Il bibliotecario registra la restituzione.",
  "",
  "### UC2.1 Restituzione in ritardo",
  "",
  "### Note sul ritardo",
  "",
  "### UC2 Restituzione di un libro, ripetuto",
  "",
  "```",
  "### UC9 dentro un blocco di codice",
  "```",
  "",
  "## What Changes",
  "- registrazione della restituzione",
  "",
].join("\n");

test("RF-129 legge proposal.md e design.md interi e i casi d'uso della sezione dei casi d'uso, in ordine e senza ripetizioni", () => {
  const proposal = { file: "openspec/changes/restituzione/proposal.md", testo: PROPOSAL };
  const design = { file: "openspec/changes/restituzione/design.md", testo: "# Design\n\nDecisioni.\n" };
  const letto = leggiChange("restituzione", proposal, design);
  assert.deepEqual(letto.change, {
    change: "restituzione",
    proposal,
    design,
    casiUso: ["UC2", "UC2.1"],
    righeCasiUso: [8, 11],
    proposalSenzaCasiUso: letto.change.proposalSenzaCasiUso,
  });
  assert.deepEqual(letto.avvisi, []);
});

test("RF-145 la lettura di un change dà proposal.md senza la sezione dei casi d'uso, blocchi di codice compresi", () => {
  const letto = leggiChange("restituzione", { file: "p.md", testo: PROPOSAL }, { file: "d.md", testo: "" });
  assert.deepEqual(letto.change.proposalSenzaCasiUso, {
    file: "p.md",
    testo: ["# Restituzione dei libri", "", "## Why", "Serve registrare la restituzione.", "", "## What Changes", "- registrazione della restituzione", ""].join("\n"),
  });
});

test("RF-145 la sezione dei casi d'uso in fondo a proposal.md si toglie fino alla fine; senza la sezione il testo resta intero", () => {
  const inFondo = leggiChange("c", { file: "p.md", testo: "# Titolo\r\n\r\n## Why\r\nMotivo.\r\n\r\n## Casi d'uso\r\n\r\n### UC1 Prestito\r\n" }, { file: "d.md", testo: "" });
  assert.equal(inFondo.change.proposalSenzaCasiUso?.testo, "# Titolo\n\n## Why\nMotivo.\n");
  const senza = leggiChange("c", { file: "p.md", testo: "# Titolo\n\n## Why\nMotivo.\n" }, { file: "d.md", testo: "" });
  assert.equal(senza.change.proposalSenzaCasiUso?.testo, "# Titolo\n\n## Why\nMotivo.\n");
});

test("RF-129 una riga di codice in linea in proposal.md non nasconde la sezione dei casi d'uso", () => {
  const testo = ["# Prestiti", "", "## Why", "Il comando resta in linea:", "```npm test```", "", "## Casi d'uso", "", "### UC1 Prestito", ""].join("\n");
  const letto = leggiChange("prestiti", { file: "p.md", testo }, { file: "d.md", testo: "" });
  assert.deepEqual(letto.change.casiUso, ["UC1"]);
  assert.deepEqual(letto.avvisi, []);
});

test("RV-33 un titolo della sezione dei casi d'uso senza identificativo è un errore di lettura con file e riga", () => {
  const letto = leggiChange("restituzione", { file: "p.md", testo: PROPOSAL }, { file: "d.md", testo: "" });
  assert.deepEqual(letto.errori, [
    { file: "p.md", riga: 13, motivo: "il titolo non comincia con l'identificativo di un caso d'uso: «Note sul ritardo»" },
  ]);
});

test("RF-146 senza design.md il change si legge con il solo proposal.md e i suoi casi d'uso", () => {
  const letto = leggiChange("restituzione", { file: "p.md", testo: PROPOSAL }, undefined);
  assert.ok(!("design" in letto.change), "design.md che il change non ha");
  assert.equal(letto.change.proposal?.file, "p.md");
  assert.ok(letto.change.casiUso.length > 0);
  assert.deepEqual(letto.avvisi, []);
});

test("RF-146 senza proposal.md il change non ha casi d'uso, né l'avviso RF-132 né errori", () => {
  const design = { file: "d.md", testo: "# Progettazione" };
  const letto = leggiChange("restituzione", undefined, design);
  assert.deepEqual(letto, { change: { change: "restituzione", design, casiUso: [] }, errori: [], avvisi: [] });
});

test("RF-132 un proposal.md senza la sezione dei casi d'uso dà l'avviso «change senza casi d'uso» con il nome del change", () => {
  const letto = leggiChange("senza-casi", { file: "p.md", testo: "# Titolo\r\n\r\n## Why\r\nMotivo.\r\n" }, { file: "d.md", testo: "" });
  assert.deepEqual(letto.avvisi, [{ change: "senza-casi", motivo: "change senza casi d'uso" }]);
  assert.deepEqual(letto.change.casiUso, []);
  assert.deepEqual(letto.errori, []);
});

test("RF-129 un titolo di livello 4 nella sezione dei casi d'uso non è un caso d'uso né un errore di lettura", () => {
  const testo = ["# Prestiti", "", "## Casi d'uso", "", "### UC1 Prestito", "", "#### Note sul prestito", "", "### UC2 Restituzione", ""].join("\n");
  const letto = leggiChange("prestiti", { file: "p.md", testo }, { file: "d.md", testo: "" });
  assert.deepEqual(letto.change.casiUso, ["UC1", "UC2"]);
  assert.deepEqual(letto.errori, []);
});

test("RF-26 nella sezione RENAMED un titolo ### e una riga FROM: senza «### Requirement:» non sono requisiti", () => {
  const testo = ["## RENAMED Requirements", "", "### Requirement: REQ-2 Tempo di risposta del catalogo", "- FROM: REQ-2 Tempo di risposta", ""].join("\n");
  const letto = leggiSpecifica(testo, { file: "d.md", capacita: "prestiti", change: "c1" });
  assert.deepEqual(letto, { requisiti: [], rimossiORinominati: [], errori: [] });
});

test("RF-26 le sezioni delta si riconoscono senza distinguere maiuscole e minuscole", () => {
  const testo = [
    "## added requirements", "", "### Requirement: REQ-3 Restituzione", "Il sistema SHALL registrare la restituzione.", "",
    "## Modified Requirements", "", "### Requirement: REQ-1 Prestito di un libro", "Il sistema SHALL registrare il prestito.", "",
    "## removed requirements", "", "### Requirement: REQ-2 Tempo di risposta", "**Reason**: non serve più", "",
  ].join("\n");
  const letto = leggiSpecifica(testo, { file: "d.md", capacita: "prestiti", change: "c1" });
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti.map((r) => [r.id, r.riga]), [["REQ-3", 3], ["REQ-1", 8]]);
});

test("RV-15 le dichiarazioni si leggono anche con l'apostrofo tipografico e senza distinguere maiuscole e minuscole", () => {
  const testo = ["## Requirements", "", "### Requirement: REQ-1 Prestito", "Il sistema SHALL registrare il prestito.", "casi d’uso: UC1", "TIPO: Qualità", ""].join("\n");
  const letto = leggiSpecifica(testo, { file: "f.md", capacita: "prestiti" });
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti.map((r) => [r.casiUso, r.tipo, r.testo]), [[["UC1"], "qualità", "Il sistema SHALL registrare il prestito."]]);
});

test("RF-26 nella riga dei casi d'uso le voci vuote si ignorano e una riga senza valori non dichiara casi d'uso", () => {
  const testo = [
    "## Requirements", "",
    "### Requirement: REQ-1 Prestito", "Testo.", "Casi d'uso: UC1, , UC2,", "",
    "### Requirement: REQ-2 Ricerca", "Testo.", "Casi d'uso:", "",
  ].join("\n");
  const letto = leggiSpecifica(testo, { file: "f.md", capacita: "prestiti" });
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti.map((r) => [r.id, r.casiUso]), [["REQ-1", ["UC1", "UC2"]], ["REQ-2", []]]);
});

test("RV-12 un requisito con il solo identificativo si legge con il nome vuoto", () => {
  const letto = leggiSpecifica("## Requirements\n\n### Requirement: REQ-8\nTesto.\n", { file: "f.md", capacita: "a" });
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.requisiti.map((r) => [r.id, r.nome, r.testo]), [["REQ-8", "", "Testo."]]);
});

test("RF-129 la sezione dei casi d'uso si riconosce con l'apostrofo tipografico e in minuscolo, e un titolo con il solo identificativo è un caso d'uso", () => {
  for (const sezione of ["## Casi d’uso", "## casi d'uso"]) {
    const testo = ["# Prestiti", "", sezione, "", "### UC1", "", "### UC2 Restituzione", ""].join("\n");
    const letto = leggiChange("prestiti", { file: "p.md", testo }, { file: "d.md", testo: "" });
    assert.deepEqual([letto.change.casiUso, letto.errori, letto.avvisi], [["UC1", "UC2"], [], []], sezione);
  }
});

test("RF-145 un titolo di livello 1 chiude la sezione dei casi d'uso: quello che segue resta nel proposal.md letto", () => {
  const testo = ["# Prestiti", "", "## Casi d'uso", "", "### UC1 Prestito", "", "# Appendice", "Note finali.", ""].join("\n");
  const letto = leggiChange("prestiti", { file: "p.md", testo }, { file: "d.md", testo: "" });
  assert.deepEqual(letto.change.casiUso, ["UC1"]);
  assert.equal(letto.change.proposalSenzaCasiUso?.testo, ["# Prestiti", "", "# Appendice", "Note finali.", ""].join("\n"));
});

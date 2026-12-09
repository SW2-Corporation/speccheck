import { test } from "node:test";
import assert from "node:assert/strict";
import { elementiCollegati } from "../src/elementi-change.ts";
import { leggiChange, leggiSpecifica } from "../src/specifiche.ts";

const PROPOSAL = `# Restituzione

## Why
Il bibliotecario registra la restituzione.

## Casi d'uso

### UC2 Restituzione di un libro
Il bibliotecario registra la restituzione.

### UC2.1 Restituzione in ritardo

## What Changes
- registrazione della restituzione
`;

const DESIGN = { file: "openspec/changes/restituzione/design.md", testo: "# Design\n\nDecisioni.\n" };

const requisiti = (testo: string, file: string, change?: string) =>
  leggiSpecifica(testo, { file, capacita: "prestiti", ...(change === undefined ? {} : { change }) }).requisiti;

const requisito = (id: string, casi: string) => `### Requirement: ${id} Requisito ${id}
Il sistema SHALL fare ${id}.
Casi d'uso: ${casi}

#### Scenario: Caso
- **WHEN** succede
- **THEN** il sistema risponde
`;

const DELTA = `## ADDED Requirements\n\n${requisito("REQ-3", "UC2")}\n${requisito("REQ-4", "UC2, UC2.1")}\n${requisito("REQ-5", "UC7")}`;

const LETTI = [
  ...requisiti(`## Requirements\n\n${requisito("REQ-1", "UC2")}`, "openspec/specs/prestiti/spec.md"),
  ...requisiti(DELTA, "openspec/changes/restituzione/specs/prestiti/spec.md", "restituzione"),
  ...requisiti(`## ADDED Requirements\n\n${requisito("REQ-9", "UC2")}`, "openspec/changes/altro/specs/prestiti/spec.md", "altro"),
];

const letto = leggiChange("restituzione", { file: "openspec/changes/restituzione/proposal.md", testo: PROPOSAL }, DESIGN);

test("RF-155 i casi d'uso da cercare sono quelli della sezione dei casi d'uso di proposal.md, nell'ordine", () => {
  assert.deepEqual(
    elementiCollegati(letto.change, LETTI).map((e) => e.casoUso),
    ["UC2", "UC2.1"],
  );
});

test("RF-145 gli elementi collegati sono proposal.md senza la sezione dei casi d'uso, design.md e i requisiti del change che dichiarano il caso d'uso", () => {
  const [uc2, uc21] = elementiCollegati(letto.change, LETTI);
  for (const elementi of [uc2!, uc21!]) {
    assert.equal(elementi.proposal, letto.change.proposalSenzaCasiUso);
    assert.equal(elementi.design, DESIGN);
  }
  assert.deepEqual(uc2!.requisiti.map((r) => r.id), ["REQ-3", "REQ-4"]);
  assert.deepEqual(uc21!.requisiti.map((r) => r.id), ["REQ-4"]);
});

test("RF-145 i requisiti delle specifiche principali e di altri change non sono elementi collegati", () => {
  const ids = elementiCollegati(letto.change, LETTI).flatMap((e) => e.requisiti.map((r) => r.id));
  assert.ok(!ids.includes("REQ-1"), "requisito delle specifiche principali");
  assert.ok(!ids.includes("REQ-9"), "requisito di un altro change");
  assert.ok(!ids.includes("REQ-5"), "requisito del change che dichiara un caso d'uso che non si cerca");
});

test("RF-155 un change senza la sezione dei casi d'uso non ha casi d'uso da cercare", () => {
  const senza = leggiChange("restituzione", { file: "p.md", testo: "# Restituzione\n\n## Why\nMotivo.\n" }, DESIGN);
  assert.deepEqual(elementiCollegati(senza.change, LETTI), []);
});

test("RF-41 ogni caso d'uso da cercare ha almeno un elemento collegato, quindi si giudica, anche senza requisiti del change", () => {
  const conUc3 = leggiChange(
    "restituzione",
    { file: "openspec/changes/restituzione/proposal.md", testo: PROPOSAL.replace("## What Changes", "### UC3 Proroga del prestito\n\n## What Changes") },
    DESIGN,
  );
  const elementi = elementiCollegati(conUc3.change, LETTI);
  assert.deepEqual(elementi.map((e) => e.casoUso), ["UC2", "UC2.1", "UC3"]);
  const uc3 = elementi.find((e) => e.casoUso === "UC3")!;
  assert.deepEqual(uc3.requisiti, []);
  for (const e of elementi) {
    const collegati = [e.proposal, e.design, ...e.requisiti].filter((x) => x !== undefined);
    assert.ok(collegati.length > 0, `${e.casoUso} senza elementi collegati`);
  }
});

test("RF-40 un requisito che dichiara due casi d'uso cercati è elemento collegato di tutti e due", () => {
  const [uc2, uc21] = elementiCollegati(letto.change, LETTI);
  assert.ok(uc2!.requisiti.some((r) => r.id === "REQ-4"), "REQ-4 collegato a UC2");
  assert.ok(uc21!.requisiti.some((r) => r.id === "REQ-4"), "REQ-4 collegato a UC2.1");
});

test("RF-40 un caso d'uso cercato che nessun requisito del change dichiara non ha requisiti collegati", () => {
  const solo = leggiChange(
    "restituzione",
    { file: "openspec/changes/restituzione/proposal.md", testo: PROPOSAL.replace("### UC2.1 Restituzione in ritardo", "### UC8 Prenotazione") },
    DESIGN,
  );
  const uc8 = elementiCollegati(solo.change, LETTI).find((e) => e.casoUso === "UC8");
  assert.deepEqual(uc8?.requisiti, []);
});

test("RF-146 senza design.md gli elementi collegati sono proposal.md e i requisiti del change", () => {
  const senzaDesign = leggiChange("restituzione", { file: "openspec/changes/restituzione/proposal.md", testo: PROPOSAL }, undefined);
  const elementi = elementiCollegati(senzaDesign.change, LETTI);
  assert.deepEqual(elementi.map((e) => e.casoUso), ["UC2", "UC2.1"]);
  for (const e of elementi) {
    assert.equal(e.proposal, senzaDesign.change.proposalSenzaCasiUso);
    assert.ok(!("design" in e), `${e.casoUso} con un design.md che il change non ha`);
  }
  assert.deepEqual(elementi[0]!.requisiti.map((r) => r.id), ["REQ-3", "REQ-4"]);
});

test("RF-146 un change senza proposal.md non ha casi d'uso da cercare", () => {
  const senzaProposal = leggiChange("restituzione", undefined, DESIGN);
  assert.deepEqual(elementiCollegati(senzaProposal.change, LETTI), []);
});

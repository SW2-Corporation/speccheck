import { test } from "node:test";
import assert from "node:assert/strict";
import { elementiCollegati } from "../src/elementi-change.ts";
import { leggiChange, leggiSpecifica } from "../src/specifiche.ts";

// Casi limite degli elementi collegati a un caso d'uso da cercare: identificativi simili, ripetizioni, sezione vuota.

const DESIGN = { file: "openspec/changes/restituzione/design.md", testo: "# Design\n\nDecisioni.\n" };

const proposal = (casi: string) => ({
  file: "openspec/changes/restituzione/proposal.md",
  testo: `# Restituzione\n\n## Why\nMotivo.\n\n## Casi d'uso\n\n${casi}\n## What Changes\n- restituzione\n`,
});

const requisito = (id: string, casi: string) => `### Requirement: ${id} Requisito ${id}
Il sistema SHALL fare ${id}.
Casi d'uso: ${casi}

#### Scenario: Caso
- **WHEN** succede
- **THEN** il sistema risponde
`;

const delta = (...blocchi: string[]) =>
  leggiSpecifica(`## ADDED Requirements\n\n${blocchi.join("\n")}`, {
    file: "openspec/changes/restituzione/specs/prestiti/spec.md",
    capacita: "prestiti",
    change: "restituzione",
  }).requisiti;

test("RF-145 un requisito è collegato a un caso d'uso solo con l'identificativo uguale, non con uno che comincia allo stesso modo", () => {
  const letto = leggiChange("restituzione", proposal("### UC2 Restituzione di un libro\n"), DESIGN);
  const requisiti = delta(requisito("REQ-1", "UC2.1"), requisito("REQ-2", "UC20"), requisito("REQ-3", "UC2"));
  const [uc2] = elementiCollegati(letto.change, requisiti);
  assert.deepEqual(uc2!.requisiti.map((r) => r.id), ["REQ-3"]);
});

test("RF-155 un caso d'uso ripetuto nella sezione dei casi d'uso si cerca una volta sola", () => {
  const letto = leggiChange(
    "restituzione",
    proposal("### UC2 Restituzione di un libro\n\n### UC3 Prestito\n\n### UC2 Restituzione, di nuovo\n"),
    DESIGN,
  );
  assert.deepEqual(
    elementiCollegati(letto.change, []).map((e) => e.casoUso),
    ["UC2", "UC3"],
  );
});

test("RF-40 un requisito che dichiara due volte lo stesso caso d'uso è collegato una volta sola", () => {
  const letto = leggiChange("restituzione", proposal("### UC2 Restituzione di un libro\n"), DESIGN);
  const [uc2] = elementiCollegati(letto.change, delta(requisito("REQ-1", "UC2, UC2")));
  assert.deepEqual(uc2!.requisiti.map((r) => r.id), ["REQ-1"]);
});

test("RF-155 una sezione dei casi d'uso senza sottosezioni non ha casi d'uso da cercare", () => {
  const letto = leggiChange("restituzione", proposal("Nessun caso d'uso.\n"), DESIGN);
  assert.deepEqual(elementiCollegati(letto.change, delta(requisito("REQ-1", "UC2"))), []);
});

test("RF-155: un change senza proposal.md letta non ha casi d'uso da cercare, anche con casi d'uso registrati", () => {
  const letto = leggiChange("restituzione", proposal("### UC2 Restituzione di un libro\n"), DESIGN);
  const { proposalSenzaCasiUso, ...senzaProposal } = letto.change;
  assert.ok(proposalSenzaCasiUso);
  assert.deepEqual(senzaProposal.casiUso, ["UC2"]);
  assert.deepEqual(elementiCollegati(senzaProposal, delta(requisito("REQ-1", "UC2"))), []);
});

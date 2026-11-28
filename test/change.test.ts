import { test } from "node:test";
import assert from "node:assert/strict";
import { controllaNomeChange, creaChange } from "../src/change.ts";

test("creaChange tiene proposal.md e design.md, con gli a capo normalizzati", () => {
  const change = creaChange("gestione-biglietteria", { proposal: "# Proposal\r\n\r\ntesto\r\n", design: "# Design\n" });
  assert.deepEqual(change, { nome: "gestione-biglietteria", proposal: "# Proposal\n\ntesto", design: "# Design" });
});

test("creaChange rifiuta un change senza proposal.md o design.md", () => {
  assert.throws(() => creaChange("prova", { proposal: "# Proposal" }), /non ha design\.md/);
  assert.throws(() => creaChange("prova", { proposal: " ", design: "" }), /non ha proposal\.md e design\.md/);
});

test("controllaNomeChange rifiuta nomi che non sono di un change", () => {
  assert.equal(controllaNomeChange("gestione-biglietteria"), "gestione-biglietteria");
  for (const nome of ["../altro", "Gestione", "con spazi", "", "a/b"]) {
    assert.throws(() => controllaNomeChange(nome), /non è un nome di change/, nome);
  }
});

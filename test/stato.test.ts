import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { descriviStato, VERSIONE } from "../src/stato.ts";

test("RV-17 descriviStato riporta versione e cartella", () => {
  assert.equal(
    descriviStato({ versione: "1.2.3", cartella: "/progetti/prova" }),
    "SpecCheck 1.2.3 attivo in /progetti/prova",
  );
});

test("RF-5 la versione riportata dal plugin coincide con quella di package.json", () => {
  // Lo script di installazione mostra la versione di package.json (RF-5): le due non devono divergere.
  const pacchetto = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(VERSIONE, pacchetto.version);
});

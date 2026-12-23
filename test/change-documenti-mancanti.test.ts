import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Configurazione } from "../src/configurazione.ts";
import { cercaIngressi, type IngressoMancante } from "../src/ricerca-ingressi.ts";

const CONFIGURAZIONE: Configurazione = {
  casiDUso: { percorsi: ["casi-d-uso"], escludi: [] },
  openspec: { percorsi: ["openspec"], escludi: [] },
  codice: { percorsi: ["src"], escludi: [] },
};

/** Casi d'uso, specifiche e codice presenti: gli unici ingressi mancanti possibili sono quelli dei change. */
const BASE = ["casi-d-uso/UC1-prestito.md", "openspec/specs/prestiti/spec.md", "src/prestiti.ts"];

/** Ingressi mancanti di un progetto temporaneo con i file dati (contenuto irrilevante). */
async function mancantiDi(file: readonly string[]): Promise<readonly IngressoMancante[]> {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-rf165-"));
  try {
    for (const f of [...BASE, ...file]) {
      mkdirSync(path.join(radice, path.dirname(f)), { recursive: true });
      writeFileSync(path.join(radice, f), "x");
    }
    return (await cercaIngressi(radice, CONFIGURAZIONE)).mancanti;
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
}

test("RF-165 un change non archiviato senza design.md ha design.md come ingresso mancante", async () => {
  const mancanti = await mancantiDi(["openspec/changes/rinnovo/proposal.md", "openspec/changes/rinnovo/specs/prestiti/spec.md"]);
  assert.deepEqual(mancanti, [{ tipo: "openspec", file: "openspec/changes/rinnovo/design.md" }]);
});

test("RF-165 un change non archiviato senza proposal.md ha proposal.md come ingresso mancante", async () => {
  const mancanti = await mancantiDi(["openspec/changes/rinnovo/design.md", "openspec/changes/rinnovo/specs/prestiti/spec.md"]);
  assert.deepEqual(mancanti, [{ tipo: "openspec", file: "openspec/changes/rinnovo/proposal.md" }]);
});

test("RF-165 un change con le sole specifiche delta ha proposal.md e design.md come ingressi mancanti", async () => {
  const mancanti = await mancantiDi(["openspec/changes/rinnovo/specs/prestiti/spec.md"]);
  assert.deepEqual(mancanti, [
    { tipo: "openspec", file: "openspec/changes/rinnovo/proposal.md" },
    { tipo: "openspec", file: "openspec/changes/rinnovo/design.md" },
  ]);
});

test("RF-165 un change completo non ha ingressi mancanti", async () => {
  const mancanti = await mancantiDi(["openspec/changes/rinnovo/proposal.md", "openspec/changes/rinnovo/design.md"]);
  assert.deepEqual(mancanti, []);
});

test("RF-165 un change archiviato senza proposal.md né design.md non dà ingressi mancanti", async () => {
  const mancanti = await mancantiDi(["openspec/changes/archive/2026-12-01-vecchio/specs/prestiti/spec.md"]);
  assert.deepEqual(mancanti, []);
});

test("RF-165 con più change ogni change ha i suoi ingressi mancanti, in ordine di cartella", async () => {
  const mancanti = await mancantiDi([
    "openspec/changes/rinnovo/proposal.md",
    "openspec/changes/prenotazione/design.md",
    "openspec/changes/archive/2026-12-01-vecchio/proposal.md",
  ]);
  assert.deepEqual(mancanti, [
    { tipo: "openspec", file: "openspec/changes/prenotazione/proposal.md" },
    { tipo: "openspec", file: "openspec/changes/rinnovo/design.md" },
  ]);
});

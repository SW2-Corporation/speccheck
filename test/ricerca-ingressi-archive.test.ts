import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Configurazione } from "../src/configurazione.ts";
import { cercaIngressi } from "../src/ricerca-ingressi.ts";

// Decisione 04: si leggono i change di OpenSpec tranne `archive/`. I change archiviati stanno in sottocartelle
// datate, che non hanno la forma dei file di un change; qui si provano i file sciolti direttamente in `archive/`.

const CONFIGURAZIONE: Configurazione = {
  casiDUso: { percorsi: ["casi-d-uso"], escludi: [] },
  openspec: { percorsi: ["openspec"], escludi: [] },
  codice: { percorsi: ["src"], escludi: [] },
};

const SCIOLTI = [
  "openspec/changes/archive/proposal.md",
  "openspec/changes/archive/design.md",
  "openspec/changes/archive/specs/prestiti/spec.md",
];

/** Crea un progetto temporaneo con i file dati (contenuto irrilevante) e lo cancella dopo la prova. */
async function conProgetto(file: readonly string[], prova: (radice: string) => Promise<void>): Promise<void> {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-archive-"));
  try {
    for (const f of file) {
      mkdirSync(path.join(radice, path.dirname(f)), { recursive: true });
      writeFileSync(path.join(radice, f), "x");
    }
    await prova(radice);
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
}

test("RF-17 RF-29 i file sciolti in changes/archive non diventano un change né ingressi mancanti", async () => {
  const file = [
    "casi-d-uso/UC1-prestito.md",
    "openspec/specs/prestiti/spec.md",
    "openspec/changes/aggiungi-restituzione/proposal.md",
    "openspec/changes/aggiungi-restituzione/design.md",
    ...SCIOLTI,
    "src/prestiti.ts",
  ];
  await conProgetto(file, async (radice) => {
    const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(trovati.change.map((c) => c.nome), ["aggiungi-restituzione"]);
    assert.deepEqual(trovati.specifiche, ["openspec/specs/prestiti/spec.md"]);
    assert.deepEqual(trovati.mancanti, []);
  });
});

test("RF-29 con i soli file sciolti in changes/archive OpenSpec è un ingresso mancante, senza file mancanti di un change", async () => {
  await conProgetto(["casi-d-uso/UC1-prestito.md", ...SCIOLTI, "src/prestiti.ts"], async (radice) => {
    const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(trovati.change, []);
    assert.deepEqual(trovati.mancanti, [{ tipo: "openspec" }]);
  });
});

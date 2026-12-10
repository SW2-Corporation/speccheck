import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Configurazione } from "../src/configurazione.ts";
import { cercaIngressi } from "../src/ricerca-ingressi.ts";

// La cartella di OpenSpec è la radice del progetto verificato: «openspec.percorsi» vale «.» (RF-17).
const CONFIGURAZIONE: Configurazione = {
  casiDUso: { percorsi: ["casi-d-uso"], escludi: [] },
  openspec: { percorsi: ["."], escludi: [] },
  codice: { percorsi: ["src"], escludi: [] },
};

/** Crea un progetto temporaneo con i file dati (contenuto irrilevante) e lo cancella dopo la prova. */
async function conProgetto(file: readonly string[], prova: (radice: string) => Promise<void>): Promise<void> {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-radice-"));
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

test("RF-17 con OpenSpec nella radice l'archivio dei change non si legge", async () => {
  await conProgetto(
    [
      "casi-d-uso/UC1-prestito.md",
      "changes/aggiungi-restituzione/proposal.md",
      "changes/aggiungi-restituzione/design.md",
      "changes/archive/2026-12-01-vecchio/proposal.md",
      "changes/archive/2026-12-01-vecchio/specs/prestiti/spec.md",
      "src/prestiti.ts",
    ],
    async (radice) => {
      const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
      assert.deepEqual(trovati.specifiche, []);
      assert.deepEqual(
        trovati.change.map((c) => c.nome),
        ["aggiungi-restituzione"],
      );
      assert.deepEqual(trovati.mancanti, []);
    },
  );
});

test("RF-17 con OpenSpec nella radice gli altri file del progetto non diventano specifiche né change", async () => {
  await conProgetto(
    [
      "casi-d-uso/UC1-prestito.md",
      "casi-d-uso/specs/prestiti/spec.md",
      "docs/changes/c/proposal.md",
      "specs/prestiti/note.md",
      "src/prestiti.ts",
    ],
    async (radice) => {
      const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
      assert.deepEqual(trovati.specifiche, []);
      assert.deepEqual(trovati.change, []);
      assert.deepEqual(trovati.mancanti, [{ tipo: "openspec" }]);
    },
  );
});

test("RF-29 con OpenSpec nella radice il file mancante di un change ha il percorso dalla radice", async () => {
  await conProgetto(
    ["casi-d-uso/UC1-prestito.md", "changes/solo-proposta/proposal.md", "src/prestiti.ts"],
    async (radice) => {
      const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
      assert.deepEqual(trovati.change, [
        { nome: "solo-proposta", proposal: "changes/solo-proposta/proposal.md", specifiche: [] },
      ]);
      assert.deepEqual(trovati.mancanti, [{ tipo: "openspec", file: "changes/solo-proposta/design.md" }]);
    },
  );
});

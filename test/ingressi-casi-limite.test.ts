// Casi limite della Lettura degli ingressi (decisione 04): ordine dei requisiti delle specifiche delta e change
// archiviati. File a parte da test/ingressi.test.ts, che altre pull request aperte modificano.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { leggiIngressi } from "../src/ingressi.ts";

const CONFIGURAZIONE = JSON.stringify({
  casiDUso: { percorsi: ["casi-d-uso"] },
  openspec: { percorsi: ["openspec"] },
  codice: { percorsi: ["src"] },
});

/** Specifica con un solo requisito `id`, nella sezione `sezione` (principale o delta). */
const specifica = (sezione: string, id: string, nome: string): string =>
  [
    `## ${sezione}`,
    "",
    `### Requirement: ${id} ${nome}`,
    `Il sistema SHALL gestire ${nome.toLowerCase()}.`,
    "Casi d'uso: UC1",
    "",
    "#### Scenario: Caso normale",
    "- **WHEN** lo studente lo chiede",
    "- **THEN** il sistema risponde",
    "",
  ].join("\n");

/** Change completo: proposta con la sezione dei casi d'uso, progettazione e una specifica delta. */
const change = (cartella: string, id: string, nome: string): Record<string, string> => ({
  [`${cartella}/proposal.md`]: `# ${nome}\n\n## Casi d'uso\n\n### UC1 Prestito\n`,
  [`${cartella}/design.md`]: "# Progettazione\n",
  [`${cartella}/specs/prestiti/spec.md`]: specifica("ADDED Requirements", id, nome),
});

const PROGETTO: Record<string, string> = {
  "speccheck.json": CONFIGURAZIONE,
  "casi-d-uso/UC1-prestito.md": "# UC1 Prestito\n",
  "openspec/specs/prestiti/spec.md": specifica("Requirements", "REQ-1", "Prestito"),
  // creati in ordine inverso rispetto al nome: conta il nome, non l'ordine sul disco
  ...change("openspec/changes/b-restituzione", "REQ-3", "Restituzione"),
  ...change("openspec/changes/a-rinnovo", "REQ-2", "Rinnovo"),
  ...change("openspec/changes/archive/2026-01-01-vecchio", "REQ-9", "Vecchio"),
  "src/prestiti.ts": "export {};\n",
};

/** Legge gli ingressi di un progetto temporaneo con i file dati e lo cancella dopo la prova. */
async function ingressiDi(file: Record<string, string>) {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-ingressi-limite-"));
  try {
    for (const [relativo, contenuto] of Object.entries(file)) {
      mkdirSync(path.join(radice, path.dirname(relativo)), { recursive: true });
      writeFileSync(path.join(radice, relativo), contenuto);
    }
    // lettore dei casi d'uso finto: questi test non riguardano i casi d'uso
    const esito = await leggiIngressi(radice, () => ({ casiNeiDiagrammi: [], sezioniDiTesto: [], errori: [] }));
    return esito.stato === "letti" ? esito.ingressi : assert.fail(`lettura non riuscita: ${esito.stato}`);
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
}

test("RF-26 prima i requisiti delle specifiche principali, poi le delta di un change dopo l'altro in ordine di nome", async () => {
  const ingressi = await ingressiDi(PROGETTO);
  assert.deepEqual(
    ingressi.requisiti.map((r) => [r.id, r.change, r.capacita, r.file]),
    [
      ["REQ-1", undefined, "prestiti", "openspec/specs/prestiti/spec.md"],
      ["REQ-2", "a-rinnovo", "prestiti", "openspec/changes/a-rinnovo/specs/prestiti/spec.md"],
      ["REQ-3", "b-restituzione", "prestiti", "openspec/changes/b-restituzione/specs/prestiti/spec.md"],
    ],
  );
  assert.deepEqual(ingressi.change.map((c) => c.change), ["a-rinnovo", "b-restituzione"]);
  assert.deepEqual(ingressi.errori, []);
});

test("RF-129 un change archiviato non dà né change né requisiti, anche se ha le specifiche delta", async () => {
  const ingressi = await ingressiDi(PROGETTO);
  assert.ok(!ingressi.requisiti.some((r) => r.id === "REQ-9"));
  assert.ok(!ingressi.change.some((c) => c.change.includes("vecchio")));
  assert.ok(!ingressi.mancanti.some((m) => JSON.stringify(m).includes("archive")), "l'archivio non è un ingresso mancante");
});

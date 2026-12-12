import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { leggiIngressi, type LettoreCasiDUso } from "../src/ingressi.ts";

/** Specifica principale con un solo requisito, del caso d'uso UC1. */
function specifica(id: string, nome: string): string {
  return [
    "## Requirements",
    "",
    `### Requirement: ${id} ${nome}`,
    `Il sistema SHALL gestire ${nome.toLowerCase()}.`,
    "Casi d'uso: UC1",
    "",
    "#### Scenario: Caso base",
    "- **WHEN** lo studente lo chiede",
    "- **THEN** il sistema risponde",
    "",
  ].join("\n");
}

const PROGETTO: Record<string, string> = {
  "speccheck.json": JSON.stringify({
    casiDUso: { percorsi: ["casi-d-uso"] },
    openspec: { percorsi: ["openspec"] },
    codice: { percorsi: ["src"] },
  }),
  "casi-d-uso/UC1-prestito.md": "# UC1 Prestito\n",
  "openspec/specs/prestiti/spec.md": specifica("REQ-1", "Prestito"),
  "openspec/specs/restituzioni/spec.md": specifica("REQ-2", "Restituzione"),
};

test("@req RF-30 una specifica trovata dalla ricerca e sparita prima della lettura è un errore di lettura", async () => {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-file-sparito-"));
  try {
    for (const [relativo, testo] of Object.entries(PROGETTO)) {
      mkdirSync(path.join(radice, path.dirname(relativo)), { recursive: true });
      writeFileSync(path.join(radice, relativo), testo);
    }
    // i casi d'uso si leggono dopo la ricerca e prima delle specifiche: il lettore finto toglie una specifica già trovata
    const toglieUnaSpecifica: LettoreCasiDUso = () => {
      rmSync(path.join(radice, "openspec/specs/prestiti/spec.md"));
      return { casiNeiDiagrammi: [], sezioniDiTesto: [], errori: [] };
    };

    const esito = await leggiIngressi(radice, toglieUnaSpecifica);

    assert.equal(esito.stato, "letti");
    if (esito.stato !== "letti") return;
    assert.deepEqual(esito.ingressi.errori, [
      { file: "openspec/specs/prestiti/spec.md", riga: 1, motivo: "il file non si legge: il file non esiste più (ENOENT)" },
    ]);
    assert.deepEqual(
      esito.ingressi.requisiti.map((r) => r.id),
      ["REQ-2"],
      "le altre specifiche si leggono ancora",
    );
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
});

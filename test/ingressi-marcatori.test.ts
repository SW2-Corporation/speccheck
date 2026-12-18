import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { leggiIngressi } from "../src/ingressi.ts";

const SPECIFICA = [
  "## Requirements",
  "",
  "### Requirement: REQ-1 Prestito di un libro",
  "Il sistema SHALL registrare il prestito di un libro disponibile.",
  "Casi d'uso: UC1",
  "",
  "#### Scenario: Libro disponibile",
  "- **WHEN** lo studente chiede un libro disponibile",
  "- **THEN** il prestito è registrato",
  "",
].join("\n");

const PROGETTO: Record<string, string> = {
  "speccheck.json": JSON.stringify({
    casiDUso: { percorsi: ["casi-d-uso"] },
    openspec: { percorsi: ["openspec"] },
    codice: { percorsi: ["src", "test"] },
  }),
  "casi-d-uso/UC1-prestito.md": "# UC1 Prestito\n",
  "openspec/specs/prestiti/spec.md": SPECIFICA,
  "src/prestiti.ts": ["// @req REQ-1", "export function presta(): void {", "  return;", "}", ""].join("\n"),
  "test/prestiti.test.ts": ['test("@req REQ-9 presta un libro", () => {', "  presta();", "});", ""].join("\n"),
  "src/rotto.ts": ['// @req REQ-1', 'export const titolo = "senza fine;', ""].join("\n"),
  "src/finale.ts": ["export const a = 1;", "// @req REQ-1", ""].join("\n"),
};

async function conProgetto(prova: (radice: string) => Promise<void>): Promise<void> {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-marcatori-"));
  try {
    for (const [relativo, testo] of Object.entries(PROGETTO)) {
      mkdirSync(path.join(radice, path.dirname(relativo)), { recursive: true });
      writeFileSync(path.join(radice, relativo), testo);
    }
    await prova(radice);
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
}

const vuoto = () => ({ casiNeiDiagrammi: [], sezioniDiTesto: [], errori: [] });

test("RF-27 RF-28 UC4.1 la lettura degli ingressi passa i file .ts al lettore del codice e restituisce i marcatori", async () => {
  await conProgetto(async (radice) => {
    const esito = await leggiIngressi(radice, vuoto);
    assert.equal(esito.stato, "letti");
    if (esito.stato !== "letti") return;
    assert.deepEqual(esito.ingressi.marcatori, [
      { requisito: "REQ-1", file: "src/prestiti.ts", riga: 1, tipo: "commento", primaRiga: 1, ultimaRiga: 4 },
      { requisito: "REQ-9", file: "test/prestiti.test.ts", riga: 1, tipo: "test", primaRiga: 1, ultimaRiga: 3 },
    ]);
  });
});

test("RF-30 UC4.1 un file .ts con una stringa non chiusa si esclude e un marcatore senza codice dopo è un errore", async () => {
  await conProgetto(async (radice) => {
    const esito = await leggiIngressi(radice, vuoto);
    if (esito.stato !== "letti") return assert.fail("lettura non riuscita");
    const errori = esito.ingressi.errori.filter((e) => e.file.endsWith(".ts")).map((e) => `${e.file}:${e.riga}`);
    assert.deepEqual(errori, ["src/finale.ts:2", "src/rotto.ts:2"]);
    assert.ok(!esito.ingressi.marcatori.some((m) => m.file === "src/rotto.ts" || m.file === "src/finale.ts"));
  });
});

test("RF-35 la lettura degli ingressi segnala il marcatore di un requisito inesistente con file e riga", async () => {
  await conProgetto(async (radice) => {
    const esito = await leggiIngressi(radice, vuoto);
    if (esito.stato !== "letti") return assert.fail("lettura non riuscita");
    assert.deepEqual(
      esito.ingressi.discrepanze.filter((d) => d.tipo === "requisito di un marcatore inesistente"),
      [{ tipo: "requisito di un marcatore inesistente", identificativi: ["REQ-9"], posizioni: [{ file: "test/prestiti.test.ts", riga: 1 }] }],
    );
  });
});

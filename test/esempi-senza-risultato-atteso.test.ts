import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join, relative, sep } from "node:path";

// Il risultato atteso di un progetto di prova sta solo in discrepanze.md: se l'agente lo trova in un altro file
// (casi d'uso, change, codice target), la prova non misura niente (README, «Prove del PoC sul codice TypeScript»).
const esempi = fileURLToPath(new URL("../esempi", import.meta.url));

// Le cartelle nascoste (.opencode/ dell'installazione, .speccheck/ delle verifiche registrate) non fanno parte del
// progetto di prova: git le ignora e non si controllano (README, «Esecuzione»). I file nascosti sì.
function fileConDiscrepanze(radice: string): string[] {
  return readdirSync(radice, { recursive: true, withFileTypes: true })
    .filter((voce) => voce.isFile() && voce.name !== "discrepanze.md")
    .map((voce) => join(voce.parentPath, voce.name))
    .filter((f) => !relative(radice, f).split(sep).slice(0, -1).some((cartella) => cartella.startsWith(".")))
    .filter((f) => /discrepanz/i.test(readFileSync(f, "utf8")))
    .map((f) => relative(radice, f).split(sep).join("/"));
}

test("RV-28 nessun file dei progetti di prova, tranne discrepanze.md, nomina le discrepanze note", () => {
  assert.ok(readdirSync(esempi, { recursive: true }).length > 0);
  assert.deepEqual(fileConDiscrepanze(esempi), []);
});

test("RV-28 il controllo salta le cartelle nascoste dell'installazione e delle verifiche, non i file nascosti", () => {
  const radice = mkdtempSync(join(tmpdir(), "speccheck-esempi-nascosti-"));
  try {
    const progetto = join(radice, "progetto");
    for (const cartella of [".opencode/skills", ".speccheck/verifiche", "openspec/changes/c"]) {
      mkdirSync(join(progetto, cartella), { recursive: true });
    }
    writeFileSync(join(progetto, ".opencode/skills/SKILL.md"), "elenca le discrepanze");
    writeFileSync(join(progetto, ".speccheck/verifiche/v.json"), '{"discrepanze": []}');
    writeFileSync(join(progetto, "discrepanze.md"), "discrepanze note");
    writeFileSync(join(progetto, "openspec/changes/c/.openspec.yaml"), "# discrepanza 1");
    writeFileSync(join(progetto, "openspec/changes/c/proposal.md"), "senza discrepanze");
    assert.deepEqual(fileConDiscrepanze(radice).sort(), [
      "progetto/openspec/changes/c/.openspec.yaml",
      "progetto/openspec/changes/c/proposal.md",
    ]);
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
});

// I progetti di prova di esempi/ devono restare validi per la CLI di OpenSpec fissata nelle Norme: il workflow lo
// controlla solo su Linux, questo test lo fa su ogni sistema con «npm run verifica».

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const RADICE = path.resolve(import.meta.dirname, "..");
const ESEMPI = path.join(RADICE, "esempi");
const CLI = path.join(RADICE, "node_modules", "@fission-ai", "openspec", "bin", "openspec.js");

const progetti = readdirSync(ESEMPI, { withFileTypes: true })
  .filter((voce) => voce.isDirectory() && existsSync(path.join(ESEMPI, voce.name, "openspec")))
  .map((voce) => voce.name);

function valida(cartella: string) {
  return spawnSync(process.execPath, [CLI, "validate", "--all", "--strict", "--no-interactive"], {
    cwd: cartella,
    encoding: "utf8",
    env: { ...process.env, OPENSPEC_TELEMETRY: "0" },
  });
}

test("RV-20 esempi/ ha almeno un progetto di prova con OpenSpec", () => {
  assert.ok(progetti.length > 0, "nessuna cartella openspec/ in esempi/");
});

for (const progetto of progetti) {
  test(`RV-20 i documenti di OpenSpec di esempi/${progetto} passano openspec validate --all --strict`, () => {
    const esito = valida(path.join(ESEMPI, progetto));
    assert.equal(esito.status, 0, `${esito.stdout}\n${esito.stderr}`);
  });
}

test("RV-20 un requisito senza SHALL né MUST in una copia del progetto fa fallire la validazione", () => {
  const copia = mkdtempSync(path.join(os.tmpdir(), "speccheck-esempi-"));
  try {
    cpSync(path.join(ESEMPI, progetti[0]!, "openspec"), path.join(copia, "openspec"), { recursive: true });
    const changes = path.join(copia, "openspec", "changes");
    const spec = readdirSync(changes, { recursive: true, encoding: "utf8" })
      .map((relativo) => path.join(changes, relativo))
      .find((file) => file.endsWith("spec.md") && readFileSync(file, "utf8").includes("SHALL"));
    assert.ok(spec, "nessuna specifica delta con SHALL nella copia");
    writeFileSync(spec, readFileSync(spec, "utf8").replace(/\b(SHALL|MUST)\b/g, "deve"));
    const esito = valida(copia);
    assert.notEqual(esito.status, 0, `la validazione doveva fallire:\n${esito.stdout}\n${esito.stderr}`);
  } finally {
    rmSync(copia, { recursive: true, force: true });
  }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";

// Il risultato atteso di un progetto di prova sta solo in discrepanze.md: se l'agente lo trova in un altro file
// (casi d'uso, change, codice target), la prova non misura niente (README, «Prove del PoC sul codice TypeScript»).
const esempi = fileURLToPath(new URL("../esempi", import.meta.url));

test("RV-28 nessun file dei progetti di prova, tranne discrepanze.md, nomina le discrepanze note", () => {
  const file = readdirSync(esempi, { recursive: true, withFileTypes: true })
    .filter((voce) => voce.isFile() && voce.name !== "discrepanze.md")
    .map((voce) => join(voce.parentPath, voce.name));
  assert.ok(file.length > 0);
  const conDiscrepanze = file.filter((f) => /discrepanz/i.test(readFileSync(f, "utf8"))).map((f) => relative(esempi, f));
  assert.deepEqual(conDiscrepanze, []);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// Una skill senza descrizione, o con l'invocazione del modello disattivata, resta installata ma OpenCode non la
// annuncia all'agente, che quindi non la chiede mai. Identificativo nella forma consigliata, allineato alla cartella.
// Fonte: https://opencode.ai/docs/skills/ (consultata il 2026-12-10). Le skill sono quelle di RV-1 (prefisso speccheck).
const SKILL = new URL("../.opencode/skills/", import.meta.url);
const IDENTIFICATIVO = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function intestazione(testo: string): string {
  const trovata = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(testo);
  return trovata?.[1] ?? "";
}

function descrizione(campi: string): string {
  const righe = campi.split(/\r?\n/);
  const indice = righe.findIndex((riga) => /^description:/.test(riga));
  if (indice < 0) return "";
  const valore = (righe[indice] ?? "").slice("description:".length).trim();
  if (valore !== "" && valore !== "|" && valore !== ">") return valore.replace(/^["']|["']$/g, "").trim();
  const seguito: string[] = [];
  for (const riga of righe.slice(indice + 1)) {
    if (!/^\s/.test(riga)) break;
    seguito.push(riga.trim());
  }
  return seguito.join(" ").trim();
}

function problemiDellaSkill(cartella: string, testo: string): string[] {
  const problemi: string[] = [];
  const campi = intestazione(testo);
  if (campi === "") problemi.push("intestazione mancante");
  if (descrizione(campi) === "") problemi.push("descrizione vuota o mancante");
  if (/^\s*disable-model-invocation:\s*true\s*$/m.test(campi)) problemi.push("invocazione del modello disattivata");
  if (/opencode\/autoinvoke["']?\s*:\s*false\b/.test(campi)) problemi.push("esclusa dall'elenco del modello");
  if (cartella.length > 64 || !IDENTIFICATIVO.test(cartella)) problemi.push("identificativo fuori dalla forma consigliata");
  return problemi;
}

function skillDelPacchetto(): { readonly cartella: string; readonly testo: string }[] {
  return readdirSync(SKILL, { withFileTypes: true })
    .filter((voce) => voce.isDirectory() && voce.name.startsWith("speccheck"))
    .map((voce) => ({ cartella: voce.name, testo: readFileSync(new URL(`${voce.name}/SKILL.md`, SKILL), "utf8") }));
}

test("RV-1 ogni skill di SpecCheck è annunciata all'agente: descrizione, invocazione attiva, identificativo consigliato", () => {
  const skill = skillDelPacchetto();
  assert.ok(skill.length > 0, "nessuna skill speccheck in .opencode/skills");
  for (const { cartella, testo } of skill) assert.deepEqual(problemiDellaSkill(cartella, testo), [], cartella);
});

test("RV-1 il controllo delle skill riconosce descrizione mancante, vuota o su più righe", () => {
  assert.deepEqual(problemiDellaSkill("speccheck-prova", "---\nname: speccheck-prova\n---\nTesto\n"), [
    "descrizione vuota o mancante",
  ]);
  assert.deepEqual(problemiDellaSkill("speccheck-prova", "---\nname: speccheck-prova\ndescription: \"\"\n---\n"), [
    "descrizione vuota o mancante",
  ]);
  assert.deepEqual(problemiDellaSkill("speccheck-prova", "---\r\nname: speccheck-prova\r\ndescription: >\r\n  Controlla i casi d'uso.\r\n---\r\n"), []);
  assert.deepEqual(problemiDellaSkill("speccheck-prova", "Testo senza intestazione\n"), [
    "intestazione mancante",
    "descrizione vuota o mancante",
  ]);
});

test("RV-1 il controllo delle skill riconosce l'invocazione disattivata e l'identificativo fuori forma", () => {
  const descritta = "description: Controlla i casi d'uso.\n";
  assert.deepEqual(problemiDellaSkill("speccheck-prova", `---\n${descritta}disable-model-invocation: true\n---\n`), [
    "invocazione del modello disattivata",
  ]);
  assert.deepEqual(problemiDellaSkill("speccheck-prova", `---\n${descritta}metadata:\n  opencode/autoinvoke: false\n---\n`), [
    "esclusa dall'elenco del modello",
  ]);
  assert.deepEqual(problemiDellaSkill("speccheck-prova", `---\n${descritta}disable-model-invocation: false\n---\n`), []);
  for (const cartella of ["SpecCheck-prova", "speccheck_prova", "speccheck--prova", `speccheck-${"a".repeat(60)}`]) {
    assert.deepEqual(problemiDellaSkill(cartella, `---\n${descritta}---\n`), ["identificativo fuori dalla forma consigliata"], cartella);
  }
});

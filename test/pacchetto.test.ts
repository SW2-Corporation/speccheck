import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";
import pluginCaricato from "../.opencode/plugins/speccheck/index.ts";

// RV-1: SpecCheck è un pacchetto unico, con un numero di versione, che comprende skill, comandi, tool e un plugin.
// Il prefisso «speccheck» è riservato: è quello che installa.sh copia (decisione 03).
const SKILL = new URL("../.opencode/skills/", import.meta.url);

function skillDelPacchetto(): { readonly cartella: string; readonly testo: string }[] {
  return readdirSync(SKILL, { withFileTypes: true })
    .filter((voce) => voce.isDirectory() && voce.name.startsWith("speccheck"))
    .map((voce) => ({ cartella: voce.name, testo: readFileSync(new URL(`${voce.name}/SKILL.md`, SKILL), "utf8") }));
}

// Solo la parte dell'interfaccia di OpenCode che il plugin usa: il test non avvia OpenCode.
async function registratiDalPlugin(): Promise<{ readonly tool: string[]; readonly comandi: string[] }> {
  const tool: string[] = [];
  const comandi: string[] = [];
  const editor = (nomi: string[]) => async (modifica: (e: { add(voce: { name: string }): void }) => void) =>
    modifica({ add: (voce) => nomi.push(voce.name) });
  const contesto = {
    location: { directory: "/progetti/prova" },
    tool: { transform: editor(tool) },
    command: { transform: editor(comandi) },
    permission: { hook: async () => {} },
  };
  await plugin.setup(contesto as unknown as Plugin.Context);
  return { tool, comandi };
}

test("RV-1 il pacchetto ha un numero di versione nella forma X.Y.Z", () => {
  const pacchetto = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.match(pacchetto.version, /^\d+\.\d+\.\d+$/);
});

test("RV-1 il pacchetto comprende un plugin per OpenCode, caricato da .opencode/plugins/speccheck", () => {
  assert.equal(pluginCaricato, plugin);
  assert.equal(plugin.id, "speccheck");
});

test("RV-1 il plugin registra tool e comandi, tutti con il prefisso speccheck", async () => {
  const { tool, comandi } = await registratiDalPlugin();
  assert.ok(tool.length > 0, "nessun tool");
  assert.ok(comandi.length > 0, "nessun comando");
  for (const nome of [...tool, ...comandi]) assert.match(nome, /^speccheck[_-]/);
});

test("RV-1 il pacchetto comprende skill con il nome della loro cartella, che usano solo tool del plugin", async () => {
  const skill = skillDelPacchetto();
  assert.ok(skill.length > 0, "nessuna skill speccheck in .opencode/skills");
  const { tool } = await registratiDalPlugin();
  for (const { cartella, testo } of skill) {
    assert.match(testo, new RegExp(`^---\r?\nname: ${cartella}\r?\n`), `${cartella}: nome nell'intestazione`);
    for (const usato of new Set(testo.match(/speccheck_[a-z_]+/g) ?? [])) assert.ok(tool.includes(usato), `${cartella} usa ${usato}`);
  }
});

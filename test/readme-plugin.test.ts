import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";

// Il README spiega strumenti, comandi e skill di SpecCheck: questi test lo tengono allineato a quello che il plugin
// registra in OpenCode e alle skill di .opencode/skills, nei due versi.
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

/** Nomi di strumenti e comandi che il plugin registra, letti come li riceve OpenCode (il test non lo avvia). */
async function registrati(): Promise<{ strumenti: string[]; comandi: string[] }> {
  const strumenti: string[] = [];
  const comandi: string[] = [];
  const editor = (nomi: string[]) => async (modifica: (e: { add(voce: { name: string }): void }) => void) => {
    modifica({ add: (voce) => nomi.push(voce.name) });
  };
  const contesto = {
    location: { directory: "/progetti/prova" },
    tool: { transform: editor(strumenti) },
    command: { transform: editor(comandi) },
    permission: { hook: async () => {} },
  };
  await plugin.setup(contesto as unknown as Plugin.Context);
  return { strumenti, comandi };
}

const skill = readdirSync(new URL("../.opencode/skills/", import.meta.url), { withFileTypes: true })
  .filter((voce) => voce.isDirectory())
  .map((voce) => voce.name);

/** Strumenti (`speccheck_…`) e comandi (`/speccheck-…`, non dentro un percorso) che un testo cita. */
function citati(testo: string): { strumenti: string[]; comandi: string[] } {
  const unici = (trovati: Iterable<RegExpMatchArray>) => [...new Set([...trovati].map((m) => m[1] as string))].sort();
  return {
    strumenti: unici(testo.matchAll(/\b(speccheck_[a-z_]+)\b/g)),
    comandi: unici(testo.matchAll(/(?<![\w./-])\/(speccheck-[a-z-]+)/g)),
  };
}

/** Nomi registrati che il testo non cita, e nomi citati che il plugin non registra. */
function differenze(testo: string, registrato: { strumenti: string[]; comandi: string[] }) {
  const nelTesto = citati(testo);
  return {
    nonDocumentati: [
      ...registrato.strumenti.filter((s) => !nelTesto.strumenti.includes(s)),
      ...registrato.comandi.filter((c) => !nelTesto.comandi.includes(c)).map((c) => `/${c}`),
    ],
    inesistenti: [
      ...nelTesto.strumenti.filter((s) => !registrato.strumenti.includes(s)),
      ...nelTesto.comandi.filter((c) => !registrato.comandi.includes(c)).map((c) => `/${c}`),
    ],
  };
}

test("RV-2 RV-35 ogni strumento e comando registrato dal plugin è nel README, e il README non ne cita altri", async () => {
  const nelPlugin = await registrati();
  assert.ok(nelPlugin.strumenti.length > 0 && nelPlugin.comandi.length > 0, "il plugin non ha registrato niente");
  assert.deepEqual(differenze(readme, nelPlugin), { nonDocumentati: [], inesistenti: [] });
});

test("RV-2 ogni skill di .opencode/skills ha una sezione nel README", () => {
  assert.ok(skill.length > 0, "nessuna skill in .opencode/skills");
  const titoli = [...readme.matchAll(/^##+ (.+)$/gm)].map((m) => m[1] as string);
  assert.deepEqual(skill.filter((s) => !titoli.some((t) => t.includes(s))), []);
});

test("il confronto trova un nome mancante, uno in più e ignora i percorsi che contengono /speccheck-", () => {
  const registrato = { strumenti: ["speccheck_stato", "speccheck_nuovo"], comandi: ["speccheck-ultima-verifica"] };
  const testo = [
    "Usa `speccheck_stato` e `speccheck_vecchio`.",
    "Il comando `/speccheck-ultima-verifica`.",
    "La skill sta in `.opencode/skills/speccheck-confronto/` e il plugin in .opencode/plugins/speccheck-x/.",
  ].join("\n");
  assert.deepEqual(differenze(testo, registrato), {
    nonDocumentati: ["speccheck_nuovo"],
    inesistenti: ["speccheck_vecchio"],
  });
});

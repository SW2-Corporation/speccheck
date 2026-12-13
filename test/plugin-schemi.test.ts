import { test } from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";
import { ESITI_ELEMENTO } from "../src/esito-caso-d-uso.ts";

// Schemi dei parametri dei due strumenti del confronto, come li vede il modello: il giudizio torna come ingresso del
// secondo strumento (decisione 04), quindi lo schema deve chiedere i campi che la skill descrive e nessun altro.

interface Schema {
  readonly type: string;
  readonly properties?: Record<string, Schema>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean;
  readonly items?: Schema;
  readonly enum?: readonly string[];
  readonly description?: string;
}

interface StrumentoRegistrato {
  readonly name: string;
  readonly input: Schema;
}

async function schema(nome: string): Promise<Schema> {
  const registrati: StrumentoRegistrato[] = [];
  const contesto = {
    location: { directory: "/progetti/prova" },
    command: { transform: async () => {} },
    permission: { hook: async () => {} },
    tool: {
      transform: async (modifica: (editor: { add(strumento: StrumentoRegistrato): void }) => void) => {
        modifica({ add: (strumento) => registrati.push(strumento) });
      },
    },
  };
  await plugin.setup(contesto as unknown as Plugin.Context);
  const strumento = registrati.find((s) => s.name === nome);
  assert.ok(strumento, `strumento ${nome} non registrato`);
  return strumento.input;
}

/** Un oggetto dello schema: campi nell'ordine, campi obbligatori, nessun campo in più. */
function oggetto(s: Schema | undefined, campi: readonly string[], obbligatori: readonly string[]): Record<string, Schema> {
  assert.ok(s);
  assert.equal(s.type, "object");
  assert.deepEqual(Object.keys(s.properties ?? {}), campi);
  assert.deepEqual(s.required ?? [], obbligatori);
  assert.equal(s.additionalProperties, false);
  return s.properties ?? {};
}

test("decisione 04: speccheck_prepara_confronto chiede progetto e change, con change obbligatorio, e nessun altro parametro", async () => {
  const campi = oggetto(await schema("speccheck_prepara_confronto"), ["progetto", "change"], ["change"]);
  assert.equal(campi["progetto"]?.type, "string");
  assert.equal(campi["change"]?.type, "string");
});

test("decisione 04: speccheck_rapporto_confronto chiede i giudizi nella forma della skill e rifiuta campi in più a ogni livello", async () => {
  const campi = oggetto(await schema("speccheck_rapporto_confronto"), ["progetto", "change", "giudizi"], ["change", "giudizi"]);
  assert.equal(campi["giudizi"]?.type, "array");
  const giudizio = oggetto(campi["giudizi"]?.items, ["casoDUso", "elementi", "nonRiportati"], ["casoDUso", "elementi", "nonRiportati"]);
  assert.equal(giudizio["casoDUso"]?.type, "string");
  assert.equal(giudizio["nonRiportati"]?.type, "array");
  assert.equal(giudizio["nonRiportati"]?.items?.type, "string");
  assert.equal(giudizio["elementi"]?.type, "array");
  const elemento = oggetto(
    giudizio["elementi"]?.items,
    ["elemento", "esito", "motivazione", "citazioni"],
    ["elemento", "esito", "motivazione", "citazioni"],
  );
  assert.deepEqual(elemento["esito"]?.enum, [...ESITI_ELEMENTO]);
  assert.equal(elemento["citazioni"]?.items?.type, "string");
});

test("decisione 04: la skill speccheck-confronto nomina tutti i campi degli schemi dei due strumenti", async () => {
  const skill = await readFile(new URL("../.opencode/skills/speccheck-confronto/SKILL.md", import.meta.url), "utf8");
  for (const campo of ["progetto", "change", "giudizi", "casoDUso", "elementi", "nonRiportati"]) {
    assert.match(skill, new RegExp(`[\`"]${campo}[\`"]`), `la skill non nomina il campo ${campo}`);
  }
});

/** Percorsi dei campi senza descrizione, compresi quelli degli oggetti degli elenchi. */
function senzaDescrizione(s: Schema, percorso: string): string[] {
  const campi = Object.entries(s.properties ?? {}).flatMap(([nome, campo]) => [
    ...(campo.description?.trim() ? [] : [`${percorso}.${nome}`]),
    ...senzaDescrizione(campo, `${percorso}.${nome}`),
  ]);
  return s.items === undefined ? campi : [...campi, ...senzaDescrizione(s.items, `${percorso}[]`)];
}

test("decisione 04: ogni campo degli schemi dei due strumenti del confronto ha una descrizione per il modello", async () => {
  for (const nome of ["speccheck_prepara_confronto", "speccheck_rapporto_confronto"]) {
    assert.deepEqual(senzaDescrizione(await schema(nome), nome), [], `campi senza descrizione in ${nome}`);
  }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";
import { VERSIONE } from "../src/stato.ts";

// Solo la parte dell'interfaccia di OpenCode che il plugin usa: il test non avvia OpenCode.
interface StrumentoRegistrato {
  readonly name: string;
  readonly execute: (input: object, contesto: object) => Promise<{ readonly content: unknown }>;
}

function contestoDiProva(cartella: string, registrati: StrumentoRegistrato[]): Plugin.Context {
  const contesto = {
    location: { directory: cartella },
    command: { transform: async () => {} },
    tool: {
      transform: async (modifica: (editor: { add(strumento: StrumentoRegistrato): void }) => void) => {
        modifica({ add: (strumento) => registrati.push(strumento) });
      },
    },
  };
  return contesto as unknown as Plugin.Context;
}

test("il plugin speccheck registra lo strumento speccheck_stato", async () => {
  const registrati: StrumentoRegistrato[] = [];
  await plugin.setup(contestoDiProva("/progetti/prova", registrati));
  assert.equal(plugin.id, "speccheck");
  assert.ok(registrati.some((strumento) => strumento.name === "speccheck_stato"));
});

test("speccheck_stato riporta la versione di SpecCheck e la cartella del progetto", async () => {
  const registrati: StrumentoRegistrato[] = [];
  await plugin.setup(contestoDiProva("/progetti/prova", registrati));
  const stato = registrati.find((strumento) => strumento.name === "speccheck_stato");
  assert.ok(stato);
  const esito = await stato.execute({}, {});
  assert.equal(esito.content, `SpecCheck ${VERSIONE} attivo in /progetti/prova`);
});

// Forma dello strumento come la vede OpenCode: nome, descrizione e schema dei parametri.
interface StrumentoCompleto extends StrumentoRegistrato {
  readonly description: string;
  readonly input: { readonly type: string; readonly properties: object; readonly additionalProperties: boolean };
}

async function statoRegistrato(cartella: string): Promise<StrumentoCompleto> {
  const registrati: StrumentoRegistrato[] = [];
  await plugin.setup(contestoDiProva(cartella, registrati));
  const stato = registrati.find((strumento) => strumento.name === "speccheck_stato");
  assert.ok(stato);
  return stato as StrumentoCompleto;
}

test("il punto d'ingresso di OpenCode esporta lo stesso plugin di src/plugin.ts", async () => {
  const { default: ingresso } = await import("../.opencode/plugins/speccheck/index.ts");
  assert.equal(ingresso, plugin);
});

test("speccheck_stato ha una descrizione e non accetta parametri", async () => {
  const stato = await statoRegistrato("/progetti/prova");
  assert.ok(stato.description.trim().length > 0);
  assert.deepEqual(stato.input, { type: "object", properties: {}, additionalProperties: false });
});

test("speccheck_stato riporta la cartella così com'è, anche con spazi, accenti e percorsi di Windows", async () => {
  for (const cartella of ["C:\Progetti\lista della spesa", "/progetti/caffè e più", "/"]) {
    const stato = await statoRegistrato(cartella);
    const esito = await stato.execute({}, {});
    assert.equal(esito.content, `SpecCheck ${VERSIONE} attivo in ${cartella}`);
  }
});

test("ogni caricamento del plugin usa la cartella del proprio progetto", async () => {
  const primo = await statoRegistrato("/progetti/uno");
  const secondo = await statoRegistrato("/progetti/due");
  assert.equal((await primo.execute({}, {})).content, `SpecCheck ${VERSIONE} attivo in /progetti/uno`);
  assert.equal((await secondo.execute({}, {})).content, `SpecCheck ${VERSIONE} attivo in /progetti/due`);
});

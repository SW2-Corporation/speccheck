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

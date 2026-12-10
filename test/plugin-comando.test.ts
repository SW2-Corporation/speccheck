import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";
import { registraVerifica, riepilogoVerifica, type Verifica } from "../src/verifiche.ts";

// Solo la parte dell'interfaccia di OpenCode che il plugin usa: il test non avvia OpenCode né il modello.
interface ComandoRegistrato {
  readonly name: string;
  readonly description?: string;
  readonly execute: (input: { sessionID: string; prompt: { text: string } }) => Promise<void>;
}
interface Sintetico {
  readonly sessionID: string;
  readonly text: string;
  readonly resume?: boolean;
}

async function comandoDiProva(cartella: string) {
  const comandi: ComandoRegistrato[] = [];
  const sintetici: Sintetico[] = [];
  const contesto = {
    location: { directory: cartella },
    tool: { transform: async () => {} },
    command: {
      transform: async (modifica: (editor: { add(comando: ComandoRegistrato): void }) => void) => {
        modifica({ add: (comando) => comandi.push(comando) });
      },
    },
    session: { synthetic: async (messaggio: Sintetico) => void sintetici.push(messaggio) },
    permission: { hook: async () => {} },
  };
  await plugin.setup(contesto as unknown as Plugin.Context);
  const comando = comandi.find((c) => c.name === "speccheck-ultima-verifica");
  assert.ok(comando, "comando non registrato");
  return { comando, sintetici };
}

const verifica: Verifica = {
  data: "2026-12-09T10:00:00Z",
  tipo: "change",
  ambito: "svuota-lista",
  esiti: [{ id: "UC3", esito: "non coperto", motivazione: "manca nella proposta" }],
  discrepanze: [{ tipo: "caso d'uso non trovato nella proposta", gravita: "alta", descrizione: "UC3" }],
  avvisi: [],
};

test("RV-35 il plugin registra il comando speccheck-ultima-verifica con una descrizione", async () => {
  const { comando } = await comandoDiProva(join(tmpdir(), "speccheck-senza-progetto"));
  assert.ok(comando.description);
});

test("RV-35 il comando mette il riepilogo nella sessione con session.synthetic, senza risvegliare il modello", async () => {
  const progetto = await mkdtemp(join(tmpdir(), "speccheck-comando-"));
  try {
    await registraVerifica(progetto, verifica);
    const { comando, sintetici } = await comandoDiProva(progetto);
    await comando.execute({ sessionID: "ses_1", prompt: { text: "svuota-lista" } });
    assert.deepEqual(sintetici, [{ sessionID: "ses_1", text: riepilogoVerifica(verifica), resume: false }]);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
});

test("RV-35 il comando in un progetto senza verifiche registrate lo dice nella sessione", async () => {
  const progetto = await mkdtemp(join(tmpdir(), "speccheck-comando-"));
  try {
    const { comando, sintetici } = await comandoDiProva(progetto);
    await comando.execute({ sessionID: "ses_2", prompt: { text: "" } });
    assert.deepEqual(sintetici, [{ sessionID: "ses_2", text: "Nessuna verifica registrata.", resume: false }]);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
});

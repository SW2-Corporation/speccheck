import { test } from "node:test";
import { fileURLToPath } from "node:url";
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

test("gli strumenti del confronto leggono il progetto cinema e restituiscono materiale e rapporto", async () => {
  const registrati: StrumentoRegistrato[] = [];
  const radice = fileURLToPath(new URL("..", import.meta.url));
  await plugin.setup(contestoDiProva(radice, registrati));
  const prepara = registrati.find((strumento) => strumento.name === "speccheck_prepara_confronto");
  const rapporto = registrati.find((strumento) => strumento.name === "speccheck_rapporto_confronto");
  assert.ok(prepara && rapporto);
  const progetto = { progetto: "esempi/progetto-cinema", change: "gestione-biglietteria" };

  const materiale = await prepara.execute(progetto, {});
  assert.match(String(materiale.content), /^# Confronto di SpecCheck: change gestione-biglietteria/);

  const fermo = await prepara.execute({ progetto: "esempi/progetto-cinema", change: "inesistente" }, {});
  assert.match(String(fermo.content), /Il change inesistente non esiste/);
  const fermoRapporto = await rapporto.execute({ progetto: "esempi/progetto-cinema", change: "inesistente", giudizi: [] }, {});
  assert.match(String(fermoRapporto.content), /Il change inesistente non esiste/);

  const giudizio = (casoDUso: string, nomi: string[], esito: string) => ({
    casoDUso,
    elementi: nomi.map((elemento) => ({ elemento, esito, motivazione: "m", citazioni: ["c"] })),
    nonRiportati: [],
  });
  const giudizi = [
    giudizio("UC1", ["proposal.md", "design.md", "RF-2", "RF-3", "RF-4"], "coerente"),
    giudizio("UC2", ["proposal.md", "design.md", "RF-1"], "coerente"),
    giudizio("UC3", ["proposal.md", "design.md"], "non pertinente"),
  ];
  const esito = (await rapporto.execute({ ...progetto, giudizi }, {})) as { content: unknown; metadata?: unknown };
  assert.match(String(esito.content), /UC3 Applicare un codice sconto\*\*: caso d'uso non trovato nella proposta/);
  assert.deepEqual(esito.metadata, { casiNonTrovati: ["UC3"] });
});

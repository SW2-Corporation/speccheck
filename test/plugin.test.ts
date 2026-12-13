import { test } from "node:test";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";
import { VERSIONE } from "../src/stato.ts";
import { CARTELLA_VERIFICHE, leggiVerifiche } from "../src/verifiche.ts";

// Solo la parte dell'interfaccia di OpenCode che il plugin usa: il test non avvia OpenCode.
interface StrumentoRegistrato {
  readonly name: string;
  readonly execute: (input: object, contesto: object) => Promise<{ readonly content: unknown }>;
}

function contestoDiProva(cartella: string, registrati: StrumentoRegistrato[]): Plugin.Context {
  const contesto = {
    location: { directory: cartella },
    command: { transform: async () => {} },
    permission: { hook: async () => {} },
    tool: {
      transform: async (modifica: (editor: { add(strumento: StrumentoRegistrato): void }) => void) => {
        modifica({ add: (strumento) => registrati.push(strumento) });
      },
    },
  };
  return contesto as unknown as Plugin.Context;
}

test("RV-1: il plugin speccheck registra lo strumento speccheck_stato", async () => {
  const registrati: StrumentoRegistrato[] = [];
  await plugin.setup(contestoDiProva("/progetti/prova", registrati));
  assert.equal(plugin.id, "speccheck");
  assert.ok(registrati.some((strumento) => strumento.name === "speccheck_stato"));
});

test("RV-1: speccheck_stato riporta la versione di SpecCheck e la cartella del progetto", async () => {
  const registrati: StrumentoRegistrato[] = [];
  await plugin.setup(contestoDiProva("/progetti/prova", registrati));
  const stato = registrati.find((strumento) => strumento.name === "speccheck_stato");
  assert.ok(stato);
  const esito = await stato.execute({}, {});
  assert.equal(esito.content, `SpecCheck ${VERSIONE} attivo in /progetti/prova`);
});

test("RF-144, RF-146, RF-148, RF-76, RF-152, RV-28: gli strumenti del confronto leggono il progetto cinema, restituiscono materiale e rapporto e registrano la verifica", async (t) => {
  const registrati: StrumentoRegistrato[] = [];
  // copia del progetto cinema: il rapporto registra la verifica nella cartella dei risultati, non nel repository
  const radice = await mkdtemp(path.join(tmpdir(), "speccheck-plugin-"));
  t.after(() => rm(radice, { recursive: true, force: true }));
  const cinema = path.join(radice, "esempi", "progetto-cinema");
  await cp(fileURLToPath(new URL("../esempi/progetto-cinema", import.meta.url)), cinema, { recursive: true });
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
  // decisione 04: il change inesistente non ha preparazione in memoria; RF-148: non si registra
  assert.match(String(fermoRapporto.content), /Nessuna preparazione in corso del change inesistente: richiama speccheck_prepara_confronto/);
  await assert.rejects(readdir(path.join(cinema, CARTELLA_VERIFICHE)), { code: "ENOENT" });

  const giudizio = (casoDUso: string, nomi: string[], esito: string) => ({
    casoDUso,
    elementi: nomi.map((elemento) => ({ elemento, esito, motivazione: "m", citazioni: ["riducendo le code alle casse fisiche"] })),
    nonRiportati: [],
  });
  const giudizi = [
    giudizio("UC1", ["proposal.md", "design.md", "RF-2", "RF-3", "RF-4"], "coerente"),
    giudizio("UC2", ["proposal.md", "design.md", "RF-1"], "coerente"),
    giudizio("UC3", ["proposal.md", "design.md"], "non pertinente"),
  ];
  const esito = (await rapporto.execute({ ...progetto, giudizi }, {})) as { content: unknown; metadata?: unknown };
  assert.match(String(esito.content), /UC3 Applicare un codice sconto\*\*: caso d'uso non trovato nella proposta/);
  const registrata = path.join(CARTELLA_VERIFICHE, (await readdir(path.join(cinema, CARTELLA_VERIFICHE)))[0] as string);
  assert.deepEqual(esito.metadata, { casiNonTrovati: ["UC3"], verifica: registrata });
  assert.match(String(esito.content), /## Verifica registrata\n\nFile: .+\n\nVerifica di un change: gestione-biglietteria/);
  assert.match(String(esito.content), /Non applicare il change finché le discrepanze alte non sono risolte\./);
  const verifiche = await leggiVerifiche(cinema);
  assert.deepEqual(verifiche.map((v) => [v.tipo, v.ambito]), [["change", "gestione-biglietteria"]]);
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

test("RV-1: il punto d'ingresso di OpenCode esporta lo stesso plugin di src/plugin.ts", async () => {
  const { default: ingresso } = await import("../.opencode/plugins/speccheck/index.ts");
  assert.equal(ingresso, plugin);
});

test("RV-1: speccheck_stato ha una descrizione e non accetta parametri", async () => {
  const stato = await statoRegistrato("/progetti/prova");
  assert.ok(stato.description.trim().length > 0);
  assert.deepEqual(stato.input, { type: "object", properties: {}, additionalProperties: false });
});

test("RV-1: speccheck_stato riporta la cartella così com'è, anche con spazi, accenti e percorsi di Windows", async () => {
  for (const cartella of ["C:\Progetti\lista della spesa", "/progetti/caffè e più", "/"]) {
    const stato = await statoRegistrato(cartella);
    const esito = await stato.execute({}, {});
    assert.equal(esito.content, `SpecCheck ${VERSIONE} attivo in ${cartella}`);
  }
});

test("RV-1: ogni caricamento del plugin usa la cartella del proprio progetto", async () => {
  const primo = await statoRegistrato("/progetti/uno");
  const secondo = await statoRegistrato("/progetti/due");
  assert.equal((await primo.execute({}, {})).content, `SpecCheck ${VERSIONE} attivo in /progetti/uno`);
  assert.equal((await secondo.execute({}, {})).content, `SpecCheck ${VERSIONE} attivo in /progetti/due`);
});

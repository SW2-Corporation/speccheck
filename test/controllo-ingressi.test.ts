import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";
import {
  COMANDO_CONTROLLO_INGRESSI,
  controllaIngressi,
  numeriDegliIngressi,
  riepilogoIngressi,
} from "../src/controllo-ingressi.ts";
import type { IngressiLettiCompleti } from "../src/ingressi.ts";
import { calcolaRequisitiInVigore } from "../src/requisiti-in-vigore.ts";
import type { Requisito, RequisitoRimossoORinominato } from "../src/specifiche.ts";
import type { Marcatore } from "../src/codice-typescript.ts";

// Controllo degli ingressi della decisione 05 (UC4): riepilogo senza modello e senza Registro delle verifiche.
const CINEMA = join(import.meta.dirname, "..", "esempi", "progetto-cinema");

const requisito = (id: string, casiUso: string[], change?: string): Requisito =>
  ({ id, nome: id, testo: "", scenari: [], tipo: "funzionale", casiUso, capacita: "c", file: "s.md", riga: 1, ...(change ? { change } : {}) }) as Requisito;

function ingressi(parti: Partial<IngressiLettiCompleti>): IngressiLettiCompleti {
  return {
    configurazione: {} as IngressiLettiCompleti["configurazione"],
    casiDUso: { casiNeiDiagrammi: [], sezioniDiTesto: [], errori: [] },
    requisiti: [],
    change: [],
    mancanti: [],
    errori: [],
    discrepanze: [],
    avvisi: [],
    marcatori: [],
    rimossiORinominati: [],
    requisitiInVigore: { progetto: [], change: [] },
    ...parti,
  };
}

test("RF-16 sul progetto di prova il riepilogo ha i numeri e gli elenchi vuoti", async () => {
  const testo = await controllaIngressi(CINEMA);
  assert.equal(
    testo,
    [
      "Controllo degli ingressi: 3 casi d'uso, 5 requisiti, 1 change, 4 collegamenti dichiarati, 5 marcatori.",
      "",
      "Ingressi mancanti: nessuno.",
      "Errori di lettura: nessuno.",
      "Discrepanze degli ingressi: nessuna.",
      "Avvisi: nessuno.",
    ].join("\n"),
  );
});

test("RF-16 i numeri contano casi d'uso, requisiti e collegamenti una volta sola, e i change anche dai file mancanti", () => {
  const requisiti = [requisito("RF-1", ["UC1", "UC2"]), requisito("RF-1", ["UC1"], "c1"), requisito("RF-2", [], "c2")];
  const n = numeriDegliIngressi(
    ingressi({
      requisitiInVigore: calcolaRequisitiInVigore(requisiti, [], ["c1", "c2"]),
      casiDUso: {
        casiNeiDiagrammi: [{ id: "UC1", file: "a.md", riga: 1 }, { id: "UC2", file: "a.md", riga: 2 }],
        sezioniDiTesto: [{ id: "UC1", file: "a.md", riga: 5 }, { id: "UC3", file: "b.md", riga: 1 }],
        errori: [],
      },
      requisiti,
      mancanti: [{ tipo: "openspec", file: "openspec/changes/c3/design.md" }, { tipo: "codice" }],
    }),
  );
  assert.deepEqual(n, { casiDUso: 3, requisiti: 2, change: 3, collegamenti: 2, marcatori: 0 });
});

test("RF-16 RF-169 il riepilogo conta i requisiti in vigore nel progetto, non quelli letti", () => {
  const delta = (id: string, change: string): Requisito => ({ ...requisito(id, [], change), operazione: "aggiunto" });
  const rimosso: RequisitoRimossoORinominato = { id: "RF-2", operazione: "rimosso", capacita: "c", change: "c1", file: "d.md", riga: 1 };
  // principali RF-1 e RF-2; c1 aggiunge RF-3 e rimuove RF-2; RF-4 è aggiunto da c1 e da c2
  const requisiti = [requisito("RF-1", []), requisito("RF-2", []), delta("RF-3", "c1"), delta("RF-4", "c1"), delta("RF-4", "c2")];
  const letti = ingressi({ requisiti, rimossiORinominati: [rimosso], requisitiInVigore: calcolaRequisitiInVigore(requisiti, [rimosso], ["c1", "c2"]) });
  assert.deepEqual(letti.requisitiInVigore.progetto.map((r) => r.id).sort(), ["RF-1", "RF-3"]);
  assert.equal(numeriDegliIngressi(letti).requisiti, 2);
  const riga = riepilogoIngressi({ stato: "letti", ingressi: letti }).split("\n")[0];
  assert.equal(riga, "Controllo degli ingressi: 0 casi d'uso, 2 requisiti, 2 change, 0 collegamenti dichiarati, 0 marcatori.");
});

test("RF-16 il riepilogo conta i marcatori di tracciamento letti, nei commenti e nei nomi dei test", () => {
  const marcatore = (requisito: string, file: string, tipo: Marcatore["tipo"]): Marcatore =>
    ({ requisito, file, riga: 1, tipo, primaRiga: 1, ultimaRiga: 3 }) as Marcatore;
  const letti = ingressi({
    marcatori: [marcatore("RF-1", "src/a.ts", "commento"), marcatore("RF-1", "test/a.test.ts", "test"), marcatore("RF-2", "src/b.ts", "commento")],
  });
  assert.equal(numeriDegliIngressi(letti).marcatori, 3);
  const riga = riepilogoIngressi({ stato: "letti", ingressi: letti }).split("\n")[0];
  assert.equal(riga, "Controllo degli ingressi: 0 casi d'uso, 0 requisiti, 0 change, 0 collegamenti dichiarati, 3 marcatori.");
});

test("RF-16 ogni voce sta su una riga con file e riga, in ordine di percorso", () => {
  const testo = riepilogoIngressi({
    stato: "letti",
    ingressi: ingressi({
      mancanti: [{ tipo: "openspec", file: "openspec/changes/z/proposal.md" }, { tipo: "codice" }],
      errori: [{ file: "a.md", riga: 3, motivo: "diagramma non chiuso" }],
      discrepanze: [
        { tipo: "identificativo duplicato", identificativi: ["RF-9"], posizioni: [{ file: "b.md", riga: 7 }, { file: "c.md", riga: 1 }] },
        { tipo: "identificativo duplicato", identificativi: ["UC1"], posizioni: [{ file: "a.md", riga: 2 }] },
      ],
      avvisi: [{ change: "zeta", motivo: "change senza casi d'uso" }, { change: "alfa", motivo: "change senza casi d'uso" }],
    }),
  });
  assert.deepEqual(testo.split("\n").slice(2), [
    "Ingressi mancanti (2):",
    "- codice",
    "- openspec/changes/z/proposal.md",
    "Errori di lettura (1):",
    "- a.md:3: diagramma non chiuso",
    "Discrepanze degli ingressi (2):",
    "- identificativo duplicato: UC1 (a.md:2)",
    "- identificativo duplicato: RF-9 (b.md:7, c.md:1)",
    "Avvisi (2):",
    "- alfa: change senza casi d'uso",
    "- zeta: change senza casi d'uso",
  ]);
});

test("UC4 2a con la configurazione mancante il riepilogo dice solo il motivo e rimanda al README", () => {
  const testo = riepilogoIngressi({ stato: "mancante", messaggio: "Manca la configurazione della verifica." });
  assert.equal(testo, "Manca la configurazione della verifica.");
});

test("UC4 2a con la configurazione non valida il riepilogo dà gli errori e rimanda al README", () => {
  const testo = riepilogoIngressi({ stato: "non valida", errori: ["casiDUso manca"] });
  assert.equal(
    testo,
    "La configurazione della verifica non è valida:\n- casiDUso manca\n" +
      "Per correggerla segui la sezione «Configurazione della verifica» del README di SpecCheck.",
  );
});

test("RF-15 il controllo degli ingressi non scrive nel Registro delle verifiche", async () => {
  const progetto = await mkdtemp(join(tmpdir(), "speccheck-controllo-"));
  try {
    await writeFile(join(progetto, "speccheck.json"), '{"casiDUso":{"percorsi":["casi"]},"openspec":{"percorsi":["openspec"]},"codice":{"percorsi":["src"]}}');
    const testo = await controllaIngressi(progetto);
    assert.match(testo, /^Controllo degli ingressi: 0 casi d'uso/);
    assert.equal(existsSync(join(progetto, ".speccheck")), false);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
});

// Solo la parte dell'interfaccia di OpenCode che il plugin usa, come in test/plugin-comando.test.ts.
interface ComandoRegistrato {
  readonly name: string;
  readonly description?: string;
  readonly execute: (input: { sessionID: string; prompt: { text: string } }) => Promise<void>;
}

test("RV-3 RF-15 il plugin registra /speccheck-controllo-ingressi e mette il riepilogo nella sessione senza il modello", async () => {
  const comandi: ComandoRegistrato[] = [];
  const sintetici: { sessionID: string; text: string; resume?: boolean }[] = [];
  const contesto = {
    location: { directory: CINEMA },
    tool: { transform: async () => {} },
    command: {
      transform: async (modifica: (editor: { add(comando: ComandoRegistrato): void }) => void) => {
        modifica({ add: (comando) => comandi.push(comando) });
      },
    },
    session: { synthetic: async (messaggio: (typeof sintetici)[number]) => void sintetici.push(messaggio) },
    permission: { hook: async () => {} },
  };
  await plugin.setup(contesto as unknown as Plugin.Context);
  const comando = comandi.find((c) => c.name === COMANDO_CONTROLLO_INGRESSI);
  assert.ok(comando?.description, "comando non registrato o senza descrizione");
  await comando.execute({ sessionID: "s1", prompt: { text: "" } });
  assert.deepEqual(sintetici, [{ sessionID: "s1", text: await controllaIngressi(CINEMA), resume: false }]);
});

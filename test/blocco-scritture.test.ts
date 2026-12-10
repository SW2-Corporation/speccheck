import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";
import { changeBloccati, controllaScrittura, rispostaScrittura } from "../src/blocco-scritture.ts";
import { NON_APPLICARE } from "../src/riepilogo-change.ts";
import { registraVerifica, type Verifica } from "../src/verifiche.ts";

// Blocco delle scritture (RV-36), decisione 04 «Comando e blocco»: logica senza OpenCode né modello.

function verificaDi(change: string, data: string, gravita?: "alta" | "media"): Verifica {
  return {
    data,
    tipo: "change",
    ambito: change,
    esiti: [{ id: "UC1", esito: gravita === "alta" ? "non coperto" : "coperto", motivazione: "giudizio di prova" }],
    discrepanze: gravita ? [{ tipo: "caso d'uso non trovato nella proposta", gravita, descrizione: "UC1" }] : [],
    avvisi: [],
  };
}

const CODICE = { percorsi: ["src", "test"], escludi: ["src/generato"] };
const RADICE = join(tmpdir(), "progetto-blocco");

test("RV-36 è bloccato il change la cui ultima verifica ha una discrepanza alta", () => {
  const verifiche = [
    verificaDi("svuota-lista", "2026-12-10T08:00:00Z", "alta"),
    verificaDi("condividi-lista", "2026-12-10T08:30:00Z", "media"),
  ];
  assert.deepEqual(changeBloccati(["svuota-lista", "condividi-lista"], verifiche), ["svuota-lista"]);
});

test("RV-36 il blocco finisce quando l'ultima verifica del change non ha discrepanze alte", () => {
  const verifiche = [verificaDi("svuota-lista", "2026-12-10T08:00:00Z", "alta"), verificaDi("svuota-lista", "2026-12-10T09:00:00Z")];
  assert.deepEqual(changeBloccati(["svuota-lista"], verifiche), []);
});

test("RV-36 un change mai verificato o non più tra i change aperti non è bloccato", () => {
  const verifiche = [verificaDi("archiviato", "2026-12-10T08:00:00Z", "alta")];
  assert.deepEqual(changeBloccati(["mai-verificato"], verifiche), []);
});

test("RV-36 i change bloccati sono in ordine di nome e senza ripetizioni", () => {
  const verifiche = [verificaDi("b", "2026-12-10T08:00:00Z", "alta"), verificaDi("a", "2026-12-10T08:10:00Z", "alta")];
  assert.deepEqual(changeBloccati(["b", "a", "b"], verifiche), ["a", "b"]);
});

test("RV-36 la scrittura di un file del codice è rifiutata con il change, l'indicazione di RF-152 e il comando", () => {
  const rifiuto = rispostaScrittura({ azione: "edit", risorse: ["src/lista.ts"] }, ["svuota-lista"], CODICE, RADICE);
  assert.equal(rifiuto?.effect, "deny");
  assert.match(rifiuto?.message ?? "", /src\/lista\.ts/);
  assert.match(rifiuto?.message ?? "", /del change svuota-lista ha discrepanze alte/);
  assert.ok(rifiuto?.message.includes(NON_APPLICARE));
  assert.match(rifiuto?.message ?? "", /\/speccheck-ultima-verifica <change>/);
});

test("RV-36 restano scrivibili openspec, i casi d'uso, gli esclusi e i file fuori dal progetto", () => {
  const risorse = ["openspec/changes/svuota-lista/proposal.md", "casi-d-uso/UC1.md", "src/generato/tipi.ts", "../altro/src/a.ts"];
  for (const risorsa of risorse) {
    assert.equal(rispostaScrittura({ azione: "edit", risorse: [risorsa] }, ["svuota-lista"], CODICE, RADICE), undefined, risorsa);
  }
});

test("RV-36 senza change bloccati o con un'azione diversa da edit la richiesta non è toccata", () => {
  assert.equal(rispostaScrittura({ azione: "edit", risorse: ["src/lista.ts"] }, [], CODICE, RADICE), undefined);
  assert.equal(rispostaScrittura({ azione: "bash", risorse: ["src/lista.ts"] }, ["svuota-lista"], CODICE, RADICE), undefined);
  assert.equal(rispostaScrittura({ azione: "read", risorse: ["src/lista.ts"] }, ["svuota-lista"], CODICE, RADICE), undefined);
});

test("RV-36 i percorsi assoluti valgono se stanno nella radice, e tutti i change bloccati sono nel messaggio", () => {
  const dentro = join(RADICE, "test", "lista.test.ts");
  const rifiuto = rispostaScrittura({ azione: "edit", risorse: [dentro] }, ["a", "b"], CODICE, RADICE);
  assert.match(rifiuto?.message ?? "", /test\/lista\.test\.ts/);
  assert.match(rifiuto?.message ?? "", /dei change a, b/);
  const fuori = join(tmpdir(), "altro-progetto", "src", "lista.ts");
  assert.equal(rispostaScrittura({ azione: "edit", risorse: [fuori] }, ["a"], CODICE, RADICE), undefined);
});

/** Progetto su disco con un change aperto, uno archiviato e la configurazione. */
async function progettoDiProva(): Promise<string> {
  const radice = await mkdtemp(join(tmpdir(), "speccheck-blocco-"));
  const configurazione = {
    casiDUso: { percorsi: ["casi-d-uso"] },
    openspec: { percorsi: ["openspec"] },
    codice: { percorsi: ["src"] },
  };
  await writeFile(join(radice, "speccheck.json"), JSON.stringify(configurazione));
  for (const cartella of ["casi-d-uso", "src", "openspec/changes/svuota-lista", "openspec/changes/archive/vecchio"]) {
    await mkdir(join(radice, cartella), { recursive: true });
  }
  await writeFile(join(radice, "openspec/changes/svuota-lista/proposal.md"), "# Proposta\n");
  await writeFile(join(radice, "openspec/changes/archive/vecchio/proposal.md"), "# Proposta\n");
  await writeFile(join(radice, "src/lista.ts"), "export {};\n");
  return radice;
}

test("RV-36 sul progetto rifiuta la scrittura del codice finché la verifica del change ha una discrepanza alta", async () => {
  const radice = await progettoDiProva();
  try {
    const richiesta = { azione: "edit", risorse: ["src/lista.ts"] };
    assert.equal(await controllaScrittura(radice, richiesta), undefined, "change mai verificato");
    await registraVerifica(radice, verificaDi("svuota-lista", "2026-12-10T08:00:00Z", "alta"));
    assert.equal((await controllaScrittura(radice, richiesta))?.effect, "deny");
    await registraVerifica(radice, verificaDi("svuota-lista", "2026-12-10T09:00:00Z"));
    assert.equal(await controllaScrittura(radice, richiesta), undefined, "verifica senza discrepanze alte");
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
});

test("RV-36 un change archiviato e un progetto senza speccheck.json non bloccano", async () => {
  const radice = await progettoDiProva();
  try {
    await registraVerifica(radice, verificaDi("vecchio", "2026-12-10T08:00:00Z", "alta"));
    assert.equal(await controllaScrittura(radice, { azione: "edit", risorse: ["src/lista.ts"] }), undefined);
    await rm(join(radice, "speccheck.json"));
    await registraVerifica(radice, verificaDi("svuota-lista", "2026-12-10T09:00:00Z", "alta"));
    assert.equal(await controllaScrittura(radice, { azione: "edit", risorse: ["src/lista.ts"] }), undefined);
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
});

// Solo la parte dell'interfaccia di OpenCode che il plugin usa: il test non avvia OpenCode né il modello.
interface Valutazione {
  readonly action: string;
  readonly resources: readonly string[];
  effect: string;
  message?: string;
}

test("RV-36 il plugin registra il gancio evaluate dei permessi, che imposta effect deny e il messaggio", async () => {
  const radice = await progettoDiProva();
  try {
    await registraVerifica(radice, verificaDi("svuota-lista", "2026-12-10T08:00:00Z", "alta"));
    const ganci: { nome: string; gancio: (v: Valutazione) => Promise<void> | void }[] = [];
    const contesto = {
      location: { directory: radice },
      tool: { transform: async () => {} },
      command: { transform: async () => {} },
      permission: {
        hook: async (nome: string, gancio: (v: Valutazione) => Promise<void> | void) => void ganci.push({ nome, gancio }),
      },
    };
    await plugin.setup(contesto as unknown as Plugin.Context);
    assert.deepEqual(ganci.map((g) => g.nome), ["evaluate"]);
    const codice: Valutazione = { action: "edit", resources: ["src/lista.ts"], effect: "ask" };
    await ganci[0]?.gancio(codice);
    assert.equal(codice.effect, "deny");
    assert.match(codice.message ?? "", /svuota-lista/);
    const change: Valutazione = { action: "edit", resources: ["openspec/changes/svuota-lista/proposal.md"], effect: "ask" };
    await ganci[0]?.gancio(change);
    assert.equal(change.effect, "ask");
    assert.equal(change.message, undefined);
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
});

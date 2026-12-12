import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";

const RADICE = fileURLToPath(new URL("..", import.meta.url));
// Su Windows lo script gira con il bash di Git, che vuole i percorsi con le barre in avanti.
const unix = (percorso: string): string => percorso.replaceAll("\\", "/");

// I soli file che RV-9 ammette: configurazione della verifica, cartella dei risultati (decisione 02) e componenti di
// SpecCheck nella configurazione di OpenCode. Il Proof of Concept non scrive regole nella configurazione di OpenSpec.
const AMMESSI = /^(speccheck\.json$|\.speccheck\/|\.opencode\/(speccheck\/|plugins\/speccheck\/|skills\/speccheck|commands\/speccheck))/;

async function contenuti(radice: string): Promise<Map<string, string>> {
  const file = new Map<string, string>();
  for (const voce of await readdir(radice, { recursive: true, withFileTypes: true })) {
    if (!voce.isFile()) continue;
    const relativo = unix(path.relative(radice, path.join(voce.parentPath, voce.name)));
    // le dipendenze che npm ci installa per SpecCheck stanno nei suoi componenti: non serve leggerle
    if (relativo.startsWith(".opencode/speccheck/node_modules/")) continue;
    file.set(relativo, await readFile(path.join(radice, relativo), "utf8"));
  }
  return file;
}

interface Strumento {
  readonly name: string;
  readonly execute: (input: object, contesto: object) => Promise<{ readonly content: unknown }>;
}

async function strumentiSu(cartella: string): Promise<Strumento[]> {
  const strumenti: Strumento[] = [];
  const contesto = {
    location: { directory: cartella },
    tool: { transform: async (modifica: (editor: { add(s: Strumento): void }) => void) => modifica({ add: (s) => strumenti.push(s) }) },
    command: { transform: async () => {} },
    session: { synthetic: async () => {} },
    permission: { hook: async () => {} },
  };
  await plugin.setup(contesto as unknown as Plugin.Context);
  return strumenti;
}

// Giudizi simulati coerenti con esempi/progetto-cinema/discrepanze.md, con citazioni prese dai testi inviati.
const elemento = (nome: string, esito: string, motivazione: string, citazioni: string[]) => ({ elemento: nome, esito, motivazione, citazioni });
const GIUDIZI = [
  {
    casoDUso: "UC1",
    elementi: [
      elemento("proposal.md", "coerente", "Tratta l'acquisto del biglietto.", ["acquisto del biglietto"]),
      elemento("design.md", "incoerente", "Il design invia il codice per SMS, il caso d'uso per email.", ["invia il codice"]),
      elemento("RF-2", "coerente", "Consultazione delle proiezioni come nel caso d'uso.", ["consultare le proiezioni disponibili"]),
      elemento("RF-3", "coerente", "Selezione della poltrona come nel caso d'uso.", ["una poltrona libera"]),
      elemento("RF-4", "incoerente", "Il requisito manda il codice per SMS, il caso d'uso per email.", ["codice via SMS"]),
    ],
    nonRiportati: [],
  },
  {
    casoDUso: "UC2",
    elementi: [
      elemento("proposal.md", "coerente", "Tratta l'autenticazione.", ["Autenticazione degli utenti registrati"]),
      elemento("design.md", "coerente", "Il design prevede l'autenticazione.", ["gestisce la verifica delle credenziali"]),
      elemento("RF-1", "coerente", "Login con email e password come nel caso d'uso.", ["indirizzo email e password"]),
    ],
    nonRiportati: [],
  },
  {
    casoDUso: "UC3",
    elementi: [
      elemento("proposal.md", "non pertinente", "La proposta non parla di codici sconto.", ["inserire un codice sconto"]),
      elemento("design.md", "non pertinente", "Il design non parla di codici sconto.", ["inserire un codice sconto"]),
    ],
    nonRiportati: [],
  },
];

test("@req RV-9 installazione e verifica di un change lasciano invariati casi d'uso, specifiche e codice del progetto di prova", async (t) => {
  const radice = await mkdtemp(path.join(tmpdir(), "speccheck-rv9-"));
  t.after(() => rm(radice, { recursive: true, force: true }));
  const progetto = path.join(radice, "progetto-cinema");
  await cp(fileURLToPath(new URL("../esempi/progetto-cinema", import.meta.url)), progetto, { recursive: true });
  const prima = await contenuti(progetto);

  const installazione = spawnSync("bash", [unix(path.join(RADICE, "installa.sh")), unix(progetto)], { encoding: "utf8" });
  assert.equal(installazione.status, 0, installazione.stderr);
  const strumenti = await strumentiSu(progetto);
  const strumento = (nome: string) => {
    const trovato = strumenti.find((s) => s.name === nome);
    assert.ok(trovato, `${nome} non registrato`);
    return trovato;
  };
  await strumento("speccheck_prepara_confronto").execute({ change: "gestione-biglietteria" }, {});
  const rapporto = String((await strumento("speccheck_rapporto_confronto").execute({ change: "gestione-biglietteria", giudizi: GIUDIZI }, {})).content);
  assert.match(rapporto, /Verifica di un change: gestione-biglietteria/);

  const dopo = await contenuti(progetto);
  // casi d'uso, specifiche, codice e ogni altro file del progetto restano com'erano
  for (const [relativo, contenuto] of prima) {
    if (AMMESSI.test(relativo)) continue;
    assert.equal(dopo.get(relativo), contenuto, `${relativo} è cambiato o è sparito`);
  }
  // i file nuovi o cambiati sono solo tra quelli che il requisito ammette
  const scritti = [...dopo].filter(([relativo, contenuto]) => prima.get(relativo) !== contenuto).map(([relativo]) => relativo);
  assert.deepEqual(scritti.filter((relativo) => !AMMESSI.test(relativo)), []);
  // e le scritture ci sono davvero: i componenti installati e la verifica registrata
  assert.ok(scritti.includes(".opencode/plugins/speccheck/index.ts"), "manca il plugin installato");
  assert.ok(scritti.some((relativo) => relativo.startsWith(".speccheck/verifiche/")), "manca la verifica registrata");
});

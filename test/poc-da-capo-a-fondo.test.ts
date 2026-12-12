import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";
import { NON_APPLICARE } from "../src/riepilogo-change.ts";
import { leggiVerifiche, riepilogoVerifica } from "../src/verifiche.ts";

// Il Proof of Concept come lo usa l'agente di OpenCode: strumenti e comando del plugin, giudizi del modello simulati.
// Solo la parte dell'interfaccia di OpenCode che il plugin usa: il test non avvia OpenCode né il modello.
interface Strumento {
  readonly name: string;
  readonly execute: (input: object, contesto: object) => Promise<{ readonly content: unknown; readonly metadata?: unknown }>;
}
interface Comando {
  readonly name: string;
  readonly execute: (input: { sessionID: string; prompt: { text: string } }) => Promise<void>;
}
interface Sintetico {
  readonly sessionID: string;
  readonly text: string;
  readonly resume?: boolean;
}

async function pocSu(cartella: string) {
  const strumenti: Strumento[] = [];
  const comandi: Comando[] = [];
  const sintetici: Sintetico[] = [];
  const contesto = {
    location: { directory: cartella },
    tool: { transform: async (modifica: (editor: { add(s: Strumento): void }) => void) => modifica({ add: (s) => strumenti.push(s) }) },
    command: { transform: async (modifica: (editor: { add(c: Comando): void }) => void) => modifica({ add: (c) => comandi.push(c) }) },
    session: { synthetic: async (messaggio: Sintetico) => void sintetici.push(messaggio) },
    permission: { hook: async () => {} },
  };
  await plugin.setup(contesto as unknown as Plugin.Context);
  const trova = <T extends { name: string }>(elenco: T[], nome: string): T => {
    const trovato = elenco.find((e) => e.name === nome);
    assert.ok(trovato, `${nome} non registrato`);
    return trovato;
  };
  return {
    prepara: trova(strumenti, "speccheck_prepara_confronto"),
    rapporto: trova(strumenti, "speccheck_rapporto_confronto"),
    ultimaVerifica: trova(comandi, "speccheck-ultima-verifica"),
    sintetici,
  };
}

// Giudizi simulati coerenti con esempi/progetto-cinema/discrepanze.md: in UC1 il codice del biglietto va per email,
// mentre RF-4 e design.md lo mandano per SMS (discrepanza 1); UC3 non è trattato dalla proposta (discrepanza 2).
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

test("@req RV-28 il Proof of Concept legge il progetto di prova, verifica il change e dà il riepilogo a caratteri", async (t) => {
  // copia del progetto di prova: la verifica si registra nella sua cartella dei risultati, non nel repository
  const radice = await mkdtemp(path.join(tmpdir(), "speccheck-poc-"));
  t.after(() => rm(radice, { recursive: true, force: true }));
  const cinema = path.join(radice, "progetto-cinema");
  await cp(fileURLToPath(new URL("../esempi/progetto-cinema", import.meta.url)), cinema, { recursive: true });
  const poc = await pocSu(cinema);
  const change = { change: "gestione-biglietteria" };

  // lettura: casi d'uso della proposta con il loro testo e gli elementi delle specifiche di OpenSpec da giudicare
  const materiale = String((await poc.prepara.execute(change, {})).content);
  for (const atteso of ["UC1", "Acquistare un biglietto", "UC2", "UC3", "RF-1", "RF-2", "RF-3", "RF-4"]) {
    assert.ok(materiale.includes(atteso), `manca ${atteso} nel materiale da giudicare`);
  }

  // verifica del change con i giudizi simulati, registrata, con il riepilogo
  const esito = await poc.rapporto.execute({ ...change, giudizi: GIUDIZI }, {});
  const testo = String(esito.content);
  const riepilogo = testo.slice(testo.indexOf("Verifica di un change: gestione-biglietteria"));
  assert.ok(riepilogo.startsWith("Verifica di un change"), "manca il riepilogo");
  assert.match(riepilogo, /Casi d'uso non trovati nella proposta: UC3/);
  assert.match(riepilogo, /- alta: documento o requisito del change incoerente con il caso d'uso: .*design\.md/);
  assert.match(riepilogo, /- alta: documento o requisito del change incoerente con il caso d'uso: .*RF-4/);
  assert.ok(riepilogo.trimEnd().endsWith(NON_APPLICARE), "manca l'indicazione di non applicare il change");
  // a caratteri: testo semplice, una voce per riga, niente tabelle né titoli Markdown
  for (const riga of riepilogo.trimEnd().split("\n")) assert.doesNotMatch(riga, /^(#|\|)/, `riga non a caratteri: ${riga}`);

  // la verifica registrata è quella del change, e il comando ne mostra il riepilogo senza passare dal modello
  const [verifica, ...altre] = await leggiVerifiche(cinema);
  assert.ok(verifica);
  assert.deepEqual([verifica.tipo, verifica.ambito, altre.length], ["change", "gestione-biglietteria", 0]);
  await poc.ultimaVerifica.execute({ sessionID: "ses_poc", prompt: { text: "gestione-biglietteria" } });
  assert.equal(poc.sintetici.length, 1);
  assert.equal(poc.sintetici[0]?.text, riepilogoVerifica(verifica));
  assert.ok(riepilogo.startsWith(riepilogoVerifica(verifica)), "il comando e il rapporto devono dare lo stesso riepilogo");
  assert.equal(poc.sintetici[0]?.resume, false);
});

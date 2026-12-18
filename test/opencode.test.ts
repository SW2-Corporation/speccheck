import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { COMANDO_CONTROLLO_INGRESSI, controllaIngressi } from "../src/controllo-ingressi.ts";
import { COMANDO_ULTIMA_VERIFICA, testoUltimaVerifica } from "../src/ultima-verifica.ts";
import { leggiVerifiche, registraVerifica } from "../src/verifiche.ts";

// Il «Controllo del plugin di prova» del README eseguito da un test: OpenCode 2.3.2, quello installato da npm ci,
// avviato davvero come server nella radice del repository. Il server sceglie una porta libera e stampa indirizzo e
// password; OpenCode carica i plugin alla prima richiesta, quindi l'elenco si chiede finché il plugin compare.
const BINARIO = fileURLToPath(new URL("../node_modules/@opencode/cli/bin/opencode.exe", import.meta.url));
const RADICE = fileURLToPath(new URL("..", import.meta.url));
const ATTESA_MS = 60_000;
// Su Windows quasi tutto il tempo del test è npm ci dentro installa.sh: sulla CI da 110 s a circa 275 s
// (cadute del 2026-12-10 dopo 210 s e 283 s in tutto, con OpenCode pronto in meno di 10 s).
const INSTALLAZIONE_MS = 300_000;
// bash vuole i percorsi con «/» anche su Windows
const unix = (percorso: string): string => percorso.replaceAll("\\", "/");

interface Accesso {
  readonly indirizzo: string;
  readonly password: string;
}

// Solo i campi della risposta di GET /api/plugin che il test legge.
interface PluginCaricato {
  readonly id: string;
  readonly source: { readonly type: string; readonly path?: string };
  readonly state: { readonly status: string };
}

function avvio(server: ChildProcess): Promise<Accesso> {
  return new Promise((risolvi, rifiuta) => {
    let uscita = "";
    const limite = setTimeout(() => rifiuta(new Error(`il server non si è avviato in ${ATTESA_MS / 1000} s:\n${uscita}`)), ATTESA_MS);
    const leggi = (parte: Buffer): void => {
      uscita += parte.toString();
      const indirizzo = /server listening on (\S+)/.exec(uscita)?.[1];
      const password = /server password (\S+)/.exec(uscita)?.[1];
      if (indirizzo && password) {
        clearTimeout(limite);
        risolvi({ indirizzo, password });
      }
    };
    server.stdout?.on("data", leggi);
    server.stderr?.on("data", leggi);
    server.on("exit", (codice) => {
      clearTimeout(limite);
      rifiuta(new Error(`il server è uscito con codice ${codice}:\n${uscita}`));
    });
  });
}

const secondi = (inizio: number): number => Math.round((Date.now() - inizio) / 1000);

// installa.sh senza bloccare il ciclo degli eventi, così i limiti del test scattano in tempo e dicono la fase.
function installa(progetto: string): Promise<void> {
  return new Promise((risolvi, rifiuta) => {
    const inizio = Date.now();
    const script = spawn("bash", [unix(join(RADICE, "installa.sh")), unix(progetto)], { stdio: ["ignore", "ignore", "pipe"] });
    let errori = "";
    script.stderr?.on("data", (parte: Buffer) => (errori += parte.toString()));
    const limite = setTimeout(() => {
      script.kill();
      rifiuta(new Error(`installa.sh non è finito in ${INSTALLAZIONE_MS / 1000} s:\n${errori}`));
    }, INSTALLAZIONE_MS);
    script.on("error", (errore) => {
      clearTimeout(limite);
      rifiuta(errore);
    });
    script.on("exit", (codice) => {
      clearTimeout(limite);
      if (codice === 0) risolvi();
      else rifiuta(new Error(`installa.sh è uscito con codice ${codice} dopo ${secondi(inizio)} s:\n${errori}`));
    });
  });
}

// Il server chiede l'autenticazione HTTP Basic con l'utente opencode e la password che stampa all'avvio.
function chiedi({ indirizzo, password }: Accesso, metodo: string, percorso: string, corpo?: unknown): Promise<Response> {
  return fetch(`${indirizzo}${percorso}`, {
    method: metodo,
    headers: { authorization: `Basic ${Buffer.from(`opencode:${password}`).toString("base64")}`, "content-type": "application/json" },
    body: corpo === undefined ? null : JSON.stringify(corpo),
  });
}

async function attendiPlugin(accesso: Accesso, id: string): Promise<PluginCaricato | undefined> {
  const fine = Date.now() + ATTESA_MS;
  while (Date.now() < fine) {
    const risposta = await chiedi(accesso, "GET", "/api/plugin");
    assert.equal(risposta.status, 200);
    const { data } = (await risposta.json()) as { readonly data: readonly PluginCaricato[] };
    const plugin = data.find((p) => p.id === id);
    if (plugin) return plugin;
    await new Promise((attendi) => setTimeout(attendi, 500));
  }
  return undefined;
}

test("RV-17 OpenCode 2.3.2 avviato davvero carica il plugin speccheck del repository", { timeout: 2 * ATTESA_MS + 10_000 }, async () => {
  const server = spawn(BINARIO, ["serve", "--hostname", "127.0.0.1", "--port", "0"], {
    cwd: RADICE,
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    const plugin = await attendiPlugin(await avvio(server), "speccheck");
    assert.ok(plugin, "OpenCode non ha caricato il plugin speccheck");
    assert.equal(plugin.state.status, "active");
    assert.equal(plugin.source.type, "local");
    assert.equal(plugin.source.path, join(RADICE, ".opencode", "plugins", "speccheck"));
  } finally {
    server.kill();
  }
});

// Passo 2 di speccheck#10: il plugin installato da installa.sh in un progetto fuori dal repository, dove
// @opencode/plugin lo fornisce solo OpenCode, risulta attivo. Su macOS il job verifica-macos lo esegue con bash 3.2.
test("RF-1, RV-6, RV-17: il plugin installato da installa.sh in un progetto risulta attivo in OpenCode 2.3.2", { timeout: INSTALLAZIONE_MS + 2 * ATTESA_MS + 10_000 }, async () => {
  // percorso reale: su macOS la cartella temporanea sta sotto /var, un collegamento a /private/var
  const progetto = realpathSync(mkdtempSync(join(tmpdir(), ".prova-plugin-installato-")));
  let server: ChildProcess | undefined;
  try {
    await installa(progetto);
    const inizio = Date.now();
    server = spawn(BINARIO, ["serve", "--hostname", "127.0.0.1", "--port", "0"], {
      cwd: progetto,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const plugin = await attendiPlugin(await avvio(server), "speccheck");
    assert.ok(plugin, `OpenCode non ha caricato il plugin speccheck installato dopo ${secondi(inizio)} s dall'avvio`);
    assert.equal(plugin.state.status, "active");
    assert.equal(plugin.source.type, "local");
    assert.equal(plugin.source.path, join(progetto, ".opencode", "plugins", "speccheck"));
  } finally {
    // su Windows la cartella si cancella solo dopo l'uscita del server, che ci gira dentro
    if (server && server.exitCode === null && server.kill()) await once(server, "exit");
    rmSync(progetto, { recursive: true, force: true });
  }
});

// Solo i campi delle risposte che il test legge.
interface Sessione {
  readonly id: string;
  readonly tokens: { readonly input: number; readonly output: number };
}
interface VoceInbox {
  readonly type: string;
  readonly payload: { readonly text?: string };
}

async function dati<T>(risposta: Promise<Response>): Promise<T> {
  const r = await risposta;
  assert.equal(r.status, 200, await r.clone().text());
  return ((await r.json()) as { readonly data: T }).data;
}

/** Voci della inbox della sessione, chieste finché sono almeno `quante` o finisce l'attesa. */
async function attendiInbox(accesso: Accesso, sessione: string, quante: number): Promise<readonly VoceInbox[]> {
  const fine = Date.now() + ATTESA_MS;
  let inbox: readonly VoceInbox[] = [];
  while (inbox.length < quante && Date.now() < fine) {
    inbox = await dati<VoceInbox[]>(chiedi(accesso, "GET", `/api/session/${sessione}/inbox`));
    if (inbox.length < quante) await new Promise((attendi) => setTimeout(attendi, 250));
  }
  return inbox;
}

/** Con resume true OpenCode avvierebbe il modello: la sessione diventerebbe attiva, con messaggi e token. */
async function controllaModelloNonAvviato(accesso: Accesso, sessione: string): Promise<void> {
  await new Promise((attendi) => setTimeout(attendi, 2_000));
  const attive = await dati<Record<string, unknown>>(chiedi(accesso, "GET", "/api/session/active"));
  assert.equal(sessione in attive, false, "la sessione ha avviato il modello");
  assert.deepEqual(await dati<unknown[]>(chiedi(accesso, "GET", `/api/session/${sessione}/message`)), []);
  const dopo = await dati<Sessione>(chiedi(accesso, "GET", `/api/session/${sessione}`));
  assert.deepEqual([dopo.tokens.input, dopo.tokens.output], [0, 0]);
}

/** Progetto con un change aperto con una discrepanza alta nell'ultima verifica e, dopo, la verifica di un altro change. */
async function preparaProgetto(progetto: string): Promise<void> {
  const configurazione = { casiDUso: { percorsi: ["casi-d-uso"] }, openspec: { percorsi: ["openspec"] }, codice: { percorsi: ["src"] } };
  writeFileSync(join(progetto, "speccheck.json"), JSON.stringify(configurazione));
  for (const cartella of ["casi-d-uso", "src", "openspec/changes/svuota-lista", "openspec/changes/condividi-lista"]) {
    mkdirSync(join(progetto, cartella), { recursive: true });
  }
  writeFileSync(join(progetto, "openspec/changes/svuota-lista/proposal.md"), "# Proposta\n");
  writeFileSync(join(progetto, "openspec/changes/condividi-lista/proposal.md"), "# Proposta\n");
  writeFileSync(join(progetto, "src/lista.ts"), "export {};\n");
  const esito = { id: "UC1", motivazione: "giudizio di prova" };
  await registraVerifica(progetto, {
    data: "2026-12-10T08:00:00Z",
    tipo: "change",
    ambito: "svuota-lista",
    esiti: [{ ...esito, esito: "non coperto" }],
    discrepanze: [{ tipo: "caso d'uso non trovato nella proposta", gravita: "alta", descrizione: "UC1" }],
    avvisi: [],
  });
  await registraVerifica(progetto, {
    data: "2026-12-10T09:00:00Z",
    tipo: "change",
    ambito: "condividi-lista",
    esiti: [{ ...esito, esito: "coperto" }],
    discrepanze: [],
    avvisi: [],
  });
}

// Decisione 04, «Codice e test per comando e blocco»: OpenCode avviato come server, senza chiedere niente al modello.
// OpenCode 2.3.2 chiede il permesso delle scritture (write e patch) con l'azione edit e le risorse relative alla
// cartella aperta, separate da «/»: permission.create fa la stessa richiesta senza passare da un tool.
test("RV-35, RV-36: in OpenCode 2.3.2 il blocco rifiuta la scrittura del codice e il comando non avvia il modello", { timeout: INSTALLAZIONE_MS + 3 * ATTESA_MS }, async () => {
  const progetto = realpathSync(mkdtempSync(join(tmpdir(), ".prova-comando-blocco-")));
  let server: ChildProcess | undefined;
  try {
    await installa(progetto);
    await preparaProgetto(progetto);
    server = spawn(BINARIO, ["serve", "--hostname", "127.0.0.1", "--port", "0"], { cwd: progetto, stdio: ["ignore", "pipe", "pipe"] });
    const accesso = await avvio(server);
    assert.ok(await attendiPlugin(accesso, "speccheck"), "OpenCode non ha caricato il plugin speccheck installato");
    const sessione = await dati<Sessione>(chiedi(accesso, "POST", "/api/session", {}));
    const permesso = (risorsa: string): Promise<{ readonly effect: string }> =>
      dati(chiedi(accesso, "POST", `/api/session/${sessione.id}/permission`, { action: "edit", resources: [risorsa] }));

    assert.equal((await permesso("src/lista.ts")).effect, "deny");
    assert.notEqual((await permesso("openspec/changes/svuota-lista/proposal.md")).effect, "deny");

    for (const testo of ["", "svuota-lista"]) {
      const comando = await chiedi(accesso, "POST", `/api/session/${sessione.id}/command`, { name: COMANDO_ULTIMA_VERIFICA, text: testo });
      assert.equal(comando.status, 204, await comando.text());
    }
    const inbox = await attendiInbox(accesso, sessione.id, 2);
    const verifiche = await leggiVerifiche(progetto);
    assert.deepEqual(
      inbox.map((voce) => [voce.type, voce.payload.text]),
      [
        ["synthetic", testoUltimaVerifica(verifiche)],
        ["synthetic", testoUltimaVerifica(verifiche, "svuota-lista")],
      ],
    );

    await controllaModelloNonAvviato(accesso, sessione.id);
  } finally {
    // su Windows la cartella si cancella solo dopo l'uscita del server, che ci gira dentro
    if (server && server.exitCode === null && server.kill()) await once(server, "exit");
    rmSync(progetto, { recursive: true, force: true });
  }
});

// Decisione 05, «Conseguenze»: il comando del Controllo degli ingressi provato con OpenCode avviato come server senza
// modello, come /speccheck-ultima-verifica, sul progetto di prova cinema installato con installa.sh.
test("RF-15, RF-16, RV-3: in OpenCode 2.3.2 il comando /speccheck-controllo-ingressi mostra il riepilogo e non avvia il modello", { timeout: INSTALLAZIONE_MS + 3 * ATTESA_MS }, async () => {
  const progetto = realpathSync(mkdtempSync(join(tmpdir(), ".prova-controllo-ingressi-")));
  let server: ChildProcess | undefined;
  try {
    await installa(progetto);
    cpSync(join(RADICE, "esempi", "progetto-cinema"), progetto, { recursive: true });
    server = spawn(BINARIO, ["serve", "--hostname", "127.0.0.1", "--port", "0"], { cwd: progetto, stdio: ["ignore", "pipe", "pipe"] });
    const accesso = await avvio(server);
    assert.ok(await attendiPlugin(accesso, "speccheck"), "OpenCode non ha caricato il plugin speccheck installato");
    const sessione = await dati<Sessione>(chiedi(accesso, "POST", "/api/session", {}));

    const comando = await chiedi(accesso, "POST", `/api/session/${sessione.id}/command`, { name: COMANDO_CONTROLLO_INGRESSI, text: "" });
    assert.equal(comando.status, 204, await comando.text());
    const inbox = await attendiInbox(accesso, sessione.id, 1);
    const riepilogo = await controllaIngressi(progetto);
    assert.match(riepilogo, /^Controllo degli ingressi: [1-9]\d* casi d'uso, [1-9]\d* requisiti, [1-9]\d* change/);
    assert.deepEqual(inbox.map((voce) => [voce.type, voce.payload.text]), [["synthetic", riepilogo]]);

    await controllaModelloNonAvviato(accesso, sessione.id);
  } finally {
    // su Windows la cartella si cancella solo dopo l'uscita del server, che ci gira dentro
    if (server && server.exitCode === null && server.kill()) await once(server, "exit");
    rmSync(progetto, { recursive: true, force: true });
  }
});

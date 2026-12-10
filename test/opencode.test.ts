import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Il «Controllo del plugin di prova» del README eseguito da un test: OpenCode 2.3.2, quello installato da npm ci,
// avviato davvero come server nella radice del repository. Il server sceglie una porta libera e stampa indirizzo e
// password; OpenCode carica i plugin alla prima richiesta, quindi l'elenco si chiede finché il plugin compare.
const BINARIO = fileURLToPath(new URL("../node_modules/@opencode/cli/bin/opencode.exe", import.meta.url));
const RADICE = fileURLToPath(new URL("..", import.meta.url));
const ATTESA_MS = 60_000;
// Su Windows quasi tutto il tempo del test è npm ci dentro installa.sh: sulla CI da 110 s a circa 275 s
// (cadute del 2026-12-10 dopo 210 s e 283 s in tutto, con OpenCode pronto in meno di 10 s).
const INSTALLAZIONE_MS = 300_000;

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
  const unix = (percorso: string): string => percorso.replaceAll("\\", "/");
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

async function attendiPlugin({ indirizzo, password }: Accesso, id: string): Promise<PluginCaricato | undefined> {
  // Il server chiede l'autenticazione HTTP Basic con l'utente opencode e la password che stampa all'avvio.
  const autorizzazione = `Basic ${Buffer.from(`opencode:${password}`).toString("base64")}`;
  const fine = Date.now() + ATTESA_MS;
  while (Date.now() < fine) {
    const risposta = await fetch(`${indirizzo}/api/plugin`, { headers: { authorization: autorizzazione } });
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

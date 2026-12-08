import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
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
    const limite = setTimeout(() => rifiuta(new Error(`il server non si è avviato:\n${uscita}`)), ATTESA_MS);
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

// Ferma il server e aspetta che esca: su Windows la cartella di prova si cancella solo dopo.
async function ferma(server: ChildProcess): Promise<void> {
  if (server.exitCode !== null || server.signalCode !== null) return;
  const uscito = new Promise((risolvi) => server.once("exit", risolvi));
  server.kill();
  await uscito;
}

test("RF-1, RV-6: dopo installa.sh, OpenCode 2.3.2 avviato nella cartella del progetto carica il plugin installato", { timeout: 2 * ATTESA_MS + 30_000 }, async () => {
  // Cartella fuori dal repository: OpenCode deve trovare solo il plugin installato, non quello del repository.
  const progetto = realpathSync.native(mkdtempSync(join(tmpdir(), ".prova-opencode-installato-")));
  try {
    // Su Windows il bash di Git vuole i percorsi con le barre in avanti.
    const unix = (percorso: string): string => percorso.replaceAll("\\", "/");
    const installazione = spawnSync("bash", [unix(join(RADICE, "installa.sh")), unix(progetto)], { encoding: "utf8" });
    assert.equal(installazione.status, 0, installazione.stderr);
    const server = spawn(BINARIO, ["serve", "--hostname", "127.0.0.1", "--port", "0"], {
      cwd: progetto,
      stdio: ["ignore", "pipe", "pipe"],
    });
    try {
      const plugin = await attendiPlugin(await avvio(server), "speccheck");
      assert.ok(plugin, "OpenCode non ha caricato il plugin speccheck installato");
      assert.equal(plugin.state.status, "active");
      assert.equal(plugin.source.type, "local");
      assert.equal(plugin.source.path, join(progetto, ".opencode", "plugins", "speccheck"));
    } finally {
      await ferma(server);
    }
  } finally {
    rmSync(progetto, { recursive: true, force: true });
  }
});

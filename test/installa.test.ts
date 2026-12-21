import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { COMANDO_ULTIMA_VERIFICA } from "../src/ultima-verifica.ts";
import { COMANDO_CONTROLLO_INGRESSI } from "../src/controllo-ingressi.ts";

const RADICE = fileURLToPath(new URL("..", import.meta.url));
const SCRIPT = path.join(RADICE, "installa.sh");
const VERSIONE: string = JSON.parse(readFileSync(path.join(RADICE, "package.json"), "utf8")).version;

// Su Windows i test girano con il bash di Git, che vuole i percorsi con le barre in avanti.
const unix = (percorso: string): string => percorso.replaceAll("\\", "/");

function installa(...argomenti: string[]): { codice: number | null; uscita: string; errori: string } {
  return installaCon(SCRIPT, ...argomenti);
}

function installaCon(script: string, ...argomenti: string[]): { codice: number | null; uscita: string; errori: string } {
  const esito = spawnSync("bash", [unix(script), ...argomenti.map(unix)], { encoding: "utf8" });
  return { codice: esito.status, uscita: esito.stdout, errori: esito.stderr };
}

function cartellaTemporanea(base = tmpdir()): string {
  return mkdtempSync(path.join(base, ".prova-installazione-"));
}

function scrivi(radice: string, relativo: string, contenuto: string): void {
  mkdirSync(path.dirname(path.join(radice, relativo)), { recursive: true });
  writeFileSync(path.join(radice, relativo), contenuto);
}

// package.json e package-lock.json minimi e coerenti, senza dipendenze: npm ci riesce senza la rete.
function scriviPacchetto(radice: string, versione: string): void {
  scrivi(radice, "package.json", JSON.stringify({ name: "speccheck", version: versione }, null, 2));
  scrivi(radice, "package-lock.json", JSON.stringify({
    name: "speccheck", version: versione, lockfileVersion: 3, requires: true,
    packages: { "": { name: "speccheck", version: versione } },
  }, null, 2));
}

// Percorso relativo e contenuto di ogni file del progetto che non è di SpecCheck.
function fileNonDiSpecCheck(radice: string): Map<string, string> {
  const file = new Map<string, string>();
  for (const voce of readdirSync(radice, { recursive: true, withFileTypes: true })) {
    if (!voce.isFile()) continue;
    const relativo = unix(path.relative(radice, path.join(voce.parentPath, voce.name)));
    if (/^\.opencode\/(speccheck\/|plugins\/speccheck\/|skills\/speccheck|commands\/speccheck)/.test(relativo)) continue;
    file.set(relativo, readFileSync(path.join(radice, relativo), "utf8"));
  }
  return file;
}

test("RF-1, RV-6: lo script bash installa con una sola esecuzione la logica e il plugin, che si carica", async () => {
  // Il progetto sta nel repository, così il plugin installato trova @opencode/plugin come lo trova in OpenCode.
  const progetto = cartellaTemporanea(path.join(RADICE, "test"));
  try {
    const esito = installa(progetto);
    assert.equal(esito.codice, 0, esito.errori);
    for (const relativo of [".opencode/plugins/speccheck/index.ts", ".opencode/speccheck/plugin.ts", ".opencode/speccheck/stato.ts"]) {
      assert.ok(existsSync(path.join(progetto, relativo)), `manca ${relativo}`);
    }
    const { default: plugin } = await import(pathToFileURL(path.join(progetto, ".opencode/plugins/speccheck/index.ts")).href);
    assert.equal(plugin.id, "speccheck");
  } finally {
    rmSync(progetto, { recursive: true, force: true });
  }
});

test("RF-5: a installazione riuscita lo script mostra la versione e i comandi disponibili", () => {
  const progetto = cartellaTemporanea();
  try {
    const esito = installa(progetto);
    assert.equal(esito.codice, 0, esito.errori);
    const righe = esito.uscita.trim().split("\n");
    // il bash di Git su Windows scrive la cartella come /c/..., quindi si controllano inizio e fine della riga
    const intestazione = righe[0] ?? "";
    assert.ok(intestazione.startsWith(`SpecCheck ${VERSIONE} installato in /`), intestazione);
    assert.ok(intestazione.endsWith(`${path.basename(progetto)}/.opencode`), intestazione);
    // le skill e i comandi attesi sono quelli del repository in quel momento
    const nomi = (cartella: string, filtro: RegExp): string[] =>
      existsSync(path.join(RADICE, ".opencode", cartella))
        ? readdirSync(path.join(RADICE, ".opencode", cartella)).filter((nome) => filtro.test(nome)).sort()
        : [];
    // con i comandi che registra il plugin (RV-35, decisione 05), che non hanno un file in .opencode/commands/
    const comandi = [...new Set([...nomi("commands", /^speccheck.*\.md$/).map((nome) => `/${nome.slice(0, -3)}`), `/${COMANDO_ULTIMA_VERIFICA}`, `/${COMANDO_CONTROLLO_INGRESSI}`])].sort();
    const skill = nomi("skills", /^speccheck/);
    assert.equal(righe[1], `Comandi di SpecCheck in OpenCode: ${comandi.join(", ") || "nessuno"}`);
    assert.equal(righe[2], `Skill: ${skill.join(", ") || "nessuna"}`);
    assert.match(righe[3] ?? "", /^Tool: (.+, )?speccheck_stato(, .+)?$/);
  } finally {
    rmSync(progetto, { recursive: true, force: true });
  }
});

test("RF-1, RF-5: lo script installa ed elenca le skill e i comandi di SpecCheck, non gli altri", () => {
  const sorgente = cartellaTemporanea();
  const progetto = cartellaTemporanea();
  try {
    cpSync(SCRIPT, path.join(sorgente, "installa.sh"));
    scriviPacchetto(sorgente, "9.9.9");
    scrivi(sorgente, "src/finto.ts", 'export const strumento = { name: "speccheck_finto" };\n');
    scrivi(sorgente, ".opencode/skills/speccheck-prova/SKILL.md", "skill di SpecCheck\n");
    scrivi(sorgente, ".opencode/skills/altra/SKILL.md", "skill di un altro\n");
    scrivi(sorgente, ".opencode/commands/speccheck-riepilogo.md", "comando di SpecCheck\n");
    scrivi(sorgente, ".opencode/commands/altro.md", "comando di un altro\n");

    const esito = installaCon(path.join(sorgente, "installa.sh"), progetto);
    assert.equal(esito.codice, 0, esito.errori);
    assert.deepEqual(esito.uscita.trim().split("\n").slice(1), [
      "Comandi di SpecCheck in OpenCode: /speccheck-riepilogo",
      "Skill: speccheck-prova",
      "Tool: speccheck_finto",
    ]);
    assert.match(esito.uscita, /^SpecCheck 9\.9\.9 installato in /);
    assert.equal(readFileSync(path.join(progetto, ".opencode/skills/speccheck-prova/SKILL.md"), "utf8"), "skill di SpecCheck\n");
    assert.ok(existsSync(path.join(progetto, ".opencode/commands/speccheck-riepilogo.md")));
    assert.ok(!existsSync(path.join(progetto, ".opencode/skills/altra")));
    assert.ok(!existsSync(path.join(progetto, ".opencode/commands/altro.md")));
  } finally {
    rmSync(sorgente, { recursive: true, force: true });
    rmSync(progetto, { recursive: true, force: true });
  }
});

test("RF-5: l'elenco dei comandi comprende quelli registrati dal plugin, una volta sola e in ordine", () => {
  const sorgente = cartellaTemporanea();
  const progetto = cartellaTemporanea();
  try {
    cpSync(SCRIPT, path.join(sorgente, "installa.sh"));
    scriviPacchetto(sorgente, "9.9.9");
    scrivi(sorgente, "src/comandi.ts", [
      'export const COMANDO_ZETA = "speccheck-zeta";',
      'export const COMANDO_DOPPIO = "speccheck-doppio";',
      'export const COMANDO_ALTRUI = "altro-comando";',
      'export const ETICHETTA = "speccheck-non-comando";',
      "",
    ].join("\n"));
    scrivi(sorgente, ".opencode/commands/speccheck-doppio.md", "comando con file e costante\n");
    scrivi(sorgente, ".opencode/commands/speccheck-alfa.md", "comando con il solo file\n");

    const esito = installaCon(path.join(sorgente, "installa.sh"), progetto);
    assert.equal(esito.codice, 0, esito.errori);
    assert.equal(esito.uscita.trim().split("\n")[1], "Comandi di SpecCheck in OpenCode: /speccheck-alfa, /speccheck-doppio, /speccheck-zeta");
  } finally {
    rmSync(sorgente, { recursive: true, force: true });
    rmSync(progetto, { recursive: true, force: true });
  }
});

test("RV-9: rieseguito, lo script sostituisce solo i file di SpecCheck e lascia intatti gli altri file del progetto", () => {
  const progetto = cartellaTemporanea();
  try {
    scrivi(progetto, "casi-d-uso/UC1-aggiungere-prodotto.md", "# UC1 Aggiungere un prodotto\n");
    scrivi(progetto, "openspec/specs/lista/spec.md", "## Requirements\n");
    scrivi(progetto, "src/lista.ts", "export const lista: string[] = [];\n");
    scrivi(progetto, "opencode.json", "{}\n");
    scrivi(progetto, ".opencode/plugins/altro/index.ts", "export default {};\n");
    scrivi(progetto, ".opencode/skills/mia/SKILL.md", "skill del progetto\n");
    scrivi(progetto, ".opencode/speccheck/vecchio.ts", "// di un'installazione precedente\n");
    scrivi(progetto, ".opencode/skills/speccheck-vecchia/SKILL.md", "skill tolta da SpecCheck\n");
    const prima = fileNonDiSpecCheck(progetto);

    for (let volta = 1; volta <= 2; volta++) {
      const esito = installa(progetto);
      assert.equal(esito.codice, 0, esito.errori);
    }

    assert.deepEqual(fileNonDiSpecCheck(progetto), prima);
    assert.ok(!existsSync(path.join(progetto, ".opencode/speccheck/vecchio.ts")));
    assert.ok(!existsSync(path.join(progetto, ".opencode/skills/speccheck-vecchia")));
    assert.ok(existsSync(path.join(progetto, ".opencode/speccheck/plugin.ts")));
  } finally {
    rmSync(progetto, { recursive: true, force: true });
  }
});

test("RF-1: lo script si ferma senza la cartella del progetto, con una cartella inesistente e sul proprio repository", () => {
  const senza = installa();
  assert.equal(senza.codice, 2);
  assert.match(senza.errori, /^Uso: /);

  const assente = path.join(tmpdir(), "speccheck-cartella-che-non-esiste");
  const inesistente = installa(assente);
  assert.equal(inesistente.codice, 1);
  assert.match(inesistente.errori, /non esiste/);

  const stesso = installa(RADICE);
  assert.equal(stesso.codice, 1);
  assert.match(stesso.errori, /è il repository di SpecCheck/);
  assert.ok(!existsSync(path.join(RADICE, ".opencode", "speccheck")));
});

test("RF-1: lo script copia package.json e package-lock.json e installa le dipendenze a runtime, nascoste a git", () => {
  const progetto = cartellaTemporanea();
  try {
    const esito = installa(progetto);
    assert.equal(esito.codice, 0, esito.errori);
    const installati = path.join(progetto, ".opencode", "speccheck");
    for (const nome of ["package.json", "package-lock.json"]) {
      assert.equal(readFileSync(path.join(installati, nome), "utf8"), readFileSync(path.join(RADICE, nome), "utf8"), nome);
    }
    assert.equal(readFileSync(path.join(installati, ".gitignore"), "utf8"), "node_modules/\n");
  } finally {
    rmSync(progetto, { recursive: true, force: true });
  }
});

// Sorgente di SpecCheck in cui npm ci non riesce: una dipendenza dichiarata in package.json e assente da
// package-lock.json, che npm ci rifiuta senza la rete.
function sorgenteConNpmCiCheFallisce(): string {
  const sorgente = cartellaTemporanea();
  cpSync(SCRIPT, path.join(sorgente, "installa.sh"));
  scriviPacchetto(sorgente, "9.9.9");
  scrivi(sorgente, "package.json", JSON.stringify({ name: "speccheck", version: "9.9.9", dependencies: { "pacchetto-assente": "1.0.0" } }));
  scrivi(sorgente, "src/finto.ts", "export const finto = 1;\n");
  return sorgente;
}

// Nomi in .opencode/ delle cartelle temporanee dello script, che non devono restare dopo l'esecuzione.
function temporaneeRimaste(progetto: string): string[] {
  const opencode = path.join(progetto, ".opencode");
  return existsSync(opencode) ? readdirSync(opencode).filter((nome) => nome.startsWith(".speccheck-nuovo.")) : [];
}

test("RF-1: se npm ci non riesce, lo script si ferma con errore e non crea .opencode/", () => {
  const sorgente = sorgenteConNpmCiCheFallisce();
  const progetto = cartellaTemporanea();
  try {
    const esito = installaCon(path.join(sorgente, "installa.sh"), progetto);
    assert.equal(esito.codice, 1);
    assert.match(esito.errori, /Installazione delle dipendenze non riuscita/);
    assert.doesNotMatch(esito.uscita, /installato in/);
    assert.ok(!existsSync(path.join(progetto, ".opencode")), ".opencode/ creata dallo script e lasciata");
  } finally {
    rmSync(sorgente, { recursive: true, force: true });
    rmSync(progetto, { recursive: true, force: true });
  }
});

test("RF-1, RV-9: se npm ci non riesce, l'installazione precedente resta intatta e non restano cartelle temporanee", () => {
  const sorgente = sorgenteConNpmCiCheFallisce();
  const progetto = cartellaTemporanea();
  try {
    scrivi(progetto, ".opencode/speccheck/plugin.ts", "// installazione precedente\n");
    scrivi(progetto, ".opencode/plugins/speccheck/index.ts", "// punto d'ingresso precedente\n");
    scrivi(progetto, ".opencode/skills/speccheck-confronto/SKILL.md", "skill precedente\n");
    scrivi(progetto, ".opencode/commands/speccheck-prova.md", "comando precedente\n");
    const prima = readdirSync(progetto, { recursive: true }).map(String).sort();

    const esito = installaCon(path.join(sorgente, "installa.sh"), progetto);
    assert.equal(esito.codice, 1);
    assert.match(esito.errori, /resta com'era/);
    assert.deepEqual(readdirSync(progetto, { recursive: true }).map(String).sort(), prima);
    assert.equal(readFileSync(path.join(progetto, ".opencode/speccheck/plugin.ts"), "utf8"), "// installazione precedente\n");
    assert.equal(readFileSync(path.join(progetto, ".opencode/plugins/speccheck/index.ts"), "utf8"), "// punto d'ingresso precedente\n");
    assert.deepEqual(temporaneeRimaste(progetto), []);
  } finally {
    rmSync(sorgente, { recursive: true, force: true });
    rmSync(progetto, { recursive: true, force: true });
  }
});

test("RF-1: a installazione riuscita non restano cartelle temporanee in .opencode/", () => {
  const progetto = cartellaTemporanea();
  try {
    const esito = installa(progetto);
    assert.equal(esito.codice, 0, esito.errori);
    assert.deepEqual(temporaneeRimaste(progetto), []);
  } finally {
    rmSync(progetto, { recursive: true, force: true });
  }
});

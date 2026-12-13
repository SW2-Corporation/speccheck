import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Casi limite dello script di installazione: percorsi del progetto e argomenti sbagliati. Ogni test usa una copia
// dello script con un package.json senza dipendenze, così npm ci riesce senza la rete e non tocca il repository.

const SCRIPT = fileURLToPath(new URL("../installa.sh", import.meta.url));

// Su Windows i test girano con il bash di Git, che vuole i percorsi con le barre in avanti.
const unix = (percorso: string): string => percorso.replaceAll("\\", "/");

function scrivi(radice: string, relativo: string, contenuto: string): void {
  mkdirSync(path.dirname(path.join(radice, relativo)), { recursive: true });
  writeFileSync(path.join(radice, relativo), contenuto);
}

/** Copia dello script con una logica finta e package.json e package-lock.json minimi e coerenti. */
function sorgenteMinima(): string {
  const sorgente = mkdtempSync(path.join(tmpdir(), ".prova-installazione-"));
  cpSync(SCRIPT, path.join(sorgente, "installa.sh"));
  scrivi(sorgente, "src/plugin.ts", "export default { id: \"speccheck\" };\n");
  scrivi(sorgente, "package.json", JSON.stringify({ name: "speccheck", version: "1.2.3" }));
  scrivi(sorgente, "package-lock.json", JSON.stringify({
    name: "speccheck", version: "1.2.3", lockfileVersion: 3, requires: true,
    packages: { "": { name: "speccheck", version: "1.2.3" } },
  }));
  return sorgente;
}

function installa(sorgente: string, argomenti: string[], cwd?: string) {
  const esito = spawnSync("bash", [unix(path.join(sorgente, "installa.sh")), ...argomenti.map(unix)], { encoding: "utf8", cwd });
  return { codice: esito.status, uscita: esito.stdout, errori: esito.stderr };
}

function conCartelle(prova: (sorgente: string, base: string) => void): void {
  const sorgente = sorgenteMinima();
  const base = mkdtempSync(path.join(tmpdir(), ".prova-progetto-"));
  try {
    prova(sorgente, base);
  } finally {
    rmSync(sorgente, { recursive: true, force: true });
    rmSync(base, { recursive: true, force: true });
  }
}

test("RF-1: lo script installa in una cartella del progetto con spazi e lettere accentate nel percorso", () => {
  conCartelle((sorgente, base) => {
    const progetto = path.join(base, "progetto di prova è");
    mkdirSync(progetto);
    const esito = installa(sorgente, [progetto]);
    assert.equal(esito.codice, 0, esito.errori);
    assert.ok(existsSync(path.join(progetto, ".opencode/plugins/speccheck/index.ts")));
    assert.ok(existsSync(path.join(progetto, ".opencode/speccheck/plugin.ts")));
    const intestazione = esito.uscita.split("\n")[0] ?? "";
    assert.ok(intestazione.endsWith("progetto di prova è/.opencode"), intestazione);
  });
});

test("RF-1: lo script accetta il percorso del progetto relativo alla cartella da cui si lancia", () => {
  conCartelle((sorgente, base) => {
    mkdirSync(path.join(base, "progetto"));
    const esito = installa(sorgente, ["progetto"], base);
    assert.equal(esito.codice, 0, esito.errori);
    assert.ok(existsSync(path.join(base, "progetto/.opencode/plugins/speccheck/index.ts")));
    assert.ok(!existsSync(path.join(base, ".opencode")), "installato nella cartella di lancio invece che nel progetto");
  });
});

test("RF-1: lo script installa in una cartella del progetto il cui nome comincia con un trattino", () => {
  conCartelle((sorgente, base) => {
    mkdirSync(path.join(base, "-progetto"));
    const esito = installa(sorgente, ["-progetto"], base);
    assert.equal(esito.codice, 0, esito.errori);
    assert.ok(existsSync(path.join(base, "-progetto/.opencode/plugins/speccheck/index.ts")));
    assert.ok((esito.uscita.split("\n")[0] ?? "").endsWith("-progetto/.opencode"), esito.uscita);
  });
});

test("RF-1: lo script si ferma se il percorso del progetto è un file, senza scrivere niente", () => {
  conCartelle((sorgente, base) => {
    const file = path.join(base, "progetto.txt");
    writeFileSync(file, "non è una cartella\n");
    const esito = installa(sorgente, [file]);
    assert.equal(esito.codice, 1);
    assert.match(esito.errori, /progetto\.txt non è una cartella: indica la cartella del progetto da verificare\./);
    assert.doesNotMatch(esito.errori, /non esiste/);
    assert.equal(esito.uscita, "");
    assert.ok(!existsSync(path.join(base, ".opencode")));
  });
});

test("RF-1: lo script si ferma se il percorso del progetto non esiste, senza scrivere niente", () => {
  conCartelle((sorgente, base) => {
    const mancante = path.join(base, "manca");
    const esito = installa(sorgente, [mancante]);
    assert.equal(esito.codice, 1);
    assert.match(esito.errori, /La cartella .*manca non esiste\./);
    assert.equal(esito.uscita, "");
    assert.ok(!existsSync(mancante));
    assert.ok(!existsSync(path.join(base, ".opencode")));
  });
});

test("RF-1: lo script si ferma con più di una cartella del progetto e mostra l'uso", () => {
  conCartelle((sorgente, base) => {
    mkdirSync(path.join(base, "uno"));
    mkdirSync(path.join(base, "due"));
    const esito = installa(sorgente, [path.join(base, "uno"), path.join(base, "due")]);
    assert.equal(esito.codice, 2);
    assert.match(esito.errori, /^Uso: /);
    assert.ok(!existsSync(path.join(base, "uno/.opencode")));
    assert.ok(!existsSync(path.join(base, "due/.opencode")));
  });
});

test("RF-1: lo script riconosce il proprio repository anche indicato con un percorso relativo", () => {
  conCartelle((sorgente) => {
    const esito = installa(sorgente, ["."], sorgente);
    assert.equal(esito.codice, 1);
    assert.match(esito.errori, /è il repository di SpecCheck/);
    assert.ok(!existsSync(path.join(sorgente, ".opencode")));
  });
});

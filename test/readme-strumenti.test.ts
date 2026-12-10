import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// La tabella «Strumenti e versioni» del README descrive le dipendenze di package.json: questi test la tengono allineata.
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const pacchetto: Pacchetto = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

// Solo i campi di package.json che i test leggono.
interface Pacchetto {
  readonly engines?: Readonly<Record<string, string>>;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
}

/** Righe della tabella nella sezione «## Strumenti e versioni», senza intestazione: [strumento, uso, versione]. */
function righeDellaTabella(testo: string): string[][] {
  const inizio = testo.indexOf("\n## Strumenti e versioni\n");
  assert.notEqual(inizio, -1, "il README non ha la sezione «Strumenti e versioni»");
  const fine = testo.indexOf("\n## ", inizio + 1);
  return testo
    .slice(inizio, fine === -1 ? undefined : fine)
    .split("\n")
    .filter((riga) => riga.startsWith("| ") && !riga.startsWith("| Strumento "))
    .map((riga) => riga.slice(1, -1).split("|").map((cella) => cella.trim()));
}

/** Problemi della tabella rispetto a package.json: pacchetti mancanti, in più o con un'altra versione, e Node.js. */
function problemiDellaTabella(testo: string, dichiarato: Pacchetto): string[] {
  const attese = { ...dichiarato.dependencies, ...dichiarato.devDependencies };
  const scritte = new Map<string, string>();
  const problemi: string[] = [];
  for (const [strumento = "", , versione = ""] of righeDellaTabella(testo)) {
    if (strumento === "Node.js") {
      // engines fissa la versione maggiore (">=26 <27"): il README la scrive come «26 (LTS)»
      const maggiore = /^>=(\d+) /.exec(dichiarato.engines?.["node"] ?? "")?.[1];
      if (versione.split(" ")[0] !== maggiore) problemi.push(`Node.js: package.json vuole la ${maggiore}, non ${versione}`);
      continue;
    }
    const nome = /`([^`]+)`/.exec(strumento)?.[1];
    if (nome !== undefined) scritte.set(nome, versione);
  }
  for (const [nome, versione] of Object.entries(attese)) {
    if (!scritte.has(nome)) problemi.push(`${nome}: in package.json ma non nella tabella`);
    else if (scritte.get(nome) !== versione) problemi.push(`${nome}: la tabella scrive ${scritte.get(nome)}, package.json ${versione}`);
  }
  for (const nome of scritte.keys()) if (!(nome in attese)) problemi.push(`${nome}: nella tabella ma non in package.json`);
  return problemi;
}

test("la tabella «Strumenti e versioni» del README ha ogni dipendenza di package.json con la sua versione, e Node.js", () => {
  assert.deepEqual(problemiDellaTabella(readme, pacchetto), []);
});

test("una riga mancante, una in più o una versione diversa nella tabella sono problemi", () => {
  const difettoso = readme
    .replace(/^\| Mermaid \(`mermaid`\) .*\n/m, "")
    .replace("| TypeScript (`typescript`) | Linguaggio del plugin, controllo dei tipi | 7.0.2 |", "| TypeScript (`typescript`) | Linguaggio del plugin, controllo dei tipi | 7.0.1 |")
    .replace("| Node.js | Esecuzione di strumenti, test e OpenSpec | 26 (LTS) |", "| Node.js | Esecuzione di strumenti, test e OpenSpec | 24 (LTS) |\n| `leftpad` | prova | 1.0.0 |");
  assert.deepEqual(problemiDellaTabella(difettoso, pacchetto).sort(), [
    "Node.js: package.json vuole la 26, non 24 (LTS)",
    "leftpad: nella tabella ma non in package.json",
    "mermaid: in package.json ma non nella tabella",
    "typescript: la tabella scrive 7.0.1, package.json 7.0.2",
  ]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Norme di Progetto, codifica: ogni dipendenza ha la versione esatta in package.json e in package-lock.json, anche in
// modello-casi-d-uso/, e una dipendenza nuova entra solo dopo che la tabella degli strumenti la riporta. Le tabelle qui
// sotto copiano le righe di quella tabella: se le Norme cambiano una versione, va cambiata anche qui.
const STRUMENTI_RADICE: Readonly<Record<string, string>> = {
  "@opencode/cli": "2.3.2",
  "@opencode/plugin": "2.3.2",
  "@fission-ai/openspec": "2.1.1",
  typescript: "7.0.2",
  "@types/node": "26.6.6",
  mermaid: "12.3.0",
  // prova di speccheck#231 (decisione 06): la tabella delle Norme la riporterà con SW2-Corporation/docs#458
  yaml: "2.9.1",
};
const STRUMENTI_MODELLO: Readonly<Record<string, string>> = {
  mermaid: "12.3.0",
  "@mermaid-js/mermaid-cli": "12.2.0",
};
const VERSIONE_ESATTA = /^\d+\.\d+\.\d+$/;

// Solo i campi di package.json e package-lock.json che i test leggono.
interface Pacchetto {
  readonly name?: string;
  readonly version?: string;
  readonly engines?: Readonly<Record<string, string>>;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
}
interface Blocco extends Pacchetto {
  readonly packages?: Readonly<Record<string, Pacchetto>>;
}

function leggiJson<T>(percorso: string): T {
  return JSON.parse(readFileSync(new URL(percorso, import.meta.url), "utf8"));
}

function dipendenze(pacchetto: Pacchetto): Record<string, string> {
  return { ...pacchetto.dependencies, ...pacchetto.devDependencies };
}

/** Problemi di un package.json rispetto al suo package-lock.json e alla tabella degli strumenti. */
function problemiDelleDipendenze(
  pacchetto: Pacchetto,
  blocco: Blocco,
  tabella: Readonly<Record<string, string>>,
): string[] {
  const problemi: string[] = [];
  const dichiarate = dipendenze(pacchetto);
  for (const [nome, versione] of Object.entries(dichiarate)) {
    if (!VERSIONE_ESATTA.test(versione)) problemi.push(`${nome}: versione non esatta «${versione}»`);
    const risolta = blocco.packages?.[`node_modules/${nome}`]?.version;
    if (risolta !== versione) {
      problemi.push(`${nome}: package-lock.json risolve ${risolta ?? "niente"}, non ${versione}`);
    }
    if (!(nome in tabella)) problemi.push(`${nome}: non è nella tabella degli strumenti delle Norme`);
    else if (tabella[nome] !== versione) {
      problemi.push(`${nome}: la tabella degli strumenti fissa ${tabella[nome]}, non ${versione}`);
    }
  }
  for (const nome of Object.keys(tabella)) {
    if (!(nome in dichiarate)) problemi.push(`${nome}: è nella tabella degli strumenti ma non tra le dipendenze`);
  }
  // la radice di package-lock.json deve dichiarare le stesse dipendenze di package.json, o npm ci le rifiuta
  assert.deepEqual(dipendenze(blocco.packages?.[""] ?? {}), dichiarate, "dipendenze della radice di package-lock.json");
  return problemi;
}

const RADICE = leggiJson<Pacchetto>("../package.json");
const BLOCCO_RADICE = leggiJson<Blocco>("../package-lock.json");
const MODELLO = leggiJson<Pacchetto>("../modello-casi-d-uso/package.json");
const BLOCCO_MODELLO = leggiJson<Blocco>("../modello-casi-d-uso/package-lock.json");

test("le dipendenze del prodotto hanno la versione della tabella degli strumenti, esatta e uguale nel blocco", () => {
  assert.deepEqual(problemiDelleDipendenze(RADICE, BLOCCO_RADICE, STRUMENTI_RADICE), []);
  assert.equal(BLOCCO_RADICE.name, RADICE.name);
  assert.equal(BLOCCO_RADICE.version, RADICE.version);
});

test("le dipendenze di modello-casi-d-uso/ hanno la versione della tabella degli strumenti, esatta e uguale nel blocco", () => {
  assert.deepEqual(problemiDelleDipendenze(MODELLO, BLOCCO_MODELLO, STRUMENTI_MODELLO), []);
});

test("Node.js resta fissato alla 26 e npm rifiuta le altre versioni (engine-strict)", () => {
  assert.equal(RADICE.engines?.node, ">=26 <27");
  assert.equal(BLOCCO_RADICE.packages?.[""]?.engines?.node, ">=26 <27");
  const npmrc = readFileSync(new URL("../.npmrc", import.meta.url), "utf8").split(/\r?\n/).map((riga) => riga.trim());
  assert.ok(npmrc.includes("engine-strict=true"), ".npmrc senza engine-strict=true");
});

test("una versione non esatta, un package-lock.json diverso o una dipendenza fuori dalla tabella sono problemi", () => {
  const pacchetto: Pacchetto = { dependencies: { mermaid: "^12.3.0" }, devDependencies: { leftpad: "1.0.0" } };
  const blocco: Blocco = {
    packages: {
      "": pacchetto,
      "node_modules/mermaid": { version: "12.4.0" },
      "node_modules/leftpad": { version: "1.0.0" },
    },
  };
  assert.deepEqual(problemiDelleDipendenze(pacchetto, blocco, { mermaid: "12.3.0", typescript: "7.0.2" }), [
    "mermaid: versione non esatta «^12.3.0»",
    "mermaid: package-lock.json risolve 12.4.0, non ^12.3.0",
    "mermaid: la tabella degli strumenti fissa 12.3.0, non ^12.3.0",
    "leftpad: non è nella tabella degli strumenti delle Norme",
    "typescript: è nella tabella degli strumenti ma non tra le dipendenze",
  ]);
});

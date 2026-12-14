import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Le sezioni «Installazione» e «Avvio» del README citano la versione di OpenCode e gli script di package.json:
// questi test le tengono allineate.
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const pacchetto: Pacchetto = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

// Solo i campi di package.json che i test leggono.
interface Pacchetto {
  readonly scripts?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
  readonly allowScripts?: Readonly<Record<string, boolean>>;
}

/** Testo della sezione «## <titolo>» fino alla sezione successiva dello stesso livello (sottosezioni comprese). */
function sezione(testo: string, titolo: string): string {
  const inizio = testo.indexOf(`\n## ${titolo}\n`);
  assert.notEqual(inizio, -1, `il README non ha la sezione «${titolo}»`);
  const fine = testo.indexOf("\n## ", inizio + 1);
  return testo.slice(inizio, fine === -1 ? undefined : fine);
}

/** Problemi delle sezioni «Installazione» e «Avvio» rispetto a package.json. */
function problemiInstallazione(testo: string, dichiarato: Pacchetto): string[] {
  const versione = dichiarato.devDependencies?.["@opencode/cli"];
  const script = dichiarato.scripts ?? {};
  const problemi: string[] = [];
  const installazione = sezione(testo, "Installazione");
  const stampata = /deve stampare `opencode v([^`]+)`/.exec(installazione)?.[1];
  if (stampata !== versione) problemi.push(`versione stampata: il README scrive ${stampata}, package.json ${versione}`);
  const approvato = /quello di `([^`]+)` è già approvato/.exec(installazione)?.[1];
  if (approvato !== `@opencode/cli@${versione}`) problemi.push(`script approvato: il README scrive ${approvato}, package.json @opencode/cli@${versione}`);
  else if (dichiarato.allowScripts?.[approvato] !== true) problemi.push(`script approvato: ${approvato} non è in allowScripts`);
  const avvio = sezione(testo, "Avvio");
  const citati = new Set([...avvio.matchAll(/npm run (\w+)/g)].map((m) => m[1] ?? ""));
  for (const nome of citati) if (!(nome in script)) problemi.push(`npm run ${nome}: script non in package.json`);
  if (/con `--standalone`/.test(avvio) && !(script["opencode"] ?? "").includes("--standalone")) {
    problemi.push("npm run opencode: il README dice --standalone, lo script no");
  }
  return problemi;
}

test("RV-17: la versione di OpenCode e gli script citati in «Installazione» e «Avvio» sono quelli di package.json", () => {
  assert.deepEqual(problemiInstallazione(readme, pacchetto), []);
});

test("RV-17: un'altra versione di OpenCode in package.json rende vecchie la versione stampata e lo script approvato", () => {
  const nuovo: Pacchetto = {
    ...pacchetto,
    devDependencies: { ...pacchetto.devDependencies, "@opencode/cli": "2.4.0" },
    allowScripts: { "@opencode/cli@2.4.0": true },
  };
  const versione = pacchetto.devDependencies?.["@opencode/cli"];
  assert.deepEqual(problemiInstallazione(readme, nuovo), [
    `versione stampata: il README scrive ${versione}, package.json 2.4.0`,
    `script approvato: il README scrive @opencode/cli@${versione}, package.json @opencode/cli@2.4.0`,
  ]);
});

test("lo script approvato tolto da allowScripts, uno script mancante e --standalone tolto sono problemi", () => {
  const versione = pacchetto.devDependencies?.["@opencode/cli"] ?? "";
  const { openspec: _tolto, ...altri } = pacchetto.scripts ?? {};
  const difettoso: Pacchetto = { ...pacchetto, allowScripts: {}, scripts: { ...altri, opencode: "opencode" } };
  assert.deepEqual(problemiInstallazione(readme, difettoso), [
    `script approvato: @opencode/cli@${versione} non è in allowScripts`,
    "npm run openspec: script non in package.json",
    "npm run opencode: il README dice --standalone, lo script no",
  ]);
});

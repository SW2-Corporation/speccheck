import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// La sezione «Struttura» del README descrive le cartelle del repository: questi test la tengono allineata ai file.
const radice = fileURLToPath(new URL("..", import.meta.url));
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const tracciati = execFileSync("git", ["ls-files", "-z"], { cwd: radice, encoding: "utf8" }).split("\0").filter(Boolean);

/** Percorsi del blocco della sezione «## Struttura»: una voce rientrata di due spazi sta nella cartella sopra di lei. */
function percorsiDellaStruttura(testo: string): string[] {
  const inizio = testo.indexOf("\n## Struttura\n");
  assert.notEqual(inizio, -1, "il README non ha la sezione «Struttura»");
  const blocco = /```\n([\s\S]*?)\n```/.exec(testo.slice(inizio))?.[1];
  assert.ok(blocco, "la sezione «Struttura» non ha il blocco con l'elenco");
  const cartelle: string[] = [];
  return blocco.split("\n").map((riga) => {
    const livello = (riga.length - riga.trimStart().length) / 2;
    const voce = riga.trim().split(/\s+/)[0] ?? "";
    cartelle.length = livello;
    const percorso = cartelle.join("") + voce;
    if (voce.endsWith("/")) cartelle[livello] = voce;
    return percorso;
  });
}

const percorsi = percorsiDellaStruttura(readme);
const descritto = (cartella: string) => percorsi.some((p) => p === cartella || p.startsWith(cartella));

test("ogni voce della sezione «Struttura» del README esiste nel repository", () => {
  const mancanti = percorsi.filter((p) => !existsSync(new URL(`../${p}`, import.meta.url)));
  assert.deepEqual(mancanti, []);
});

test("ogni cartella della radice del repository è nella sezione «Struttura» del README", () => {
  const cartelle = [...new Set(tracciati.filter((f) => f.includes("/")).map((f) => `${f.split("/")[0]}/`))];
  assert.deepEqual(cartelle.filter((c) => !descritto(c)), []);
});

test("ogni file della radice del repository è nella sezione «Struttura» del README", () => {
  const file = tracciati.filter((f) => !f.includes("/"));
  assert.deepEqual(file.filter((f) => !percorsi.includes(f)), []);
});

test("ogni plugin, skill e progetto di prova è nella sezione «Struttura» del README", () => {
  const cartelle = [
    ...new Set(
      tracciati
        .map((f) => /^(\.opencode\/[^/]+\/[^/]+\/|esempi\/[^/]+\/)/.exec(f)?.[1])
        .filter((c): c is string => c !== undefined),
    ),
  ];
  assert.deepEqual(cartelle.filter((c) => !descritto(c)), []);
});

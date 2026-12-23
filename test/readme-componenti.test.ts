import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// La sottosezione «File per componente» del README dice in quale componente delle decisioni 04 e 05 sta ogni file:
// questi test la tengono allineata ai file di src/ e alla tabella dei componenti della decisione.
const radice = fileURLToPath(new URL("..", import.meta.url));
const leggi = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");

/** Righe della prima tabella dopo il titolo indicato, senza intestazione e separatore: celle già ripulite. */
function righeDellaTabella(testo: string, titolo: string): string[][] {
  const inizio = testo.indexOf(titolo);
  assert.notEqual(inizio, -1, `manca «${titolo.trim()}»`);
  const tabella: string[] = [];
  for (const riga of testo.slice(inizio).split("\n").slice(1)) {
    if (riga.startsWith("|")) tabella.push(riga);
    else if (tabella.length > 0) break;
  }
  assert.ok(tabella.length > 2, `«${titolo.trim()}» non ha una tabella`);
  return tabella.slice(2).map((riga) => riga.split("|").slice(1, -1).map((cella) => cella.trim()));
}

const componenti = righeDellaTabella(leggi("README.md"), "\n### File per componente\n");
const fileElencati = componenti.flatMap(([, file]) => [...(file ?? "").matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? ""));

test("ogni file di src/ è in un solo componente della sottosezione «File per componente» del README", () => {
  const sorgenti = execFileSync("git", ["ls-files", "-z", "src"], { cwd: radice, encoding: "utf8" })
    .split("\0")
    .filter((f) => f.endsWith(".ts"));
  assert.deepEqual(sorgenti.filter((f) => !fileElencati.includes(f)), [], "file di src/ senza componente");
  assert.deepEqual(fileElencati.filter((f, i) => fileElencati.indexOf(f) !== i), [], "file in più componenti");
});

test("ogni file della sottosezione «File per componente» del README esiste", () => {
  assert.deepEqual(fileElencati.filter((f) => !existsSync(new URL(`../${f}`, import.meta.url))), []);
});

test("i componenti del README sono quelli della tabella della decisione 04, nello stesso ordine, poi i nuovi della 05", () => {
  const decisione = righeDellaTabella(leggi("decisioni/04-architettura-del-poc.md"), "\n| Componente | Compito |");
  assert.deepEqual(
    componenti.slice(0, decisione.length).map(([nome]) => nome),
    decisione.map(([nome]) => nome),
  );
  // decisione 05: i componenti segnati «(nuovo)» si aggiungono man mano che sono realizzati
  const nuovi = righeDellaTabella(leggi("decisioni/05-lettura-completa-degli-ingressi.md"), "\n| Componente | Compito |")
    .map(([nome]) => nome ?? "")
    .filter((nome) => nome.endsWith(" (nuovo)"))
    .map((nome) => nome.slice(0, -" (nuovo)".length));
  assert.deepEqual(
    componenti
      .slice(decisione.length)
      .map(([nome]) => nome ?? "")
      .filter((nome) => !nuovi.includes(nome)),
    [],
  );
});

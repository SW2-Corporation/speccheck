import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PAROLA_CHIAVE, leggiCodiceTypeScript } from "../src/codice-typescript.ts";

// Il README è la guida dei marcatori per chi scrive il progetto verificato: questi test lo tengono allineato al
// lettore del codice (decisione 05).
const README = await readFile(new URL("../README.md", import.meta.url), "utf8");
const TITOLO = "### Marcatori di tracciamento";
const inizio = README.indexOf(`\n${TITOLO}\n`);
const sezione = inizio < 0 ? "" : README.slice(inizio + 1).split(/\n#{2,3} /, 1)[0] ?? "";
const esempio = /```ts\r?\n([\s\S]*?)```/.exec(sezione)?.[1] ?? "";

test("RV-14 il README ha la sezione dei marcatori con la parola chiave del codice", () => {
  assert.ok(sezione, `nel README manca la sezione «${TITOLO}»`);
  assert.ok(sezione.includes(`\`${PAROLA_CHIAVE}\``), `la sezione deve nominare la parola chiave ${PAROLA_CHIAVE}`);
  assert.ok(sezione.includes(`\`${PAROLA_CHIAVE} REQ-1 ${PAROLA_CHIAVE} REQ-2\``), "manca l'esempio con più marcatori");
});

test("RF-28 l'esempio del README dà le parti collegate che la sezione descrive", () => {
  assert.ok(esempio, "nella sezione manca l'esempio in un blocco ```ts");
  const letto = leggiCodiceTypeScript(esempio, "prestiti.ts");
  assert.deepEqual(letto.errori, []);
  const righe = esempio.replace(/\r?\n$/, "").split(/\r?\n/).length;
  assert.deepEqual(
    letto.marcatori.map(({ requisito, tipo, primaRiga, ultimaRiga }) => ({ requisito, tipo, primaRiga, ultimaRiga })),
    [
      { requisito: "REQ-1", tipo: "commento", primaRiga: 1, ultimaRiga: righe },
      { requisito: "REQ-2", tipo: "commento", primaRiga: 6, ultimaRiga: 8 },
      { requisito: "REQ-3", tipo: "commento", primaRiga: 6, ultimaRiga: 8 },
      { requisito: "REQ-2", tipo: "test", primaRiga: 10, ultimaRiga: 12 },
    ],
  );
  assert.ok(sezione.includes("righe 6-8") && sezione.includes("righe 10-12"), "le righe dette nel testo devono essere quelle lette");
});

test("RF-30 il README elenca gli errori di lettura dei marcatori e rimanda alla decisione 05", () => {
  assert.ok(sezione.includes("marcatore senza codice dopo"));
  assert.ok(sezione.includes("non chiusi alla fine del file"));
  assert.ok(sezione.includes("decisioni/05-lettura-completa-degli-ingressi.md"));
});

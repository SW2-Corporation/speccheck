import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiCodiceTypeScript } from "../src/codice-typescript.ts";

// Casi limite della Lettura del codice TypeScript (decisione 05, sezione «Marcatori»): testo di template, espressioni
// regolari e divisioni, parentesi chiuse sulla riga dell'istruzione, decoratori con spazi in fondo alla riga.
const FILE = "src/esempio.ts";
const leggi = (...righe: string[]) => leggiCodiceTypeScript(righe.join("\n"), FILE);
const parti = (...righe: string[]) =>
  leggi(...righe).marcatori.map((m) => `${m.requisito} ${m.tipo} ${m.riga}: ${m.primaRiga}-${m.ultimaRiga}`);

test("RF-28 una parentesi nel testo di un template non chiude la dichiarazione collegata", () => {
  assert.deepEqual(parti("const z = 0;", "// @req REQ-1", "function f() {", "  return `}`;", "}", "const b = 1;"), [
    "REQ-1 commento 2: 3-5",
  ]);
});

test("RF-27 il marcatore in fondo al nome di un test scritto come template è letto per intero", () => {
  assert.deepEqual(parti("test(`lettura @req REQ-12`, () => {});"), ["REQ-12 test 1: 1-1"]);
});

test("UC4.1 6b una sostituzione ${ non chiusa dà l'errore della graffa, alla sua riga", () => {
  assert.deepEqual(leggi("const z = 0;", "const t = `a${x", "f();"), {
    marcatori: [],
    errori: [{ file: FILE, riga: 2, motivo: "parentesi «{» non chiusa alla fine del file" }],
  });
});

test("RF-28 una «/» dopo una parentesi chiusa è una divisione, non l'inizio di un'espressione regolare", () => {
  assert.deepEqual(leggi("// @req REQ-1", "const m = (a + b) / 2 + c; const s = \"/\";").errori, []);
  assert.deepEqual(parti("const z = 0;", "// @req REQ-1", "const m = (a + b) / 2; const s = \"/\";", "f();"), [
    "REQ-1 commento 2: 3-3",
  ]);
});

test("RF-28 un'espressione regolare all'inizio del file non conta le sue parentesi", () => {
  assert.deepEqual(leggi("/\{/.test(s);", "// @req REQ-1", "f();").errori, []);
});

test("RF-28 una «/» nella classe di un'espressione regolare non la chiude", () => {
  assert.deepEqual(leggi("// @req REQ-1", "const r = /[a/]\"/;", "f();").errori, []);
});

test("RF-28 una graffa che chiude il blocco sulla riga dell'istruzione collegata non allunga la parte", () => {
  assert.deepEqual(parti("function f() {", "  // @req REQ-1", "  return 1; }", "const y = 2;", "f();"), [
    "REQ-1 commento 2: 3-3",
  ]);
});

test("RF-28 un decoratore con argomenti e spazi in fondo alla riga continua con la classe che decora", () => {
  assert.deepEqual(parti("const z = 0;", "// @req REQ-2", "@Component({ nome: 'a' })   ", "export class A {", "}"), [
    "REQ-2 commento 2: 3-5",
  ]);
});

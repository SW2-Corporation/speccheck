import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { leggiCodiceTypeScript, PAROLA_CHIAVE } from "../src/codice-typescript.ts";

// Lettura del codice TypeScript (decisione 05, sezione «Marcatori»; RF-27, RF-28, RV-14, RF-30, A11, A12).
const FILE = "src/esempio.ts";
const leggi = (...righe: string[]) => leggiCodiceTypeScript(righe.join("\n"), FILE);
/** Requisito, tipo e righe di ogni marcatore, in ordine di file. */
const parti = (...righe: string[]) =>
  leggi(...righe).marcatori.map((m) => `${m.requisito} ${m.tipo} ${m.riga}: ${m.primaRiga}-${m.ultimaRiga}`);

test("A12 la parola chiave dei marcatori è @req, in una costante sola", () => {
  assert.equal(PAROLA_CHIAVE, "@req");
});

test("RF-27 RV-14 marcatori nei commenti e nei nomi dei test, con file, riga e tipo", () => {
  const letto = leggi(
    "import { x } from './x.ts';",
    "// @req REQ-1",
    "export const a = 1;",
    'test("@req REQ-2 somma", () => {});',
  );
  assert.deepEqual(letto.errori, []);
  assert.deepEqual(letto.marcatori, [
    { requisito: "REQ-1", file: FILE, riga: 2, tipo: "commento", primaRiga: 3, ultimaRiga: 3 },
    { requisito: "REQ-2", file: FILE, riga: 4, tipo: "test", primaRiga: 4, ultimaRiga: 4 },
  ]);
});

test("RV-14 più marcatori in un commento o in un nome ne danno uno ciascuno; un identificativo non valido no", () => {
  assert.deepEqual(parti("/* @req REQ-1 @req REQ-2 */", "", "const a = 1;", "// @req req-3 @req REQ-4x @reqREQ-5", "f();"), [
    "REQ-1 commento 1: 1-5",
    "REQ-2 commento 1: 1-5",
  ]);
  assert.deepEqual(parti("f();", "it('@req REQ-1 @req REQ-2 caso', () => {", "});"), [
    "REQ-1 test 2: 2-3",
    "REQ-2 test 2: 2-3",
  ]);
});

test("RF-28 un commento preceduto solo da commenti e righe vuote collega il file intero", () => {
  assert.deepEqual(parti("// Modulo dei prestiti.", "", "/** @req REQ-1 */", "", "import { a } from './a.ts';", "export const b = a;", ""), [
    "REQ-1 commento 3: 1-6",
  ]);
});

test("RF-28 un altro commento collega la dichiarazione che segue, fino alla riga che chiude le sue parentesi", () => {
  assert.deepEqual(
    parti(
      "import { a } from './a.ts';",
      "// @req REQ-1",
      "export function somma(",
      "  x: number,",
      "): number {",
      "  return x + a;",
      "}",
      "const c = 2;",
    ),
    ["REQ-1 commento 2: 3-7"],
  );
});

test("RF-28 un marcatore nel corpo di una funzione collega l'istruzione che segue, non la funzione", () => {
  assert.deepEqual(
    parti(
      "export function f(x: number) {",
      "  const y = x;",
      "  // @req REQ-1",
      "  if (y > 0) {",
      "    return 1;",
      "  }",
      "  return 0;",
      "}",
    ),
    ["REQ-1 commento 3: 4-6"],
  );
});

test("RF-28 decoratori: la parte comprende la classe che decorano", () => {
  assert.deepEqual(
    parti(
      "const z = 0;",
      "// @req REQ-1",
      "@Injectable()",
      "@Component({ nome: 'a' })",
      "export class Servizio {",
      "  m() {}",
      "}",
    ),
    ["REQ-1 commento 2: 3-7"],
  );
  assert.deepEqual(parti("const z = 0;", "// @req REQ-2", "@Solo"), ["REQ-2 commento 2: 3-3"]);
});

test("RF-28 il nome di un test collega la chiamata fino alla sua parentesi; describe il gruppo intero", () => {
  assert.deepEqual(
    parti(
      "describe('@req REQ-1 prestiti', () => {",
      "  test.skip(`@req REQ-2 senza sostituzioni`, () => {",
      "    assert.ok(true);",
      "  });",
      "  it . only ('@req REQ-3', () => {});",
      "  test.todo(\"@req REQ-4\");",
      "});",
    ),
    ["REQ-1 test 1: 1-7", "REQ-2 test 2: 2-4", "REQ-3 test 5: 5-5", "REQ-4 test 6: 6-6"],
  );
});

test("RF-27 @req in un'altra stringa, in un template con sostituzioni o in un nome non scritto per intero non è un marcatore", () => {
  assert.deepEqual(
    parti(
      "const s = '@req REQ-1';",
      "test(`@req REQ-2 ${s}`, () => {});",
      "test(nome + '@req REQ-3', () => {});",
      "assert.test('@req REQ-4');",
      "prova('@req REQ-5');",
    ),
    [],
  );
});

test("RF-28 parentesi e @req in stringhe, template ed espressioni regolari non contano", () => {
  assert.deepEqual(
    parti(
      "const z = 0;",
      "// @req REQ-1",
      "const a = { s: '{(', t: `}${'['}`, r: /[{/]\\{/g, d: 4 / 2 / 1 };",
      "const b = 1;",
      "// @req REQ-2",
      "const c = x.replace(/\\/*\\(/, \"// @req REQ-9\"); /* @req REQ-3 { */",
      "const d = (",
      "  1",
      ");",
    ),
    ["REQ-1 commento 2: 3-3", "REQ-2 commento 5: 6-6", "REQ-3 commento 6: 7-9"],
  );
  assert.deepEqual(leggi("return /'/.test(x);").errori, []);
  assert.deepEqual(leggi("const t = `a${`b${'c'}`}d`;", "const r = (a) / 2;").errori, []);
  // graffe dentro una sostituzione `${}` e una «/» che non chiude un'espressione regolare sulla sua riga
  assert.deepEqual(parti("const z = 0;", "// @req REQ-1", "const u = `x${ { a: '}' }.a }y` + q(", "/ 3);", "f();"), [
    "REQ-1 commento 2: 3-4",
  ]);
});

test("RF-30 un marcatore senza codice dopo, nel suo blocco o nel file, dà un errore e gli altri restano", () => {
  const letto = leggi("function f() {", "  g();", "  // @req REQ-1", "}", "// @req REQ-2", "const a = 1;", "// @req REQ-3");
  assert.deepEqual(
    letto.marcatori.map((m) => m.requisito),
    ["REQ-2"],
  );
  assert.deepEqual(letto.errori, [
    { file: FILE, riga: 3, motivo: "marcatore @req REQ-1 senza codice dopo, nel suo blocco o nel file" },
    { file: FILE, riga: 7, motivo: "marcatore @req REQ-3 senza codice dopo, nel suo blocco o nel file" },
  ]);
  assert.deepEqual(leggi("// @req REQ-1").errori.length, 1);
});

test("UC4.1 6b stringa, commento, template o parentesi non chiusi: un errore con la riga e il file escluso", () => {
  const casi: [string[], number, string][] = [
    [["// @req REQ-1", "const a = 'aperta;", "f();"], 2, "stringa non chiusa"],
    [["// @req REQ-1", "f();", "/* aperto"], 3, "commento non chiuso alla fine del file"],
    [["// @req REQ-1", "const t = `aperto", "f();"], 2, "template non chiuso alla fine del file"],
    [["// @req REQ-1", "function f() {", "  g(", "}"], 2, "parentesi «{» non chiusa alla fine del file"],
  ];
  for (const [righe, riga, motivo] of casi) {
    assert.deepEqual(leggi(...righe), { marcatori: [], errori: [{ file: FILE, riga, motivo }] }, motivo);
  }
});

test("RQ-1 stesso risultato dallo stesso testo", () => {
  const righe = ["// @req REQ-1", "f();", "test('@req REQ-2', () => {});"];
  assert.deepEqual(leggi(...righe), leggi(...righe));
});

test("A11 RV-13 nessun errore di lettura sul codice e sui test di SpecCheck", () => {
  const radice = join(import.meta.dirname, "..");
  const errori = ["src", "test"].flatMap((cartella) =>
    readdirSync(join(radice, cartella))
      .filter((nome) => nome.endsWith(".ts"))
      .flatMap((nome) => leggiCodiceTypeScript(readFileSync(join(radice, cartella, nome), "utf8"), `${cartella}/${nome}`).errori),
  );
  assert.deepEqual(errori, []);
});

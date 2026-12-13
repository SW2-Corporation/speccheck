import { test } from "node:test";
import assert from "node:assert/strict";
import { analizzaConfigurazione } from "../src/configurazione.ts";

/** Motivo dell'unico errore di una configurazione non valida. */
function motivo(testo: string): string {
  const esito = analizzaConfigurazione(testo);
  assert.equal(esito.stato, "non valida", testo);
  const [primo, ...altri] = esito.errori;
  assert.ok(primo !== undefined && altri.length === 0, testo);
  return primo;
}

test("RV-16 speccheck.json non valido: riga e colonna in italiano", () => {
  assert.equal(motivo("{"), "speccheck.json non è un JSON valido (riga 1, colonna 2)");
  assert.equal(motivo('{\n  "casiDUso" 1}'), "speccheck.json non è un JSON valido (riga 2, colonna 14)");
  assert.equal(motivo('{"casiDUso": {}} x'), "speccheck.json non è un JSON valido (riga 1, colonna 18)");
});

test("RV-16 speccheck.json non valido: carattere inatteso senza ripetere il file", () => {
  const testo = '{"casiDUso": { "percorsi": ["casi-d-uso"] }, "openspec":}';
  const letto = motivo(testo);
  assert.equal(letto, "speccheck.json non è un JSON valido (carattere inatteso «}»)");
  assert.ok(!letto.includes("casi-d-uso"), "il motivo non ripete il contenuto del file");
});

test("RV-16 speccheck.json con un carattere invisibile: il motivo ne dà il codice", () => {
  const casi: [number, string][] = [
    [0xa0, "U+00A0"], // spazio non separabile, frequente copiando da una pagina web
    [0x200b, "U+200B"], // spazio a larghezza zero
    [0x2028, "U+2028"], // separatore di riga
    [0x3000, "U+3000"], // spazio ideografico
  ];
  for (const [codice, atteso] of casi) {
    const testo = `${String.fromCodePoint(codice)}{"casiDUso": {}}`;
    assert.equal(motivo(testo), `speccheck.json non è un JSON valido (carattere inatteso invisibile ${atteso})`, atteso);
  }
});

test("RV-16 speccheck.json vuoto o troncato: il testo finisce prima del previsto", () => {
  assert.equal(motivo(""), "speccheck.json non è un JSON valido (il testo finisce prima del previsto)");
  assert.equal(motivo('{"casiDUso": tru'), "speccheck.json non è un JSON valido (il testo finisce prima del previsto)");
});

test("RV-16 il motivo non contiene il messaggio inglese di Node.js", () => {
  for (const testo of ["{", '{"a":}', "", '{"a":"x}', '{"a":"\u0001"}']) {
    assert.doesNotMatch(motivo(testo), /JSON at position|is not valid JSON|Unexpected|Expected|Unterminated/, testo);
  }
});

test("RV-16 speccheck.json non valido con un messaggio di JSON.parse di forma nuova: motivo senza dettaglio", (t) => {
  // il messaggio inglese di Node.js può cambiare forma: il motivo resta in italiano, senza dettaglio né testo inglese
  const errori = [
    new SyntaxError("JSON non riconosciuto in un formato futuro"),
    new SyntaxError("Bad control character in string literal"),
    "errore lanciato come testo",
  ];
  for (const errore of errori) {
    t.mock.method(JSON, "parse", () => {
      throw errore;
    });
    assert.equal(motivo('{"casiDUso": {}}'), "speccheck.json non è un JSON valido", String(errore));
    t.mock.restoreAll();
  }
});

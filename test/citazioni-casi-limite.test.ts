import { test } from "node:test";
import assert from "node:assert/strict";
import { problemiCitazioni, testoConfrontabile } from "../src/citazioni.ts";

// Casi limite del controllo delle citazioni (RF-55, SW2-Corporation/docs#215, punto 11).

// Spazi che i documenti possono contenere al posto dello spazio normale: non separabile e sottile.
const NON_SEPARABILE = String.fromCodePoint(0xa0);
const SOTTILE = String.fromCodePoint(0x2009);

const scenario = "1. L'utente scrive il nome del prodotto.\n2. Il sistema aggiunge il prodotto in fondo alla lista.";

test("RF-55: spazi non separabili o sottili nel testo inviato valgono come spazi normali", () => {
  const testo = `Il${NON_SEPARABILE}sistema aggiunge${SOTTILE}il prodotto in fondo alla lista.`;
  assert.deepEqual(problemiCitazioni(["Il sistema aggiunge il prodotto"], [testo]), []);
  assert.equal(testoConfrontabile(testo), "Il sistema aggiunge il prodotto in fondo alla lista.");
});

test("RF-55: spazi non separabili nella citazione valgono come spazi normali, anche per contare le parole", () => {
  const citazione = `il${NON_SEPARABILE}nome${NON_SEPARABILE}del`;
  assert.deepEqual(problemiCitazioni([citazione], [scenario]), []);
  assert.deepEqual(problemiCitazioni([`il${NON_SEPARABILE}nome`], [scenario]), [
    `citazione «il${NON_SEPARABILE}nome» con meno di 3 parole`,
  ]);
});

test("RF-55: una citazione su più righe si cerca come se fosse su una riga sola", () => {
  assert.deepEqual(problemiCitazioni(["Il sistema aggiunge\nil prodotto\r\nin fondo"], [scenario]), []);
  assert.deepEqual(problemiCitazioni(["del prodotto. 2. Il sistema"], [scenario]), [], "a cavallo di due passi");
});

test("RF-55: una citazione uguale all'intero testo inviato è accettata", () => {
  assert.deepEqual(problemiCitazioni([scenario], [scenario]), []);
});

test("RF-55: ogni citazione si controlla da sola, anche quando si ripete", () => {
  const sbagliata = "Il sistema toglie il prodotto";
  assert.deepEqual(problemiCitazioni([sbagliata, "Il sistema aggiunge il prodotto", sbagliata], [scenario]), [
    `citazione «${sbagliata}» assente dai testi inviati`,
    `citazione «${sbagliata}» assente dai testi inviati`,
  ]);
});

test("RF-55: un testo inviato vuoto non rende presente nessuna citazione", () => {
  assert.deepEqual(problemiCitazioni(["Il sistema aggiunge il prodotto"], ["", "   "]), [
    "citazione «Il sistema aggiunge il prodotto» assente dai testi inviati",
  ]);
});

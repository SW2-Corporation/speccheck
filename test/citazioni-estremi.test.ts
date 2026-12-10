import { test } from "node:test";
import assert from "node:assert/strict";
import { problemiCitazioni } from "../src/citazioni.ts";

// Spazi e a capo agli estremi di una citazione (RF-55, SW2-Corporation/docs#215, punto 11): non sono parole da
// cercare né da contare.

const passo = "L'utente scrive il nome del prodotto.";

test("RF-55: una citazione con spazi agli estremi si trova anche all'inizio e alla fine del testo inviato", () => {
  assert.deepEqual(problemiCitazioni(["  L'utente scrive il  "], [passo]), [], "inizio del testo");
  assert.deepEqual(problemiCitazioni(["\nnome del prodotto.\n"], [passo]), [], "fine del testo");
  assert.deepEqual(problemiCitazioni([` ${passo} `], [passo]), [], "testo intero");
});

test("RF-55: gli spazi agli estremi non contano come parole", () => {
  assert.deepEqual(problemiCitazioni(["  il nome  "], [passo]), ["citazione «  il nome  » con meno di 3 parole"]);
  assert.deepEqual(problemiCitazioni(["\tprodotto.\n"], [passo]), ["citazione «\tprodotto.\n» con meno di 3 parole"]);
});

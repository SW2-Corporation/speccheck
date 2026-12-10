import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiCasiDUsoUniti } from "../src/casi-d-uso.ts";

// Un file con il solo titolo dà quattro errori alla riga 1: tre dal lettore del testo e uno da quello dei diagrammi.
const SOLO_TITOLO = { file: "b.md", testo: "# UC1 Prenotare\n" };
const VUOTO = { file: "a.md", testo: "" };

test("@req RQ-1 nell'unione gli errori nella stessa posizione seguono l'ordine del motivo, qualunque lettore li dia", async () => {
  const letti = await leggiCasiDUsoUniti([SOLO_TITOLO]);
  assert.deepEqual(
    letti.errori.map((e) => [e.file, e.riga, e.motivo]),
    [
      ["b.md", 1, "manca la sezione «## Descrizione» del modello dei casi d'uso"],
      ["b.md", 1, "manca la sezione «## Diagramma» del modello dei casi d'uso"],
      ["b.md", 1, "manca la sezione «## Scenario principale» del modello dei casi d'uso"],
      ["b.md", 1, "manca la sezione «## Termini» del modello dei casi d'uso"],
    ],
  );
});

test("@req RQ-1 nell'unione l'ordine degli errori non dipende dall'ordine dei file letti", async () => {
  const inOrdine = await leggiCasiDUsoUniti([VUOTO, SOLO_TITOLO]);
  const alContrario = await leggiCasiDUsoUniti([SOLO_TITOLO, VUOTO]);
  assert.deepEqual(alContrario.errori, inOrdine.errori);
  assert.deepEqual(
    inOrdine.errori.slice(0, 2).map((e) => [e.file, e.riga, e.motivo]),
    [
      ["a.md", 1, "manca il titolo «# UCn Titolo» del modello dei casi d'uso"],
      ["a.md", 1, "manca la sezione «## Diagramma» del modello dei casi d'uso"],
    ],
  );
});

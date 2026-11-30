import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiRichiestaConfronto, leggiRichiestaRapporto } from "../src/richieste.ts";

test("leggiRichiestaConfronto usa la cartella aperta se manca il progetto", () => {
  assert.deepEqual(leggiRichiestaConfronto({ change: "gestione-biglietteria" }), { progetto: ".", change: "gestione-biglietteria" });
  assert.deepEqual(
    leggiRichiestaConfronto({ progetto: " esempi/progetto-cinema ", change: "gestione-biglietteria" }),
    { progetto: "esempi/progetto-cinema", change: "gestione-biglietteria" },
  );
});

test("leggiRichiestaConfronto rifiuta input senza change o non oggetto", () => {
  assert.throws(() => leggiRichiestaConfronto({}), /Manca il campo "change"/);
  assert.throws(() => leggiRichiestaConfronto({ change: 3 }), /"change" deve essere un testo/);
  assert.throws(() => leggiRichiestaConfronto(null), /deve essere un oggetto/);
});

test("leggiRichiestaRapporto accetta gli esiti come elenco o come testo JSON", () => {
  const esiti = [{ id: "UC1", esito: "coperto", motivazione: "x" }];
  assert.deepEqual(leggiRichiestaRapporto({ change: "c", esiti }).esiti, esiti);
  assert.deepEqual(leggiRichiestaRapporto({ change: "c", esiti: JSON.stringify(esiti) }).esiti, esiti);
  assert.throws(() => leggiRichiestaRapporto({ change: "c" }), /Manca il campo "esiti"/);
  assert.throws(() => leggiRichiestaRapporto({ change: "c", esiti: "non json" }), /non è un elenco/);
});

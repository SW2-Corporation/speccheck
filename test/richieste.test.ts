import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiRichiestaConfronto, leggiRichiestaRapporto, risolviCartellaProgetto } from "../src/richieste.ts";

const RADICE = fileURLToPath(new URL("..", import.meta.url));
const CINEMA = path.join(RADICE, "esempi", "progetto-cinema");

test("decisione 04: leggiRichiestaConfronto usa la cartella aperta se manca il progetto", () => {
  assert.deepEqual(leggiRichiestaConfronto({ change: "gestione-biglietteria" }), { progetto: ".", change: "gestione-biglietteria" });
  assert.deepEqual(
    leggiRichiestaConfronto({ progetto: " esempi/progetto-cinema ", change: "gestione-biglietteria" }),
    { progetto: "esempi/progetto-cinema", change: "gestione-biglietteria" },
  );
});

test("decisione 04: leggiRichiestaConfronto rifiuta input senza change o non oggetto", () => {
  assert.throws(() => leggiRichiestaConfronto({}), /Manca il campo "change"/);
  assert.throws(() => leggiRichiestaConfronto({ change: 3 }), /"change" deve essere un testo/);
  assert.throws(() => leggiRichiestaConfronto(null), /deve essere un oggetto/);
});

test("decisione 04: leggiRichiestaRapporto accetta i giudizi come elenco o come testo JSON", () => {
  const giudizi = [{ casoDUso: "UC1", elementi: [], nonRiportati: [] }];
  assert.deepEqual(leggiRichiestaRapporto({ change: "c", giudizi }).giudizi, giudizi);
  assert.deepEqual(leggiRichiestaRapporto({ change: "c", giudizi: JSON.stringify(giudizi) }).giudizi, giudizi);
  assert.throws(() => leggiRichiestaRapporto({ change: "c" }), /Manca il campo "giudizi"/);
  assert.throws(() => leggiRichiestaRapporto({ change: "c", giudizi: "non json" }), /non è un elenco/);
});

test("decisione 04: risolviCartellaProgetto resta dentro la cartella aperta in OpenCode", () => {
  assert.equal(risolviCartellaProgetto(RADICE, "esempi/progetto-cinema"), CINEMA);
  assert.equal(risolviCartellaProgetto(RADICE, "."), path.resolve(RADICE));
  assert.throws(() => risolviCartellaProgetto(RADICE, ".."), /fuori da/);
  assert.throws(() => risolviCartellaProgetto(CINEMA, "../../src"), /fuori da/);
});

test("decisione 04: risolviCartellaProgetto accetta una cartella il cui nome comincia con due punti", () => {
  assert.equal(risolviCartellaProgetto(RADICE, "..bozze"), path.join(path.resolve(RADICE), "..bozze"));
  assert.equal(risolviCartellaProgetto(RADICE, "esempi/..cinema"), path.join(path.resolve(RADICE), "esempi", "..cinema"));
});

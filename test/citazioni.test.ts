import { test } from "node:test";
import assert from "node:assert/strict";
import { PAROLE_MINIME_CITAZIONE, problemiCitazioni, testoConfrontabile } from "../src/citazioni.ts";

// Testi della richiesta di un caso d'uso, nella forma del modello dei casi d'uso e di OpenSpec.
const casoDUso = [
  "# UC1 Aggiungere un prodotto",
  "",
  "## Scenario principale",
  "1. L'utente scrive il nome del prodotto.",
  "2. Il sistema aggiunge il prodotto in fondo alla lista.",
  "",
  "## Scenari alternativi",
  "- **2a.** Il nome è vuoto:",
  "  il sistema non aggiunge niente e mostra un avviso.",
].join("\n");
const proposta = "## What Changes\n\nLa lista accetta prodotti nuovi in fondo, con `aggiungiProdotto`.";
const testi = [casoDUso, proposta];

test("RF-55: una citazione che compare testualmente in un testo inviato è accettata", () => {
  assert.deepEqual(problemiCitazioni(["Il sistema aggiunge il prodotto in fondo alla lista."], testi), []);
  assert.deepEqual(problemiCitazioni(["La lista accetta prodotti nuovi"], testi), [], "anche nel secondo testo");
});

test("RF-55: `*`, `` ` ``, a capo e spazi ripetuti non contano nel confronto, da tutti e due i lati", () => {
  const citazioni = [
    "2a. Il nome è vuoto: il sistema non aggiunge niente", // il testo ha **2a.** e un a capo con rientro
    "**2a.**   Il nome è vuoto:", // la citazione ha il Markdown e spazi ripetuti
    "in fondo, con aggiungiProdotto.", // il testo ha `aggiungiProdotto`
    "  scrive il nome del prodotto.  ", // spazi agli estremi della citazione
  ];
  assert.deepEqual(problemiCitazioni(citazioni, testi), []);
});

test("RF-55: parole, maiuscole o punteggiatura diverse rendono la citazione assente, con la citazione nel problema", () => {
  const diverse = [
    "Il sistema aggiunge un prodotto in fondo", // parola diversa
    "il sistema aggiunge il prodotto in fondo", // maiuscola diversa
    "Il nome è vuoto; il sistema non aggiunge", // punteggiatura diversa
  ];
  assert.deepEqual(
    problemiCitazioni(diverse, testi),
    diverse.map((c) => `citazione «${c}» assente dai testi inviati`),
  );
});

test("RF-55: una citazione deve stare in un solo testo, non a cavallo di due", () => {
  assert.deepEqual(problemiCitazioni(["mostra un avviso. ## What Changes"], testi), [
    "citazione «mostra un avviso. ## What Changes» assente dai testi inviati",
  ]);
  assert.deepEqual(problemiCitazioni(["Il sistema aggiunge il prodotto"], []), [
    "citazione «Il sistema aggiunge il prodotto» assente dai testi inviati",
  ]);
});

test("RF-55: una citazione ha almeno 3 parole", () => {
  assert.equal(PAROLE_MINIME_CITAZIONE, 3);
  assert.deepEqual(problemiCitazioni(["il nome del"], testi), [], "tre parole bastano");
  for (const corta of ["il prodotto", "UC1", "", "   ", "**`**"]) {
    assert.deepEqual(
      problemiCitazioni([corta], testi),
      [`citazione «${corta}» con meno di 3 parole`],
      `citazione ${JSON.stringify(corta)}`,
    );
  }
  assert.deepEqual(problemiCitazioni(["Il nome"], ["Un testo diverso"]), [
    "citazione «Il nome» con meno di 3 parole",
    "citazione «Il nome» assente dai testi inviati",
  ]);
});

test("RF-55: i problemi seguono l'ordine delle citazioni e riguardano solo quelle sbagliate", () => {
  const citazioni = ["Il sistema aggiunge il prodotto", "vuoto", "Il sistema toglie il prodotto"];
  assert.deepEqual(problemiCitazioni(citazioni, testi), [
    "citazione «vuoto» con meno di 3 parole",
    "citazione «Il sistema toglie il prodotto» assente dai testi inviati",
  ]);
  assert.deepEqual(problemiCitazioni([], testi), [], "nessuna citazione, nessun problema di citazione");
});

test("RF-55: il testo confrontabile toglie il Markdown dell'enfasi e del codice e riduce gli spazi", () => {
  assert.equal(testoConfrontabile("**2a.**\tIl `nome`\r\n\r\n  è  vuoto"), "2a. Il nome è vuoto");
  assert.equal(testoConfrontabile("Parole, Maiuscole; punteggiatura!"), "Parole, Maiuscole; punteggiatura!");
});

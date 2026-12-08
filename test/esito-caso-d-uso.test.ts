import { test } from "node:test";
import assert from "node:assert/strict";
import { esitoCasoDUso, type GiudizioRispondenza } from "../src/esito-caso-d-uso.ts";
import { ESITI_CASO_D_USO } from "../src/verifiche.ts";

const giudizio = (esitiElementi: GiudizioRispondenza["esitiElementi"], nonRiportati: string[] = []): GiudizioRispondenza => ({
  esitiElementi,
  nonRiportati,
});

test("RF-42: sette casi d'uso, ognuno in una regola diversa di A9, hanno l'esito della prima regola che vale", () => {
  const casi = [
    { regola: "giudizio non ottenuto", collegati: 2, giudizio: undefined, atteso: "non giudicato" },
    { regola: "nessun elemento collegato", collegati: 0, giudizio: undefined, atteso: "non coperto" },
    { regola: "un elemento incoerente", collegati: 2, giudizio: giudizio(["coerente", "incoerente"]), atteso: "incoerente" },
    { regola: "tutti non pertinenti", collegati: 2, giudizio: giudizio(["non pertinente", "non pertinente"]), atteso: "non coperto" },
    { regola: "nessun elemento coerente", collegati: 2, giudizio: giudizio(["non pertinente", "non determinabile"]), atteso: "non determinabile" },
    { regola: "passo non riportato", collegati: 1, giudizio: giudizio(["coerente"], ["2a"]), atteso: "parzialmente coperto" },
    { regola: "altrimenti", collegati: 2, giudizio: giudizio(["coerente", "non pertinente"]), atteso: "coperto" },
  ];
  for (const { regola, collegati, giudizio: g, atteso } of casi) {
    assert.equal(esitoCasoDUso(collegati, g), atteso, regola);
  }
  assert.deepEqual(new Set(casi.map((c) => c.atteso)), new Set(ESITI_CASO_D_USO));
});

test("RF-42: la prima regola che vale prevale sulle successive", () => {
  // incoerente prima di parzialmente coperto
  assert.equal(esitoCasoDUso(2, giudizio(["coerente", "incoerente"], ["3"])), "incoerente");
  // tutti non pertinenti prima di nessun coerente e dei passi non riportati
  assert.equal(esitoCasoDUso(1, giudizio(["non pertinente"], ["2a"])), "non coperto");
  // nessun coerente prima dei passi non riportati
  assert.equal(esitoCasoDUso(1, giudizio(["non determinabile"], ["2a"])), "non determinabile");
});

test("RF-42: senza elementi collegati il caso d'uso non è coperto anche se c'è un giudizio", () => {
  assert.equal(esitoCasoDUso(0, giudizio([])), "non coperto");
});

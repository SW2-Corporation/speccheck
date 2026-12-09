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

test("RF-42: un elemento incoerente decide l'esito anche se gli altri sono non pertinenti o non determinabili", () => {
  // regola 3 prima delle regole 4 e 5 di A9
  assert.equal(esitoCasoDUso(2, giudizio(["incoerente", "non pertinente"])), "incoerente");
  assert.equal(esitoCasoDUso(2, giudizio(["non determinabile", "incoerente"], ["2a"])), "incoerente");
});

test("RF-42: con almeno un elemento coerente, gli elementi non determinabili non impediscono «coperto»", () => {
  assert.equal(esitoCasoDUso(3, giudizio(["coerente", "non determinabile", "non pertinente"])), "coperto");
  assert.equal(esitoCasoDUso(2, giudizio(["non determinabile", "coerente"], ["3"])), "parzialmente coperto");
});

test("RF-42: l'ordine degli esiti degli elementi non cambia l'esito del caso d'uso", () => {
  const permutazioni = <T>(xs: readonly T[]): T[][] =>
    xs.length <= 1 ? [[...xs]] : xs.flatMap((x, i) => permutazioni([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
  const casi = [
    { esiti: ["coerente", "incoerente", "non pertinente", "non determinabile"], atteso: "incoerente" },
    { esiti: ["coerente", "non pertinente", "non determinabile"], atteso: "coperto" },
    { esiti: ["non pertinente", "non determinabile", "non determinabile"], atteso: "non determinabile" },
  ] as const;
  for (const { esiti, atteso } of casi) {
    for (const p of permutazioni(esiti)) assert.equal(esitoCasoDUso(p.length, giudizio(p)), atteso, p.join(", "));
  }
});

test("RF-42: più passi e scenari non riportati danno comunque «parzialmente coperto»", () => {
  assert.equal(esitoCasoDUso(1, giudizio(["coerente"], ["2", "3", "2a", "3b"])), "parzialmente coperto");
});

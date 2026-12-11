import { test } from "node:test";
import assert from "node:assert/strict";
import { ESITI_ELEMENTO, esitoCasoDUso, type EsitoElementoCollegato, type GiudizioRispondenza } from "../src/esito-caso-d-uso.ts";
import { ESITI_CASO_D_USO } from "../src/verifiche.ts";

// Regole di A9 nell'ordine dell'Analisi dei Requisiti: vale la prima che si applica (RF-42). La regola 1 («giudizio
// necessario e non ottenuto») vale solo con elementi collegati, quindi controllare prima la regola 2 è equivalente.
const REGOLE_A9: readonly { readonly vale: (collegati: number, g?: GiudizioRispondenza) => boolean; readonly esito: string }[] = [
  { vale: (c) => c === 0, esito: "non coperto" },
  { vale: (_, g) => g === undefined, esito: "non giudicato" },
  { vale: (_, g) => g!.esitiElementi.includes("incoerente"), esito: "incoerente" },
  { vale: (_, g) => g!.esitiElementi.every((e) => e === "non pertinente"), esito: "non coperto" },
  { vale: (_, g) => !g!.esitiElementi.includes("coerente"), esito: "non determinabile" },
  { vale: (_, g) => g!.nonRiportati.length > 0, esito: "parzialmente coperto" },
  { vale: () => true, esito: "coperto" },
];
const attesoA9 = (collegati: number, g?: GiudizioRispondenza): string => REGOLE_A9.find((r) => r.vale(collegati, g))!.esito;

/** Tutte le sequenze di esiti degli elementi lunghe da 1 a `massimo`. */
function sequenze(massimo: number): EsitoElementoCollegato[][] {
  const tutte: EsitoElementoCollegato[][] = [];
  let livello: EsitoElementoCollegato[][] = [[]];
  for (let n = 1; n <= massimo; n++) {
    livello = livello.flatMap((s) => ESITI_ELEMENTO.map((e) => [...s, e]));
    tutte.push(...livello);
  }
  return tutte;
}

test("RF-42: ogni combinazione di esiti fino a tre elementi, con e senza passi non riportati, segue la prima regola di A9 che vale", () => {
  let casi = 0;
  for (const esitiElementi of sequenze(3)) {
    for (const nonRiportati of [[], ["2a"]]) {
      const g = { esitiElementi, nonRiportati };
      assert.equal(esitoCasoDUso(esitiElementi.length, g), attesoA9(esitiElementi.length, g), `${esitiElementi.join(", ")} | ${nonRiportati.join(", ")}`);
      casi++;
    }
  }
  assert.equal(casi, 2 * (4 + 16 + 64));
});

test("RF-42: l'esito è sempre uno dei sei di A9 e «non giudicato» solo senza giudizio", () => {
  for (const esitiElementi of sequenze(3)) {
    const esito = esitoCasoDUso(esitiElementi.length, { esitiElementi, nonRiportati: [] });
    assert.ok((ESITI_CASO_D_USO as readonly string[]).includes(esito), esito);
    assert.notEqual(esito, "non giudicato");
  }
  for (const collegati of [1, 2, 10]) assert.equal(esitoCasoDUso(collegati), "non giudicato");
});

test("RF-42, RF-53: i passi non riportati cambiano solo «coperto» in «parzialmente coperto»", () => {
  for (const esitiElementi of sequenze(3)) {
    const senza = esitoCasoDUso(esitiElementi.length, { esitiElementi, nonRiportati: [] });
    const con = esitoCasoDUso(esitiElementi.length, { esitiElementi, nonRiportati: ["2", "3b"] });
    assert.equal(con, senza === "coperto" ? "parzialmente coperto" : senza, esitiElementi.join(", "));
  }
});

test("RF-42: «coperto» e «parzialmente coperto» solo con almeno un elemento coerente e nessuno incoerente", () => {
  for (const esitiElementi of sequenze(3)) {
    for (const nonRiportati of [[], ["2a"]]) {
      const esito = esitoCasoDUso(esitiElementi.length, { esitiElementi, nonRiportati });
      if (esito === "coperto" || esito === "parzialmente coperto") {
        assert.ok(esitiElementi.includes("coerente") && !esitiElementi.includes("incoerente"), esitiElementi.join(", "));
      }
    }
  }
});

test("RF-42: il giudizio non conta il numero di elementi collegati, che decide solo la regola 2 di A9", () => {
  const g = { esitiElementi: ["coerente"] as const, nonRiportati: [] };
  for (const collegati of [1, 2, 7]) assert.equal(esitoCasoDUso(collegati, g), "coperto");
  assert.equal(esitoCasoDUso(0, g), "non coperto");
});

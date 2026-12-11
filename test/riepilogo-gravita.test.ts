// Discrepanze per gravità nel riepilogo di una verifica (RF-78). I test del riepilogo usavano solo verifiche con lo
// stesso numero di discrepanze per gravità: con due gravità, un conteggio che contasse quelle di gravità diversa dava
// lo stesso testo. Qui ogni gravità ha un numero diverso.

import { test } from "node:test";
import assert from "node:assert/strict";
import { GRAVITA, riepilogoVerifica, type Discrepanza, type Gravita, type Verifica } from "../src/verifiche.ts";

const VERIFICA: Verifica = {
  data: "2026-12-11T09:00:00.000Z",
  tipo: "change",
  ambito: "gestione-lista",
  esiti: [],
  discrepanze: [],
  avvisi: [],
};

function discrepanza(gravita: Gravita, i: number): Discrepanza {
  return { tipo: "comportamento diverso", gravita, descrizione: `UC${i + 1}` };
}

/** Riga «Discrepanze per gravità» del riepilogo della verifica con le gravità date. */
function rigaGravita(gravita: readonly Gravita[]): string {
  const riepilogo = riepilogoVerifica({ ...VERIFICA, discrepanze: gravita.map(discrepanza) });
  return riepilogo.split("\n").find((r) => r.startsWith("Discrepanze per gravità:")) ?? "";
}

test("RF-78: il riepilogo conta le discrepanze di ogni gravità anche quando i numeri sono diversi", () => {
  assert.equal(rigaGravita(["alta", "media", "alta"]), "Discrepanze per gravità: alta 2, media 1");
  assert.equal(rigaGravita(["media"]), "Discrepanze per gravità: alta 0, media 1");
  assert.equal(rigaGravita(["alta", "alta", "alta"]), "Discrepanze per gravità: alta 3, media 0");
});

test("RF-78: per ogni combinazione fino a tre discrepanze, ogni conteggio è quello della sua gravità", () => {
  const combinazioni: Gravita[][] = [[]];
  for (let n = 1; n <= 3; n++) {
    for (const prima of combinazioni.filter((c) => c.length === n - 1)) {
      for (const g of GRAVITA) combinazioni.push([...prima, g]);
    }
  }
  assert.equal(combinazioni.length, 15);
  for (const gravita of combinazioni) {
    const conteggi = new Map(
      rigaGravita(gravita)
        .replace("Discrepanze per gravità: ", "")
        .split(", ")
        .map((voce) => {
          const [nome, numero] = voce.split(" ");
          return [nome, Number(numero)] as const;
        }),
    );
    assert.deepEqual([...conteggi.keys()], [...GRAVITA], gravita.join(","));
    for (const g of GRAVITA) {
      assert.equal(conteggi.get(g), gravita.filter((x) => x === g).length, `${g} in ${gravita.join(",")}`);
    }
    assert.equal([...conteggi.values()].reduce((a, b) => a + b, 0), gravita.length, gravita.join(","));
  }
});

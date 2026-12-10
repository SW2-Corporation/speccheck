import { test } from "node:test";
import assert from "node:assert/strict";
import { changeDelComando, testoUltimaVerifica } from "../src/ultima-verifica.ts";
import { riepilogoVerifica, type Verifica } from "../src/verifiche.ts";

function verifica(data: string, ambito: string, esiti: readonly string[]): Verifica {
  return {
    data,
    tipo: "change",
    ambito,
    esiti: esiti.map((esito, i) => ({ id: `UC${i + 1}`, esito, motivazione: "motivo" })),
    discrepanze: [],
    avvisi: [],
  };
}

test("RV-36 una verifica del change senza esiti dei casi d'uso non è la sua ultima verifica (decisione 02)", () => {
  const giudicata = verifica("2026-12-01T10:00:00Z", "svuota-lista", ["coperto"]);
  const senzaEsiti = verifica("2026-12-02T10:00:00Z", "svuota-lista", []);
  assert.equal(testoUltimaVerifica([giudicata, senzaEsiti], "svuota-lista"), riepilogoVerifica(giudicata));
  assert.equal(testoUltimaVerifica([senzaEsiti], "svuota-lista"), "Nessuna verifica registrata del change svuota-lista.");
});

test("RV-36 basta un caso d'uso giudicato: una verifica con esiti «non giudicato» e altri esiti è l'ultima", () => {
  const prima = verifica("2026-12-01T10:00:00Z", "svuota-lista", ["coperto"]);
  const mista = verifica("2026-12-02T10:00:00Z", "svuota-lista", ["non giudicato", "incoerente"]);
  assert.equal(testoUltimaVerifica([prima, mista], "svuota-lista"), riepilogoVerifica(mista));
});

test("RV-35 senza argomento il comando mostra l'ultima verifica registrata anche se nessun caso d'uso è giudicato", () => {
  const giudicata = verifica("2026-12-01T10:00:00Z", "svuota-lista", ["coperto"]);
  const nonGiudicata = verifica("2026-12-02T10:00:00Z", "aggiungi-prodotto", ["non giudicato"]);
  assert.equal(testoUltimaVerifica([giudicata, nonGiudicata]), riepilogoVerifica(nonGiudicata));
});

test("RV-35 il nome del change si confronta per intero: un nome che ne contiene un altro non lo trova", () => {
  const registro = [verifica("2026-12-01T10:00:00Z", "svuota-lista", ["coperto"])];
  assert.equal(testoUltimaVerifica(registro, "svuota"), "Nessuna verifica registrata del change svuota.");
  assert.equal(testoUltimaVerifica(registro, "svuota-lista-2"), "Nessuna verifica registrata del change svuota-lista-2.");
});

test("RV-35 il nome del change dopo il comando ignora tabulazioni e a capo; il comando si toglie solo in testa", () => {
  assert.equal(changeDelComando("/speccheck-ultima-verifica\tsvuota-lista"), "svuota-lista");
  assert.equal(changeDelComando("\n/speccheck-ultima-verifica\n  svuota-lista\t\n"), "svuota-lista");
  assert.equal(changeDelComando("svuota-lista /speccheck-ultima-verifica"), "svuota-lista /speccheck-ultima-verifica");
  assert.equal(changeDelComando("/speccheck-ultima-verificaX svuota-lista"), "/speccheck-ultima-verificaX svuota-lista");
});

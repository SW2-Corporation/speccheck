import { test } from "node:test";
import assert from "node:assert/strict";
import { COMANDO_ULTIMA_VERIFICA, changeDelComando, testoUltimaVerifica } from "../src/ultima-verifica.ts";
import { riepilogoVerifica, type Verifica } from "../src/verifiche.ts";

function verifica(data: string, tipo: Verifica["tipo"], ambito: string, esito = "coperto"): Verifica {
  return {
    data,
    tipo,
    ambito,
    esiti: [{ id: "UC1", esito, motivazione: "motivo" }],
    discrepanze: [{ tipo: "caso d'uso non trovato nella proposta", gravita: "alta", descrizione: "UC2" }],
    avvisi: [],
  };
}

// in ordine di data, come le dà leggiVerifiche del Registro
const registro = [
  verifica("2026-12-01T10:00:00Z", "change", "aggiungi-prodotto"),
  verifica("2026-12-02T10:00:00Z", "change", "svuota-lista"),
  verifica("2026-12-03T10:00:00Z", "change", "aggiungi-prodotto", "non giudicato"),
  verifica("2026-12-04T10:00:00Z", "casi d'uso e requisiti", "progetto"),
];

test("RV-35 il comando si chiama /speccheck-ultima-verifica, come nella decisione 04", () => {
  assert.equal(COMANDO_ULTIMA_VERIFICA, "speccheck-ultima-verifica");
});

test("RV-35 senza argomento il comando mostra il riepilogo (RF-78) dell'ultima verifica registrata", () => {
  assert.equal(testoUltimaVerifica(registro), riepilogoVerifica(registro[3]!));
});

test("RV-35 con il nome di un change il comando mostra il riepilogo dell'ultima verifica del change (decisione 02)", () => {
  // la verifica del 3/12 ha solo esiti «non giudicato»: non è l'ultima verifica del change
  assert.equal(testoUltimaVerifica(registro, "aggiungi-prodotto"), riepilogoVerifica(registro[0]!));
  assert.equal(testoUltimaVerifica(registro, "svuota-lista"), riepilogoVerifica(registro[1]!));
});

test("RV-35 senza verifiche registrate, o senza verifiche del change, il comando lo dice", () => {
  assert.equal(testoUltimaVerifica([]), "Nessuna verifica registrata.");
  assert.equal(testoUltimaVerifica(registro, "condividi-lista"), "Nessuna verifica registrata del change condividi-lista.");
  assert.equal(testoUltimaVerifica([], "svuota-lista"), "Nessuna verifica registrata del change svuota-lista.");
});

test("RV-35 il nome del change è il testo dopo il comando, con o senza il nome del comando", () => {
  assert.equal(changeDelComando(""), undefined);
  assert.equal(changeDelComando("   "), undefined);
  assert.equal(changeDelComando(" svuota-lista \n"), "svuota-lista");
  assert.equal(changeDelComando("/speccheck-ultima-verifica svuota-lista"), "svuota-lista");
  assert.equal(changeDelComando("/speccheck-ultima-verifica"), undefined);
});

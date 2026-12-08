import { test } from "node:test";
import assert from "node:assert/strict";
import { esitoTentativo, TENTATIVI_MASSIMI } from "../src/tentativi-giudizio.ts";

const problemi = ["esito «quasi coerente» non ammesso", "citazione assente dai testi inviati"];

test("RF-56: una risposta che supera il controllo è accettata, sia la prima sia la nuova richiesta", () => {
  assert.deepEqual(esitoTentativo(1, []), { stato: "accettato" });
  assert.deepEqual(esitoTentativo(2, []), { stato: "accettato" });
});

test("RF-56: se la prima risposta non è accettata la richiesta si ripete una volta, indicando che cosa non va", () => {
  assert.deepEqual(esitoTentativo(1, problemi), { stato: "da ripetere", problemi });
});

test("RF-57: se anche la seconda risposta non è accettata il giudizio non è ottenuto, con il motivo", () => {
  const esito = esitoTentativo(2, problemi);
  assert.equal(esito.stato, "non ottenuto");
  assert.ok(esito.stato === "non ottenuto" && problemi.every((p) => esito.motivo.includes(p)), "il motivo elenca i problemi");
  assert.ok(!("problemi" in esito), "nessuna nuova richiesta dopo la seconda risposta");
});

test("RF-56: oltre la seconda risposta non ci sono altri tentativi", () => {
  assert.equal(TENTATIVI_MASSIMI, 2);
  for (const tentativo of [0, 3, 1.5, Number.NaN]) {
    assert.throws(() => esitoTentativo(tentativo, []), RangeError, `tentativo ${tentativo}`);
  }
});

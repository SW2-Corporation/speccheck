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

test("RF-56: un tentativo fuori dall'intervallo è rifiutato anche quando la risposta ha problemi", () => {
  for (const tentativo of [0, 3, -1, Number.POSITIVE_INFINITY]) {
    assert.throws(() => esitoTentativo(tentativo, problemi), /RF-56/, `tentativo ${tentativo}`);
  }
});

test("RF-56, RF-57: nuova richiesta e motivo riportano i problemi nell'ordine del controllo", () => {
  const tre = ["primo problema", "secondo problema", "terzo problema"];
  assert.deepEqual(esitoTentativo(1, tre), { stato: "da ripetere", problemi: tre });
  const esito = esitoTentativo(2, tre);
  assert.ok(esito.stato === "non ottenuto");
  assert.ok(esito.motivo.endsWith(": primo problema; secondo problema; terzo problema"), esito.motivo);
});

test("RF-57: con un solo problema il motivo finisce con quel problema, senza separatori in più", () => {
  assert.deepEqual(esitoTentativo(1, ["citazione assente"]), { stato: "da ripetere", problemi: ["citazione assente"] });
  const esito = esitoTentativo(2, ["citazione assente"]);
  assert.ok(esito.stato === "non ottenuto");
  assert.ok(esito.motivo.endsWith(": citazione assente"), esito.motivo);
  assert.ok(!esito.motivo.includes(";"), esito.motivo);
});

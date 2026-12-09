import { test } from "node:test";
import assert from "node:assert/strict";
import { controllaLimite, LIMITE_CARATTERI_RICHIESTA } from "../src/limite-richiesta.ts";

test("RF-58: il limite è di 32.000 caratteri", () => {
  assert.equal(LIMITE_CARATTERI_RICHIESTA, 32_000);
});

test("RF-58: una richiesta con i testi al limite parte", () => {
  assert.deepEqual(controllaLimite(["a".repeat(LIMITE_CARATTERI_RICHIESTA)]), {
    stato: "entro il limite",
    caratteri: LIMITE_CARATTERI_RICHIESTA,
  });
  assert.deepEqual(controllaLimite([]), { stato: "entro il limite", caratteri: 0 });
});

test("RF-58: oltre il limite di un carattere la richiesta non parte e il giudizio non è ottenuto, con il motivo", () => {
  const esito = controllaLimite(["a".repeat(LIMITE_CARATTERI_RICHIESTA + 1)]);
  assert.equal(esito.stato, "non ottenuto");
  assert.equal(esito.caratteri, LIMITE_CARATTERI_RICHIESTA + 1);
  assert.ok(esito.stato === "non ottenuto" && esito.motivo.includes("32001") && esito.motivo.includes("32000"));
});

test("RF-58: si contano tutti i testi della richiesta, sommati", () => {
  const meta = "b".repeat(LIMITE_CARATTERI_RICHIESTA / 2);
  assert.equal(controllaLimite([meta, meta]).stato, "entro il limite");
  assert.equal(controllaLimite([meta, meta, "c"]).stato, "non ottenuto");
});

test("RF-58: i caratteri sono code point Unicode, anche fuori dal piano di base", () => {
  // il primo occupa due unità UTF-16 ma è un solo carattere; una lettera con l'accento combinante sono due code point
  assert.equal(controllaLimite(["𝒜𝒜"]).caratteri, 2);
  assert.equal(controllaLimite(["e\u0300"]).caratteri, 2);
  assert.equal(controllaLimite(["𝒜".repeat(LIMITE_CARATTERI_RICHIESTA)]).stato, "entro il limite");
});

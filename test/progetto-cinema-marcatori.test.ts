// Marcatori nel codice del progetto di prova cinema (decisione 05, «Codice e test»): danno i numeri di RF-16 e il
// tempo di lettura di RP-1 su un progetto con codice e marcatori, come lo leggerà il controllo degli ingressi.

import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { leggiIngressi } from "../src/ingressi.ts";

const CINEMA = path.resolve(import.meta.dirname, "..", "esempi", "progetto-cinema");

test("RF-16 RF-27 RF-28 il codice di esempi/progetto-cinema ha un marcatore per ogni requisito che realizza", async () => {
  const esito = await leggiIngressi(CINEMA);
  if (esito.stato !== "letti") return assert.fail(`lettura non riuscita: ${esito.stato}`);
  assert.deepEqual(
    esito.ingressi.marcatori.map((m) => `${m.requisito} ${m.file}:${m.riga} ${m.tipo} ${m.primaRiga}-${m.ultimaRiga}`),
    [
      "RF-1 codice/auth-service.ts:18 commento 20-26",
      "RF-3 codice/biglietteria-service.ts:30 commento 32-37",
      "RF-4 codice/biglietteria-service.ts:39 commento 44-70",
      "RF-5 codice/biglietteria-service.ts:72 commento 74-84",
      "RF-2 codice/proiezioni-service.ts:35 commento 37-45",
    ],
  );
});

test("RF-35 i marcatori di esempi/progetto-cinema citano solo requisiti delle specifiche", async () => {
  const esito = await leggiIngressi(CINEMA);
  if (esito.stato !== "letti") return assert.fail(`lettura non riuscita: ${esito.stato}`);
  assert.deepEqual(
    esito.ingressi.discrepanze.filter((d) => d.tipo === "requisito di un marcatore inesistente"),
    [],
  );
});

test("RP-1 la lettura degli ingressi di esempi/progetto-cinema termina entro 5 secondi", async () => {
  const inizio = performance.now();
  const esito = await leggiIngressi(CINEMA);
  const durata = performance.now() - inizio;
  assert.equal(esito.stato, "letti");
  assert.ok(durata < 5000, `lettura in ${Math.round(durata)} ms`);
});

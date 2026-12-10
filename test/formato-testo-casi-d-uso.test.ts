import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiTesti, leggiTesto } from "../src/testo-casi-d-uso.ts";

// RV-11: il testo di un caso d'uso senza lo scenario principale è un errore di lettura con file e riga.
const DESCRIZIONE = "## Descrizione\n\n- Attore principale: Utente.\n- Attori secondari: Nessuno.";
const SCENARIO = "## Scenario principale\n\n1. L'Utente chiede di autenticarsi.\n2. Il sistema autentica l'Utente.";
const TERMINI = "## Termini\n\n- **Utente**: persona registrata nel sistema.";
const SENZA_SCENARIO = "manca la sezione «## Scenario principale» del modello dei casi d'uso";

test("@req RV-11 testo senza scenario principale: errore con il file e la riga del titolo, il resto si legge", () => {
  const testo = ["", "", "# UC2 Autenticarsi", "", DESCRIZIONE, "", TERMINI].join("\n");
  const { testi, errori } = leggiTesto({ file: "casi-d-uso/UC2.md", testo });
  assert.deepEqual(errori, [{ file: "casi-d-uso/UC2.md", riga: 3, motivo: SENZA_SCENARIO }]);
  assert.equal(testi.length, 1);
  assert.deepEqual(testi[0]?.passi, []);
  assert.deepEqual(
    testi[0]?.voci.map((v) => v.nome),
    ["Attore principale", "Attori secondari"],
  );
});

test("@req RV-11 tra più file l'errore riguarda solo il file senza scenario principale", () => {
  const completo = ["# UC1 Registrarsi", "", DESCRIZIONE, "", SCENARIO, "", TERMINI].join("\n");
  const senzaScenario = ["# UC2 Autenticarsi", "", DESCRIZIONE, "", TERMINI].join("\n");
  const { testi, errori } = leggiTesti([
    { file: "a.md", testo: completo },
    { file: "b.md", testo: senzaScenario },
  ]);
  assert.deepEqual(errori, [{ file: "b.md", riga: 1, motivo: SENZA_SCENARIO }]);
  assert.deepEqual(
    testi.map((t) => [t.id, t.passi.length]),
    [
      ["UC1", 2],
      ["UC2", 0],
    ],
  );
});

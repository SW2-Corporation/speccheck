import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiTesto } from "../src/testo-casi-d-uso.ts";

const FILE = "casi-d-uso/UC2-autenticarsi.md";
const DESCRIZIONE = ["## Descrizione", "", "- Attore principale: Utente."];
const SCENARIO = ["## Scenario principale", "", "1. L'Utente chiede di autenticarsi."];
const TERMINI = ["## Termini", "", "- **Utente**: persona registrata nel sistema."];
const leggi = (...righe: string[]) => leggiTesto({ file: FILE, testo: righe.join("\n") });

test("@req RF-24 fine riga del vecchio Mac (solo CR) e spazi in coda al titolo: si legge come il testo normale", () => {
  const { testi, errori } = leggiTesto({
    file: FILE,
    testo: ["# UC2 Autenticarsi \t", "", ...DESCRIZIONE, ...SCENARIO, ...TERMINI].join("\r"),
  });
  assert.deepEqual(errori, []);
  assert.deepEqual([testi[0]?.id, testi[0]?.nome, testi[0]?.passi.length], ["UC2", "Autenticarsi", 1]);
});

test("@req RF-25 una sezione fuori dal modello e il testo prima della prima sezione non si leggono e non sono errori", () => {
  const { testi, errori } = leggi(
    "# UC2 Autenticarsi",
    "Testo introduttivo prima delle sezioni.",
    ...DESCRIZIONE,
    "## Note",
    "Testo libero fuori dal modello.",
    ...SCENARIO,
    ...TERMINI,
  );
  assert.deepEqual(errori, []);
  assert.deepEqual(testi[0]?.voci, [{ nome: "Attore principale", testo: "Utente." }]);
  assert.deepEqual(testi[0]?.passi, [{ numero: 1, testo: "L'Utente chiede di autenticarsi." }]);
});

test("@req RF-25 righe di soli spazi o tabulazioni dentro una sezione non sono errori", () => {
  const { testi, errori } = leggi("# UC2 Autenticarsi", "", ...DESCRIZIONE, "   ", "\t", ...SCENARIO, ...TERMINI);
  assert.deepEqual(errori, []);
  assert.equal(testi[0]?.voci.length, 1);
});

test("@req RF-30 file vuoto: nessun testo e l'errore del titolo mancante alla riga 1", () => {
  const { testi, errori } = leggiTesto({ file: FILE, testo: "" });
  assert.deepEqual(testi, []);
  assert.deepEqual(errori, [{ file: FILE, riga: 1, motivo: "manca il titolo «# UCn Titolo» del modello dei casi d'uso" }]);
});

test("@req RF-30 una sezione ripetuta è un errore sul titolo ripetuto; si legge la prima", () => {
  const { testi, errori } = leggi(
    "# UC2 Autenticarsi",
    "",
    ...DESCRIZIONE,
    ...SCENARIO,
    ...TERMINI,
    "## Descrizione",
    "",
    "- Attori secondari: Nessuno.",
  );
  assert.deepEqual(errori, [
    { file: FILE, riga: 12, motivo: "la sezione «## Descrizione» compare più volte: si legge solo la prima" },
  ]);
  assert.deepEqual(testi[0]?.voci, [{ nome: "Attore principale", testo: "Utente." }]);
});

test("@req RF-24 un titolo «# UCn» dentro un blocco di codice prima del titolo vero non è il titolo", () => {
  const { testi, errori } = leggi("```", "# UC9 Esempio nel blocco", "```", "# UC2 Autenticarsi", "", ...DESCRIZIONE, ...SCENARIO, ...TERMINI);
  assert.deepEqual(errori, []);
  assert.deepEqual([testi[0]?.id, testi[0]?.nome, testi[0]?.riga], ["UC2", "Autenticarsi", 4]);
});

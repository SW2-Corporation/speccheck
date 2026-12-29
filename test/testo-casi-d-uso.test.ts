import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { leggiTesti, leggiTesto } from "../src/testo-casi-d-uso.ts";

const ESEMPIO = "modello-casi-d-uso/esempio/UC1-prenotare-un-posto.md";
const esempio = readFileSync(join(import.meta.dirname, "..", ESEMPIO), "utf8");

/** File dei casi d'uso secondo il modello di speccheck#1, con le sezioni date dopo il titolo. */
const fileCon = (...sezioni: string[]) => ["# UC2 Autenticarsi", "", ...sezioni].join("\n");
const DESCRIZIONE = "## Descrizione\n\n- Attore principale: Utente.\n- Attori secondari: Nessuno.";
const SCENARIO = "## Scenario principale\n\n1. L'Utente chiede di autenticarsi.\n2. Il sistema autentica l'Utente.";
const TERMINI = "## Termini\n\n- **Utente**: persona registrata nel sistema.";

test("@req RF-24 @req RF-25 @req RV-11 legge titolo, voci, passi, scenari alternativi e di errore, relazioni e termini dell'esempio del modello", () => {
  const { testi, errori } = leggiTesto({ file: ESEMPIO, testo: esempio });
  assert.deepEqual(errori, []);
  assert.equal(testi.length, 1);
  const [uc1] = testi;
  assert.ok(uc1);
  assert.deepEqual([uc1.id, uc1.nome, uc1.file, uc1.riga], ["UC1", "Prenotare un posto", ESEMPIO, 1]);
  assert.deepEqual(
    uc1.voci.map((v) => v.nome),
    ["Attore principale", "Attori secondari", "Precondizioni", "Postcondizioni"],
  );
  assert.deepEqual(uc1.voci[0], { nome: "Attore principale", testo: "Studente." });
  assert.deepEqual(
    uc1.passi.map((p) => p.numero),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
  assert.deepEqual(uc1.passi[1], { numero: 2, testo: "Lo Studente si autentica con UC2 Autenticarsi." });
  assert.deepEqual(
    uc1.scenariAlternativi.map((s) => s.id),
    ["4a", "5a"],
  );
  assert.match(uc1.scenariAlternativi[1]?.testo ?? "", /Punto di estensione «nessun posto libero»\. Il caso d'uso riprende dal passo 4\.$/);
  assert.deepEqual(uc1.scenariDiErrore, [
    { id: "2a", testo: "Se lo Studente non si autentica, il caso d'uso termina senza prenotazione." },
  ]);
  assert.match(uc1.relazioni, /^- Include UC2 Autenticarsi, al passo 2\.\n/);
  assert.match(uc1.termini, /^- \*\*Utente\*\*: persona registrata nel sistema\.\n/);
});

test("@req RF-24 legge l'identificativo di un sotto-caso d'uso dal titolo", () => {
  const testo = ["# UC1.1 Scegliere la fascia oraria", "", DESCRIZIONE, "", SCENARIO, "", TERMINI].join("\n");
  const [letto] = leggiTesto({ file: "casi-d-uso/UC1.1.md", testo }).testi;
  assert.deepEqual([letto?.id, letto?.nome], ["UC1.1", "Scegliere la fascia oraria"]);
});

test("@req RF-25 sezioni facoltative assenti: nessuno scenario alternativo, relazioni vuote, nessun errore", () => {
  const { testi, errori } = leggiTesto({ file: "f.md", testo: fileCon(DESCRIZIONE, SCENARIO, TERMINI) });
  assert.deepEqual(errori, []);
  assert.deepEqual([testi[0]?.scenariAlternativi, testi[0]?.scenariDiErrore, testi[0]?.relazioni], [[], [], ""]);
  assert.deepEqual(testi[0]?.voci, [
    { nome: "Attore principale", testo: "Utente." },
    { nome: "Attori secondari", testo: "Nessuno." },
  ]);
});

test("@req RF-25 voci in grassetto e scenari senza grassetto si leggono come nel modello", () => {
  const testo = fileCon(
    "## Descrizione\n\n- **Attore principale**: Utente.",
    SCENARIO,
    "## Scenari alternativi\n\n- 1a. Se l'Utente annulla, il caso d'uso termina.",
    TERMINI,
  );
  const { testi, errori } = leggiTesto({ file: "f.md", testo });
  assert.deepEqual(errori, []);
  assert.deepEqual(testi[0]?.voci, [{ nome: "Attore principale", testo: "Utente." }]);
  assert.deepEqual(testi[0]?.scenariAlternativi, [{ id: "1a", testo: "Se l'Utente annulla, il caso d'uso termina." }]);
});

const ERRORE = "## Scenari di errore\n\n- **1b.** Se l'Utente annulla, il caso d'uso termina senza autenticazione.";

test("@req RF-25 @req RV-11 gli scenari di errore si leggono dopo gli alternativi, con la stessa forma anche senza grassetto", () => {
  const testo = fileCon(
    DESCRIZIONE,
    SCENARIO,
    "## Scenari alternativi\n\n- **2a.** Se la password è scaduta, il sistema chiede di cambiarla. Il caso d'uso riprende dal passo 2.",
    "## Scenari di errore\n\n- **1b.** Se l'Utente annulla, il caso d'uso termina senza autenticazione.\n- 2b. Se le credenziali sono errate, il caso d'uso termina senza autenticazione.",
    TERMINI,
  );
  const { testi, errori } = leggiTesto({ file: "f.md", testo });
  assert.deepEqual(errori, []);
  assert.deepEqual(testi[0]?.scenariAlternativi.map((s) => s.id), ["2a"]);
  assert.deepEqual(testi[0]?.scenariDiErrore, [
    { id: "1b", testo: "Se l'Utente annulla, il caso d'uso termina senza autenticazione." },
    { id: "2b", testo: "Se le credenziali sono errate, il caso d'uso termina senza autenticazione." },
  ]);
});

test("@req RF-25 una sezione degli scenari di errore vuota è valida e non dà scenari", () => {
  const { testi, errori } = leggiTesto({ file: "f.md", testo: fileCon(DESCRIZIONE, SCENARIO, "## Scenari di errore", TERMINI) });
  assert.deepEqual(errori, []);
  assert.deepEqual(testi[0]?.scenariDiErrore, []);
});

test("@req RF-30 @req RV-11 uno scenario di errore senza il numero del passo è un errore con la sua riga e non si legge", () => {
  const testo = fileCon(DESCRIZIONE, SCENARIO, "## Scenari di errore\n\n- **b.** Se l'Utente annulla, termina.\n- **2b.** Se le credenziali sono errate, termina.", TERMINI);
  const { testi, errori } = leggiTesto({ file: "f.md", testo });
  assert.deepEqual(errori, [
    { file: "f.md", riga: 13, motivo: "la riga della sezione «## Scenari di errore» non è nella forma «- **na.** Scenario» del modello" },
  ]);
  assert.deepEqual(testi[0]?.scenariDiErrore.map((s) => s.id), ["2b"]);
});

test("@req RF-30 @req RV-11 la lettera di uno scenario è unica tra alternativi e di errore: il secondo non si legge", () => {
  const testo = fileCon(
    DESCRIZIONE,
    SCENARIO,
    "## Scenari alternativi\n\n- **1b.** Se l'Utente chiede aiuto, il sistema lo mostra. Il caso d'uso riprende dal passo 1.\n- **1b.** Se l'Utente chiede di nuovo aiuto, riprende dal passo 1.",
    ERRORE,
    TERMINI,
  );
  const { testi, errori } = leggiTesto({ file: "f.md", testo });
  assert.deepEqual(errori, [
    { file: "f.md", riga: 14, motivo: "lo scenario «1b» compare più volte tra scenari alternativi e di errore: si legge solo il primo" },
    { file: "f.md", riga: 17, motivo: "lo scenario «1b» compare più volte tra scenari alternativi e di errore: si legge solo il primo" },
  ]);
  assert.deepEqual(testi[0]?.scenariAlternativi.map((s) => s.id), ["1b"]);
  assert.deepEqual(testi[0]?.scenariDiErrore, []);
});

test("@req RF-30 senza il titolo «# UCn Titolo» il testo non si legge e l'errore ha la riga", () => {
  assert.deepEqual(leggiTesto({ file: "a.md", testo: DESCRIZIONE }), {
    testi: [],
    errori: [{ file: "a.md", riga: 1, motivo: "manca il titolo «# UCn Titolo» del modello dei casi d'uso" }],
  });
  const { testi, errori } = leggiTesto({ file: "b.md", testo: "\n\n# Prenotare un posto\n" });
  assert.deepEqual(testi, []);
  assert.deepEqual(
    errori.map((e) => [e.file, e.riga]),
    [["b.md", 3]],
  );
});

test("@req RF-30 sezioni obbligatorie mancanti: un errore per sezione sulla riga del titolo, il resto si legge", () => {
  const { testi, errori } = leggiTesto({ file: "f.md", testo: fileCon(SCENARIO) });
  assert.deepEqual(errori, [
    { file: "f.md", riga: 1, motivo: "manca la sezione «## Descrizione» del modello dei casi d'uso" },
    { file: "f.md", riga: 1, motivo: "manca la sezione «## Termini» del modello dei casi d'uso" },
  ]);
  assert.equal(testi[0]?.passi.length, 2);
});

test("@req RF-30 una riga fuori forma è un errore con la sua riga e non si legge; le altre sì", () => {
  const testo = fileCon(
    "## Descrizione\n\n- Attore principale Utente.",
    "## Scenario principale\n\n1. L'Utente chiede di autenticarsi.\nIl sistema autentica l'Utente.",
    "## Scenari alternativi\n\n- **a.** Se l'Utente annulla, termina.",
    TERMINI,
  );
  const { testi, errori } = leggiTesto({ file: "f.md", testo });
  assert.deepEqual(errori, [
    { file: "f.md", riga: 5, motivo: "la riga della sezione «## Descrizione» non è nella forma «- Voce: testo» del modello" },
    { file: "f.md", riga: 9, motivo: "la riga della sezione «## Scenario principale» non è nella forma «n. Passo» del modello" },
    {
      file: "f.md",
      riga: 12,
      motivo: "la riga della sezione «## Scenari alternativi» non è nella forma «- **na.** Scenario» del modello",
    },
  ]);
  assert.deepEqual(testi[0]?.voci, []);
  assert.deepEqual(testi[0]?.passi, [{ numero: 1, testo: "L'Utente chiede di autenticarsi." }]);
  assert.deepEqual(testi[0]?.scenariAlternativi, []);
});

test("@req RF-24 un titolo «##» dentro il blocco del diagramma non apre una sezione; fine riga CRLF", () => {
  const testo = fileCon("## Diagramma", "", "```mermaid", "## Scenario principale", "```", DESCRIZIONE, SCENARIO, TERMINI);
  const { testi, errori } = leggiTesto({ file: "f.md", testo: testo.replace(/\n/g, "\r\n") });
  assert.deepEqual(errori, []);
  assert.equal(testi[0]?.passi.length, 2);
});

test("@req RF-30 @req RQ-1 più file: un errore non ferma gli altri, ordine dei file mantenuto, lettura ripetibile", () => {
  const files = [
    { file: "casi-d-uso/a.md", testo: "senza titolo" },
    { file: "casi-d-uso/b.md", testo: fileCon(DESCRIZIONE, SCENARIO, TERMINI) },
    { file: "casi-d-uso/c.md", testo: esempio },
  ];
  const letti = leggiTesti(files);
  assert.deepEqual(
    letti.testi.map((t) => [t.file, t.id]),
    [
      ["casi-d-uso/b.md", "UC2"],
      ["casi-d-uso/c.md", "UC1"],
    ],
  );
  assert.deepEqual(
    letti.errori.map((e) => e.file),
    ["casi-d-uso/a.md"],
  );
  assert.deepEqual(leggiTesti(files), letti);
});

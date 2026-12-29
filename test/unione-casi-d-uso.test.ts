import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { leggiCasiDUsoUniti, unisciCasiDUso } from "../src/casi-d-uso.ts";
import type { CasoDUsoNelDiagramma, DiagrammiLetti } from "../src/diagrammi-casi-d-uso.ts";
import type { TestiLetti, TestoCasoDUso } from "../src/testo-casi-d-uso.ts";

const ESEMPIO = "modello-casi-d-uso/esempio/UC1-prenotare-un-posto.md";
const esempio = readFileSync(join(import.meta.dirname, "..", ESEMPIO), "utf8");

const caso = (id: string, nome: string, file: string, riga: number): CasoDUsoNelDiagramma => ({ id, nome, file, riga });
const diagrammi = (casiDUso: CasoDUsoNelDiagramma[], altro: Partial<DiagrammiLetti> = {}): DiagrammiLetti => ({
  attori: [],
  casiDUso,
  relazioni: [],
  errori: [],
  ...altro,
});
const testo = (id: string, nome: string, file: string, riga = 1): TestoCasoDUso => ({
  id,
  nome,
  file,
  riga,
  voci: [],
  passi: [],
  scenariAlternativi: [],
  scenariDiErrore: [],
  relazioni: "",
  termini: "",
});
const testi = (...elenco: TestoCasoDUso[]): TestiLetti => ({ testi: elenco, errori: [] });

test("@req RF-23 lo stesso identificativo con lo stesso nome, a meno degli spazi, dà un solo caso d'uso con tutte le occorrenze", () => {
  const letti = unisciCasiDUso(
    diagrammi([caso("UC1", "Prenotare  un posto ", "b.md", 7), caso("UC1", "Prenotare un posto", "a.md", 9)]),
    testi(testo("UC1", "Prenotare un posto", "c.md")),
  );
  assert.deepEqual(letti.casiDUso, [
    {
      id: "UC1",
      nome: "Prenotare un posto",
      occorrenze: [
        { file: "a.md", riga: 9, nome: "Prenotare un posto" },
        { file: "b.md", riga: 7, nome: "Prenotare  un posto " },
      ],
    },
  ]);
});

test("@req RF-23 il caso d'uso unito prende il nome dal titolo del testo", () => {
  const letti = unisciCasiDUso(
    diagrammi([caso("UC2", "Autenticarsi", "a.md", 3)]),
    testi(testo("UC2", " Autenticarsi", "z.md"), testo("UC2", "Autenticarsi ", "b.md")),
  );
  assert.deepEqual(
    letti.casiDUso.map((c) => [c.id, c.nome]),
    [["UC2", "Autenticarsi "]],
    "il primo testo in ordine di file",
  );
});

test("@req RF-23 senza testo il nome viene dalla prima occorrenza in ordine di file e riga", () => {
  const letti = unisciCasiDUso(
    diagrammi([caso("UC3", "Iscriversi  alla lista", "b.md", 2), caso("UC3", "Iscriversi alla lista", "a.md", 12)]),
    testi(),
  );
  assert.deepEqual(
    letti.casiDUso.map((c) => [c.id, c.nome, c.occorrenze.length]),
    [["UC3", "Iscriversi alla lista", 2]],
  );
});

test("@req RF-23 @req RF-31 con nomi diversi i casi d'uso non si uniscono e le occorrenze restano distinte", () => {
  const letti = unisciCasiDUso(
    diagrammi([caso("UC1", "Prenotare un posto", "a.md", 5), caso("UC1", "Annullare una prenotazione", "b.md", 4)]),
    testi(testo("UC1", "Prenotare un posto", "a.md")),
  );
  assert.deepEqual(letti.casiDUso, [
    { id: "UC1", nome: "Prenotare un posto", occorrenze: [{ file: "a.md", riga: 5, nome: "Prenotare un posto" }] },
    {
      id: "UC1",
      nome: "Annullare una prenotazione",
      occorrenze: [{ file: "b.md", riga: 4, nome: "Annullare una prenotazione" }],
    },
  ]);
});

test("@req RF-23 un testo senza occorrenze nei diagrammi resta solo tra i testi", () => {
  const solo = testo("UC9", "Esportare i dati", "a.md");
  const letti = unisciCasiDUso(diagrammi([]), testi(solo));
  assert.deepEqual(letti.casiDUso, []);
  assert.deepEqual(letti.testi, [solo]);
});

test("@req RF-23 attori uniti per identificativo, relazioni senza ripetizioni, errori in ordine di file e riga", () => {
  const letti = unisciCasiDUso(
    diagrammi([], {
      attori: [
        { id: "Studente", nome: "Studente" },
        { id: "Utente", nome: "Utente" },
        { id: "Studente", nome: "Studente" },
      ],
      relazioni: [
        { tipo: "associazione", da: "Studente", a: "UC1", file: "a.md" },
        { tipo: "associazione", da: "Studente", a: "UC1", file: "a.md" },
        { tipo: "associazione", da: "Studente", a: "UC1", file: "b.md" },
      ],
      errori: [{ file: "b.md", riga: 3, motivo: "riga del diagramma non valida" }],
    }),
    { testi: [], errori: [{ file: "a.md", riga: 8, motivo: "manca la sezione «## Termini»" }] },
  );
  assert.deepEqual(
    letti.attori.map((a) => a.id),
    ["Studente", "Utente"],
  );
  assert.deepEqual(
    letti.relazioni.map((r) => r.file),
    ["a.md", "b.md"],
  );
  assert.deepEqual(
    letti.errori.map((e) => [e.file, e.riga]),
    [
      ["a.md", 8],
      ["b.md", 3],
    ],
  );
});

test("@req RF-23 l'esempio del modello: diagramma e testo di UC1 danno un solo caso d'uso", async () => {
  const letti = await leggiCasiDUsoUniti([{ file: ESEMPIO, testo: esempio }]);
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(
    letti.casiDUso.map((c) => [c.id, c.nome, c.occorrenze.length]),
    [
      ["UC1", "Prenotare un posto", 1],
      ["UC2", "Autenticarsi", 1],
      ["UC3", "Iscriversi alla lista d'attesa", 1],
    ],
  );
  assert.deepEqual(
    letti.testi.map((t) => t.id),
    ["UC1"],
  );
});

test("@req RF-23 il nome viene dal titolo del testo anche quando l'unica occorrenza ha spazi doppi nel mezzo", () => {
  const letti = unisciCasiDUso(
    diagrammi([caso("UC5", "Rinnovare  il  prestito", "a.md", 2)]),
    testi(testo("UC5", "Rinnovare il prestito", "UC5.md")),
  );
  assert.deepEqual(letti.casiDUso.map((c) => [c.id, c.nome]), [["UC5", "Rinnovare il prestito"]]);
});

test("@req RF-23 una tabulazione nel nome vale come uno spazio: le due occorrenze si uniscono", () => {
  const letti = unisciCasiDUso(
    diagrammi([caso("UC4", "Restituire\tun libro", "a.md", 3), caso("UC4", "Restituire un libro", "b.md", 5)]),
    testi(),
  );
  assert.deepEqual(
    letti.casiDUso.map((c) => [c.id, c.occorrenze.map((o) => o.file)]),
    [["UC4", ["a.md", "b.md"]]],
  );
});

test("@req RQ-1 nello stesso file casi d'uso e occorrenze seguono l'ordine di riga, non quello ricevuto", () => {
  const letti = unisciCasiDUso(
    diagrammi([caso("UC2", "Restituire", "a.md", 9), caso("UC1", "Prestare", "a.md", 4), caso("UC2", "Restituire", "a.md", 6)]),
    testi(),
  );
  assert.deepEqual(
    letti.casiDUso.map((c) => [c.id, c.occorrenze.map((o) => o.riga)]),
    [
      ["UC1", [4]],
      ["UC2", [6, 9]],
    ],
  );
});

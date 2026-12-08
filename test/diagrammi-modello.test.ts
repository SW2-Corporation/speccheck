import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { leggiDiagramma } from "../src/diagrammi-casi-d-uso.ts";

// RV-10: i diagrammi scritti secondo il modello dei casi d'uso (modello-casi-d-uso/modello.md, speccheck#1) si
// leggono senza errori. L'esempio del modello è la prova: se il modello o il lettore cambiano, il test lo segnala.
const MODELLO = join(import.meta.dirname, "..", "modello-casi-d-uso");
const FILE = "casi-d-uso/UC1-prenotare-un-posto.md";
const testo = readFileSync(join(MODELLO, "esempio", "UC1-prenotare-un-posto.md"), "utf8");

/** Riga (da 1) della prima riga del file che, senza spazi iniziali, comincia con `inizio`. */
const riga = (inizio: string) => testo.split(/\r?\n/).findIndex((r) => r.trimStart().startsWith(inizio)) + 1;

test("RV-10 RF-19 l'esempio del modello dà attori e casi d'uso senza errori di lettura", async () => {
  const letti = await leggiDiagramma({ file: FILE, testo });
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(letti.attori, [
    { id: "Studente", nome: "Studente" },
    { id: "Utente", nome: "Utente" },
    { id: "ServizioPosta", nome: "Servizio di posta dell'ateneo" },
  ]);
  assert.deepEqual(letti.casiDUso, [
    { id: "UC1", nome: "Prenotare un posto", file: FILE, riga: riga('UC1("') },
    { id: "UC2", nome: "Autenticarsi", file: FILE, riga: riga('UC2("') },
    { id: "UC3", nome: "Iscriversi alla lista d'attesa", file: FILE, riga: riga('UC3("') },
  ]);
});

test("RV-10 RF-20 RF-21 RF-22 l'esempio del modello dà associazioni, inclusione, estensione e generalizzazione", async () => {
  const { relazioni } = await leggiDiagramma({ file: FILE, testo });
  assert.deepEqual(
    relazioni.map(({ tipo, da, a }) => [tipo, da, a]),
    [
      ["generalizzazione", "Studente", "Utente"],
      ["associazione", "Studente", "UC1"],
      ["associazione", "UC1", "ServizioPosta"],
      ["associazione", "Utente", "UC2"],
      ["inclusione", "UC1", "UC2"],
      ["estensione", "UC3", "UC1"],
    ],
  );
});

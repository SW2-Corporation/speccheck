// RF-31 con i nomi dei casi d'uso: risposta del Progettista in SW2-Corporation/docs#215, punto 3.
import { test } from "node:test";
import assert from "node:assert/strict";
import { calcolaDiscrepanzeIngressi, type IngressiLetti } from "../src/discrepanze.ts";

const VUOTI: IngressiLetti = { casiNeiDiagrammi: [], sezioniDiTesto: [], requisiti: [] };

test("RF-31 unisce lo stesso identificativo con nomi uguali a meno degli spazi", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [
      { id: "UC1", nome: "Prestare un libro", file: "casi-d-uso/prestiti.md", riga: 3 },
      { id: "UC1", nome: " Prestare  un\tlibro ", file: "casi-d-uso/generale.md", riga: 5 },
    ],
    sezioniDiTesto: [{ id: "UC1", nome: "Prestare un\nlibro", file: "casi-d-uso/prestiti.md", riga: 12 }],
  });
  assert.deepEqual(discrepanze, []);
});

test("RF-31 segnala nomi diversi in due diagrammi, con le posizioni di tutte le occorrenze", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [
      { id: "UC1", nome: "Prestare un libro", file: "casi-d-uso/prestiti.md", riga: 3 },
      { id: "UC1", nome: "Restituire un libro", file: "casi-d-uso/generale.md", riga: 5 },
    ],
    sezioniDiTesto: [{ id: "UC1", file: "casi-d-uso/prestiti.md", riga: 12 }],
  });
  assert.deepEqual(discrepanze, [
    {
      tipo: "identificativo duplicato",
      identificativi: ["UC1"],
      posizioni: [
        { file: "casi-d-uso/generale.md", riga: 5 },
        { file: "casi-d-uso/prestiti.md", riga: 3 },
        { file: "casi-d-uso/prestiti.md", riga: 12 },
      ],
    },
  ]);
});

test("RF-31 segnala un nome del diagramma diverso dal titolo del testo", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [{ id: "UC2", nome: "Cercare un libro", file: "casi-d-uso/ricerca.md", riga: 4 }],
    sezioniDiTesto: [{ id: "UC2", nome: "Cercare un autore", file: "casi-d-uso/ricerca.md", riga: 20 }],
  });
  assert.deepEqual(discrepanze, [
    {
      tipo: "identificativo duplicato",
      identificativi: ["UC2"],
      posizioni: [
        { file: "casi-d-uso/ricerca.md", riga: 4 },
        { file: "casi-d-uso/ricerca.md", riga: 20 },
      ],
    },
  ]);
});

test("RF-31 dà una sola discrepanza con due sezioni di testo e nomi diversi", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [{ id: "UC3", nome: "Prenotare un libro", file: "casi-d-uso/prenotazioni.md", riga: 2 }],
    sezioniDiTesto: [
      { id: "UC3", nome: "Prenotare un libro", file: "casi-d-uso/prenotazioni.md", riga: 9 },
      { id: "UC3", nome: "Annullare una prenotazione", file: "casi-d-uso/annullamenti.md", riga: 7 },
    ],
  });
  assert.deepEqual(discrepanze, [
    {
      tipo: "identificativo duplicato",
      identificativi: ["UC3"],
      posizioni: [
        { file: "casi-d-uso/annullamenti.md", riga: 7 },
        { file: "casi-d-uso/prenotazioni.md", riga: 2 },
        { file: "casi-d-uso/prenotazioni.md", riga: 9 },
      ],
    },
  ]);
});

test("RF-31 confronta solo i nomi presenti: un'occorrenza senza nome non dà discrepanze", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [
      { id: "UC4", nome: "Rinnovare un prestito", file: "casi-d-uso/prestiti.md", riga: 6 },
      { id: "UC4", file: "casi-d-uso/generale.md", riga: 8 },
    ],
    sezioniDiTesto: [{ id: "UC4", file: "casi-d-uso/prestiti.md", riga: 30 }],
  });
  assert.deepEqual(discrepanze, []);
});

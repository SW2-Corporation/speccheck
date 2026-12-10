import { test } from "node:test";
import assert from "node:assert/strict";
import { calcolaDiscrepanzeIngressi, type IngressiLetti } from "../src/discrepanze.ts";

const VUOTI: IngressiLetti = { casiNeiDiagrammi: [], sezioniDiTesto: [], requisiti: [] };

test("RF-33 riporta tutte le sezioni di testo di un caso d'uso assente dai diagrammi, in ordine", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    sezioniDiTesto: [
      { id: "UC9", nome: "Rinnovare un prestito", file: "casi-d-uso/rinnovi.md", riga: 4 },
      { id: "UC9", nome: "Rinnovare un prestito", file: "casi-d-uso/prestiti.md", riga: 20 },
    ],
  });
  const posizioni = [
    { file: "casi-d-uso/prestiti.md", riga: 20 },
    { file: "casi-d-uso/rinnovi.md", riga: 4 },
  ];
  assert.deepEqual(discrepanze, [
    { tipo: "identificativo duplicato", identificativi: ["UC9"], posizioni },
    { tipo: "testo di un caso d'uso assente dai diagrammi", identificativi: ["UC9"], posizioni },
  ]);
});

test("RQ-1 due discrepanze dello stesso tipo seguono la prima posizione di ognuna, non l'ultima", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [
      { id: "UC1", nome: "Prestare un libro", file: "casi-d-uso/z-generale.md", riga: 9 },
      { id: "UC2", nome: "Restituire un libro", file: "casi-d-uso/m-restituzioni.md", riga: 5 },
      { id: "UC1", nome: "Prestare un libro", file: "casi-d-uso/a-prestiti.md", riga: 1 },
    ],
  });
  assert.deepEqual(
    discrepanze.map((d) => d.identificativi[0]),
    ["UC1", "UC2"],
  );
  assert.deepEqual(discrepanze[0]!.posizioni, [
    { file: "casi-d-uso/a-prestiti.md", riga: 1 },
    { file: "casi-d-uso/z-generale.md", riga: 9 },
  ]);
});

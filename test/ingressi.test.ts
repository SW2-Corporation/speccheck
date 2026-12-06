import { test } from "node:test";
import assert from "node:assert/strict";
import { discrepanzeDeiRequisiti, type RequisitoLetto } from "../src/ingressi.ts";
import { leggiSpecifica } from "../src/specifiche.ts";

const req = (id: string, file: string, riga: number, change?: string, casiUso: string[] = []): RequisitoLetto =>
  change === undefined ? { id, file, riga, casiUso } : { id, file, riga, casiUso, change };

test("RF-31 due requisiti delle specifiche principali con lo stesso identificativo sono una discrepanza degli ingressi con file e righe", () => {
  const requisiti = [
    req("REQ-1", "specs/prestiti/spec.md", 7),
    req("REQ-2", "specs/prestiti/spec.md", 20),
    req("REQ-1", "specs/utenti/spec.md", 5),
  ];
  assert.deepEqual(discrepanzeDeiRequisiti(requisiti), [
    {
      tipo: "identificativo duplicato",
      identificativi: ["REQ-1"],
      posizioni: [
        { file: "specs/prestiti/spec.md", riga: 7 },
        { file: "specs/utenti/spec.md", riga: 5 },
      ],
    },
  ]);
});

test("RF-31 lo stesso identificativo in due requisiti dello stesso change è una discrepanza, in change diversi o in un change e nelle specifiche principali no", () => {
  const requisiti = [
    req("REQ-1", "specs/prestiti/spec.md", 7),
    req("REQ-1", "changes/a/specs/prestiti/spec.md", 4, "a"),
    req("REQ-1", "changes/b/specs/prestiti/spec.md", 4, "b"),
    req("REQ-3", "changes/a/specs/prestiti/spec.md", 12, "a"),
    req("REQ-3", "changes/a/specs/utenti/spec.md", 3, "a"),
  ];
  assert.deepEqual(discrepanzeDeiRequisiti(requisiti), [
    {
      tipo: "identificativo duplicato",
      identificativi: ["REQ-3"],
      posizioni: [
        { file: "changes/a/specs/prestiti/spec.md", riga: 12 },
        { file: "changes/a/specs/utenti/spec.md", riga: 3 },
      ],
    },
  ]);
});

test("RF-34 un requisito che dichiara come origine un caso d'uso inesistente è una discrepanza con il requisito e il caso d'uso", () => {
  const requisiti = [
    req("REQ-1", "specs/prestiti/spec.md", 7, undefined, ["UC1", "UC9", "UC9"]),
    req("REQ-2", "specs/prestiti/spec.md", 20, undefined, ["UC1"]),
  ];
  assert.deepEqual(discrepanzeDeiRequisiti(requisiti, new Set(["UC1", "UC2"])), [
    {
      tipo: "caso d'uso dichiarato inesistente",
      identificativi: ["REQ-1", "UC9"],
      posizioni: [{ file: "specs/prestiti/spec.md", riga: 7 }],
    },
  ]);
});

test("RF-34 senza i casi d'uso letti non si calcola: nessuna discrepanza per i casi d'uso dichiarati", () => {
  assert.deepEqual(discrepanzeDeiRequisiti([req("REQ-1", "specs/prestiti/spec.md", 7, undefined, ["UC9"])]), []);
});

test("RQ-1 le discrepanze escono nell'ordine dei requisiti letti, uguali a ogni calcolo, prima RF-31 poi RF-34", () => {
  const { requisiti } = leggiSpecifica(
    `# Prestiti

## Requirements

### Requirement: REQ-2 Restituzione
Il sistema SHALL registrare la restituzione.
Casi d'uso: UC4

#### Scenario: Restituzione
- **WHEN** il libro torna
- **THEN** il prestito si chiude

### Requirement: REQ-2 Proroga
Il sistema SHALL prorogare il prestito.
Casi d'uso: UC1

#### Scenario: Proroga
- **WHEN** il lettore chiede la proroga
- **THEN** la scadenza si sposta
`,
    { file: "specs/prestiti/spec.md", capacita: "prestiti" },
  );
  const casi = new Set(["UC1"]);
  const prima = discrepanzeDeiRequisiti(requisiti, casi);
  assert.deepEqual(prima, discrepanzeDeiRequisiti(requisiti, casi));
  assert.deepEqual(
    prima.map((d) => [d.tipo, ...d.identificativi, ...d.posizioni.map((p) => p.riga)]),
    [
      ["identificativo duplicato", "REQ-2", 5, 13],
      ["caso d'uso dichiarato inesistente", "REQ-2", "UC4", 5],
    ],
  );
});

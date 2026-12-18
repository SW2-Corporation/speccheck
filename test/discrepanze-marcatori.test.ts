import { test } from "node:test";
import assert from "node:assert/strict";
import type { Marcatore } from "../src/codice-typescript.ts";
import { calcolaDiscrepanzeIngressi, type IngressiLetti } from "../src/discrepanze.ts";
import type { Requisito } from "../src/specifiche.ts";

function requisito(id: string, file: string, change?: string): Requisito {
  return {
    id,
    nome: `Requisito ${id}`,
    testo: "Il sistema SHALL fare qualcosa.",
    scenari: [],
    tipo: "funzionale",
    casiUso: [],
    capacita: "prestiti",
    ...(change === undefined ? {} : { change }),
    file,
    riga: 3,
  };
}

function marcatore(requisito: string, file: string, riga: number): Marcatore {
  return { requisito, file, riga, tipo: "commento", primaRiga: riga + 1, ultimaRiga: riga + 1 };
}

const INGRESSI: IngressiLetti = {
  casiNeiDiagrammi: [],
  sezioniDiTesto: [],
  requisiti: [
    requisito("REQ-1", "openspec/specs/prestiti/spec.md"),
    requisito("REQ-2", "openspec/changes/restituzione/specs/prestiti/spec.md", "restituzione"),
  ],
};

test("RF-35 un marcatore di un requisito delle specifiche principali o di un change non archiviato non è una discrepanza", () => {
  const marcatori = [marcatore("REQ-1", "src/prestiti.ts", 1), marcatore("REQ-2", "src/restituzione.ts", 4)];
  assert.deepEqual(calcolaDiscrepanzeIngressi({ ...INGRESSI, marcatori }), []);
});

test("RF-35 segnala il requisito di un marcatore assente dalle specifiche principali e dai change", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({ ...INGRESSI, marcatori: [marcatore("REQ-9", "src/prestiti.ts", 7)] });
  assert.deepEqual(discrepanze, [
    { tipo: "requisito di un marcatore inesistente", identificativi: ["REQ-9"], posizioni: [{ file: "src/prestiti.ts", riga: 7 }] },
  ]);
});

test("RF-35 RQ-1 più marcatori dello stesso requisito inesistente danno una discrepanza con le posizioni in ordine", () => {
  const marcatori = [
    marcatore("REQ-9", "src/b.ts", 2),
    marcatore("REQ-8", "src/a.ts", 5),
    marcatore("REQ-9", "src/a.ts", 9),
  ];
  assert.deepEqual(calcolaDiscrepanzeIngressi({ ...INGRESSI, marcatori }), [
    { tipo: "requisito di un marcatore inesistente", identificativi: ["REQ-8"], posizioni: [{ file: "src/a.ts", riga: 5 }] },
    {
      tipo: "requisito di un marcatore inesistente",
      identificativi: ["REQ-9"],
      posizioni: [
        { file: "src/a.ts", riga: 9 },
        { file: "src/b.ts", riga: 2 },
      ],
    },
  ]);
});

test("RF-35 con OpenSpec come ingresso mancante i marcatori non danno discrepanze", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...INGRESSI,
    requisiti: [],
    marcatori: [marcatore("REQ-1", "src/prestiti.ts", 1)],
    openspecMancante: true,
  });
  assert.deepEqual(discrepanze, []);
});

test("RF-35 le discrepanze dei marcatori vengono dopo quelle dei casi d'uso dichiarati inesistenti (RF-34)", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...INGRESSI,
    requisiti: [{ ...requisito("REQ-1", "openspec/specs/prestiti/spec.md"), casiUso: ["UC7"] }],
    marcatori: [marcatore("REQ-9", "a.ts", 1)],
  });
  assert.deepEqual(
    discrepanze.map((d) => d.tipo),
    ["caso d'uso dichiarato inesistente", "requisito di un marcatore inesistente"],
  );
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { calcolaDiscrepanzeIngressi, type IngressiLetti } from "../src/discrepanze.ts";
import type { Requisito, RequisitoRimossoORinominato } from "../src/specifiche.ts";

function requisito(id: string, file: string, riga: number, casiUso: string[] = [], change?: string): Requisito {
  return {
    id,
    nome: `Requisito ${id}`,
    testo: "Il sistema SHALL fare qualcosa.",
    scenari: [],
    tipo: "funzionale",
    casiUso,
    capacita: "prestiti",
    ...(change === undefined ? {} : { change }),
    file,
    riga,
  };
}

const VUOTI: IngressiLetti = { casiNeiDiagrammi: [], sezioniDiTesto: [], requisiti: [] };

test("RF-31 segnala un caso d'uso descritto da due sezioni di testo", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [{ id: "UC1", file: "casi-d-uso/prestiti.md", riga: 3 }],
    sezioniDiTesto: [
      { id: "UC1", file: "casi-d-uso/restituzioni.md", riga: 10 },
      { id: "UC1", file: "casi-d-uso/prestiti.md", riga: 12 },
    ],
  });
  assert.deepEqual(discrepanze, [
    {
      tipo: "identificativo duplicato",
      identificativi: ["UC1"],
      posizioni: [
        { file: "casi-d-uso/prestiti.md", riga: 12 },
        { file: "casi-d-uso/restituzioni.md", riga: 10 },
      ],
    },
  ]);
});

test("RF-31 non segnala lo stesso caso d'uso in più diagrammi: si uniscono per identificativo", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [
      { id: "UC1", file: "casi-d-uso/prestiti.md", riga: 3 },
      { id: "UC1", file: "casi-d-uso/generale.md", riga: 5 },
    ],
    sezioniDiTesto: [{ id: "UC1", file: "casi-d-uso/prestiti.md", riga: 12 }],
  });
  assert.deepEqual(discrepanze, []);
});

test("RF-31 segnala due requisiti delle specifiche principali o dello stesso change con lo stesso identificativo", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    requisiti: [
      requisito("REQ-1", "specs/prestiti/spec.md", 8),
      requisito("REQ-1", "specs/utenti/spec.md", 4),
      requisito("REQ-2", "changes/aggiungi-restituzione/specs/prestiti/spec.md", 6, [], "aggiungi-restituzione"),
      requisito("REQ-2", "changes/aggiungi-restituzione/specs/utenti/spec.md", 9, [], "aggiungi-restituzione"),
    ],
  });
  assert.deepEqual(discrepanze, [
    {
      tipo: "identificativo duplicato",
      identificativi: ["REQ-2"],
      posizioni: [
        { file: "changes/aggiungi-restituzione/specs/prestiti/spec.md", riga: 6 },
        { file: "changes/aggiungi-restituzione/specs/utenti/spec.md", riga: 9 },
      ],
    },
    {
      tipo: "identificativo duplicato",
      identificativi: ["REQ-1"],
      posizioni: [
        { file: "specs/prestiti/spec.md", riga: 8 },
        { file: "specs/utenti/spec.md", riga: 4 },
      ],
    },
  ]);
});

test("RF-31 non segnala lo stesso requisito in change diversi o in un change e nelle specifiche principali (con due change è RF-158)", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    requisiti: [
      requisito("REQ-1", "specs/prestiti/spec.md", 8),
      requisito("REQ-1", "changes/a/specs/prestiti/spec.md", 6, [], "a"),
      requisito("REQ-1", "changes/b/specs/prestiti/spec.md", 6, [], "b"),
    ],
  });
  assert.deepEqual(discrepanze.map((d) => [d.tipo, d.identificativi]), [["requisito in più change", ["REQ-1", "a", "b"]]]);
});

test("RF-32 segnala un caso d'uso dei diagrammi senza testo, con tutti i punti in cui compare", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [
      { id: "UC2", file: "casi-d-uso/prestiti.md", riga: 4 },
      { id: "UC2", file: "casi-d-uso/generale.md", riga: 7 },
    ],
  });
  assert.deepEqual(discrepanze, [
    {
      tipo: "caso d'uso senza testo",
      identificativi: ["UC2"],
      posizioni: [
        { file: "casi-d-uso/generale.md", riga: 7 },
        { file: "casi-d-uso/prestiti.md", riga: 4 },
      ],
    },
  ]);
});

test("RF-33 segnala il testo di un caso d'uso che nessun diagramma contiene", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    sezioniDiTesto: [{ id: "UC3", file: "casi-d-uso/prestiti.md", riga: 20 }],
  });
  assert.deepEqual(discrepanze, [
    {
      tipo: "testo di un caso d'uso assente dai diagrammi",
      identificativi: ["UC3"],
      posizioni: [{ file: "casi-d-uso/prestiti.md", riga: 20 }],
    },
  ]);
});

test("RF-34 segnala un requisito che dichiara come origine un caso d'uso inesistente, una volta per caso d'uso", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    casiNeiDiagrammi: [{ id: "UC1", file: "casi-d-uso/prestiti.md", riga: 3 }],
    sezioniDiTesto: [
      { id: "UC1", file: "casi-d-uso/prestiti.md", riga: 12 },
      { id: "UC4", file: "casi-d-uso/prestiti.md", riga: 30 },
    ],
    requisiti: [requisito("REQ-1", "specs/prestiti/spec.md", 8, ["UC1", "UC4", "UC9", "UC9"])],
  });
  assert.deepEqual(
    discrepanze.filter((d) => d.tipo === "caso d'uso dichiarato inesistente"),
    [{ tipo: "caso d'uso dichiarato inesistente", identificativi: ["REQ-1", "UC9"], posizioni: [{ file: "specs/prestiti/spec.md", riga: 8 }] }],
  );
});

test("RF-34 non si calcola quando i casi d'uso sono un ingresso mancante; RF-31 sui requisiti sì", () => {
  const requisiti = [
    requisito("REQ-1", "specs/prestiti/spec.md", 8, ["UC1"]),
    requisito("REQ-1", "specs/prestiti/spec.md", 20, ["UC2"]),
  ];
  assert.deepEqual(
    calcolaDiscrepanzeIngressi({ ...VUOTI, requisiti, casiDUsoMancanti: true }).map((d) => [d.tipo, d.identificativi]),
    [["identificativo duplicato", ["REQ-1"]]],
  );
  assert.deepEqual(
    calcolaDiscrepanzeIngressi({ ...VUOTI, requisiti, casiDUsoMancanti: false }).map((d) => d.tipo),
    ["identificativo duplicato", "caso d'uso dichiarato inesistente", "caso d'uso dichiarato inesistente"],
  );
});

test("RQ-1 il risultato non dipende dall'ordine degli ingressi e i tipi seguono l'ordine RF-31–RF-34", () => {
  const ingressi: IngressiLetti = {
    casiNeiDiagrammi: [
      { id: "UC2", file: "casi-d-uso/b.md", riga: 2 },
      { id: "UC1", file: "casi-d-uso/a.md", riga: 2 },
      { id: "UC5", file: "casi-d-uso/a.md", riga: 3 },
    ],
    sezioniDiTesto: [
      { id: "UC1", file: "casi-d-uso/a.md", riga: 9 },
      { id: "UC1", file: "casi-d-uso/b.md", riga: 9 },
      { id: "UC3", file: "casi-d-uso/b.md", riga: 20 },
      { id: "UC2", file: "casi-d-uso/b.md", riga: 12 },
    ],
    requisiti: [
      requisito("REQ-2", "specs/b/spec.md", 4, ["UC8"]),
      requisito("REQ-1", "specs/a/spec.md", 4, ["UC7", "UC1"]),
      requisito("REQ-1", "specs/a/spec.md", 14),
    ],
  };
  const atteso = calcolaDiscrepanzeIngressi(ingressi);
  const rovesciati: IngressiLetti = {
    casiNeiDiagrammi: [...ingressi.casiNeiDiagrammi].reverse(),
    sezioniDiTesto: [...ingressi.sezioniDiTesto].reverse(),
    requisiti: [...ingressi.requisiti].reverse(),
  };
  assert.deepEqual(calcolaDiscrepanzeIngressi(rovesciati), atteso);
  assert.deepEqual(
    atteso.map((d) => [d.tipo, d.identificativi.join(" ")]),
    [
      ["identificativo duplicato", "UC1"],
      ["identificativo duplicato", "REQ-1"],
      ["caso d'uso senza testo", "UC5"],
      ["testo di un caso d'uso assente dai diagrammi", "UC3"],
      ["caso d'uso dichiarato inesistente", "REQ-1 UC7"],
      ["caso d'uso dichiarato inesistente", "REQ-2 UC8"],
    ],
  );
});

test("RF-31–RF-34 nessuna discrepanza senza ingressi", () => {
  assert.deepEqual(calcolaDiscrepanzeIngressi(VUOTI), []);
});

test("RQ-1 due discrepanze dello stesso tipo nella stessa posizione seguono l'ordine degli identificativi", () => {
  const casi = ["UC9", "UC8"];
  for (const ordine of [casi, [...casi].reverse()]) {
    const discrepanze = calcolaDiscrepanzeIngressi({ ...VUOTI, requisiti: [requisito("REQ-1", "specs/prestiti/spec.md", 8, ordine)] });
    assert.deepEqual(
      discrepanze.map((d) => d.identificativi),
      [
        ["REQ-1", "UC8"],
        ["REQ-1", "UC9"],
      ],
    );
  }
});

test("RQ-1 le posizioni nello stesso file seguono il numero di riga, non l'ordine alfabetico", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [{ id: "UC1", file: "casi-d-uso/prestiti.md", riga: 3 }],
    sezioniDiTesto: [
      { id: "UC1", file: "casi-d-uso/prestiti.md", riga: 10 },
      { id: "UC1", file: "casi-d-uso/prestiti.md", riga: 9 },
    ],
  });
  assert.deepEqual(discrepanze, [
    {
      tipo: "identificativo duplicato",
      identificativi: ["UC1"],
      posizioni: [
        { file: "casi-d-uso/prestiti.md", riga: 9 },
        { file: "casi-d-uso/prestiti.md", riga: 10 },
      ],
    },
  ]);
});

test("RF-32 e RF-34 un caso d'uso solo nei diagrammi esiste: il requisito che lo cita non è segnalato", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    casiNeiDiagrammi: [{ id: "UC2", file: "casi-d-uso/prestiti.md", riga: 4 }],
    requisiti: [requisito("REQ-1", "specs/prestiti/spec.md", 8, ["UC2"])],
  });
  assert.deepEqual(
    discrepanze.map((d) => [d.tipo, d.identificativi.join(" ")]),
    [["caso d'uso senza testo", "UC2"]],
  );
});

test("RF-31 un change chiamato «null» non si confonde con le specifiche principali", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    requisiti: [
      requisito("REQ-1", "specs/prestiti/spec.md", 8),
      requisito("REQ-1", "changes/null/specs/prestiti/spec.md", 6, [], "null"),
    ],
  });
  assert.deepEqual(discrepanze, []);
});

test("RF-158 segnala un requisito toccato da più change, con i change in ordine di nome e la posizione di ogni requisito", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    requisiti: [
      requisito("REQ-1", "specs/prestiti/spec.md", 3),
      requisito("REQ-1", "changes/restituzione/specs/prestiti/spec.md", 5, [], "restituzione"),
      requisito("REQ-1", "changes/prenotazione/specs/prestiti/spec.md", 7, [], "prenotazione"),
      requisito("REQ-3", "changes/b/specs/prestiti/spec.md", 3, [], "b"),
      requisito("REQ-3", "changes/a/specs/prestiti/spec.md", 3, [], "a"),
    ],
  });
  assert.deepEqual(discrepanze, [
    {
      tipo: "requisito in più change",
      identificativi: ["REQ-3", "a", "b"],
      posizioni: [
        { file: "changes/a/specs/prestiti/spec.md", riga: 3 },
        { file: "changes/b/specs/prestiti/spec.md", riga: 3 },
      ],
    },
    {
      tipo: "requisito in più change",
      identificativi: ["REQ-1", "prenotazione", "restituzione"],
      posizioni: [
        { file: "changes/prenotazione/specs/prestiti/spec.md", riga: 7 },
        { file: "changes/restituzione/specs/prestiti/spec.md", riga: 5 },
      ],
    },
  ]);
});

test("RF-158 non segnala un requisito toccato da un solo change, anche se è nelle specifiche principali o compare due volte nel change", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    requisiti: [
      requisito("REQ-1", "specs/prestiti/spec.md", 3),
      requisito("REQ-1", "changes/restituzione/specs/prestiti/spec.md", 5, [], "restituzione"),
      requisito("REQ-2", "changes/restituzione/specs/prestiti/spec.md", 15, [], "restituzione"),
      requisito("REQ-2", "changes/restituzione/specs/prestiti/spec.md", 25, [], "restituzione"),
    ],
  });
  assert.deepEqual(discrepanze.map((d) => [d.tipo, d.identificativi]), [["identificativo duplicato", ["REQ-2"]]]);
});

test("RQ-1 RF-158 non dipende dall'ordine dei requisiti e segue gli altri tipi", () => {
  const requisiti = [
    requisito("REQ-2", "changes/b/specs/prestiti/spec.md", 3, ["UC9"], "b"),
    requisito("REQ-2", "changes/a/specs/prestiti/spec.md", 9, ["UC9"], "a"),
    requisito("REQ-1", "changes/c/specs/prestiti/spec.md", 3, [], "c"),
    requisito("REQ-1", "changes/a/specs/prestiti/spec.md", 3, [], "a"),
  ];
  const atteso = calcolaDiscrepanzeIngressi({ ...VUOTI, requisiti });
  assert.deepEqual(calcolaDiscrepanzeIngressi({ ...VUOTI, requisiti: [...requisiti].reverse() }), atteso);
  assert.deepEqual(
    atteso.map((d) => [d.tipo, d.identificativi.join(" ")]),
    [
      ["caso d'uso dichiarato inesistente", "REQ-2 UC9"],
      ["caso d'uso dichiarato inesistente", "REQ-2 UC9"],
      ["requisito in più change", "REQ-1 a c"],
      ["requisito in più change", "REQ-2 a b"],
    ],
  );
});

function toccato(
  id: string,
  operazione: RequisitoRimossoORinominato["operazione"],
  change: string,
  riga: number,
): RequisitoRimossoORinominato {
  return { id, operazione, capacita: "prestiti", change, file: `changes/${change}/specs/prestiti/spec.md`, riga };
}

test("RF-158 conta anche i requisiti rimossi e rinominati dalle specifiche delta (decisione 05)", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    requisiti: [requisito("REQ-1", "changes/b/specs/prestiti/spec.md", 4, [], "b")],
    rimossiORinominati: [toccato("REQ-1", "rimosso", "a", 9), toccato("REQ-2", "rinominato", "c", 2), toccato("REQ-2", "rimosso", "a", 12)],
  });
  assert.deepEqual(discrepanze, [
    {
      tipo: "requisito in più change",
      identificativi: ["REQ-1", "a", "b"],
      posizioni: [
        { file: "changes/a/specs/prestiti/spec.md", riga: 9 },
        { file: "changes/b/specs/prestiti/spec.md", riga: 4 },
      ],
    },
    {
      tipo: "requisito in più change",
      identificativi: ["REQ-2", "a", "c"],
      posizioni: [
        { file: "changes/a/specs/prestiti/spec.md", riga: 12 },
        { file: "changes/c/specs/prestiti/spec.md", riga: 2 },
      ],
    },
  ]);
});

test("RF-158 non segnala un requisito che un solo change rimuove o rinomina e modifica", () => {
  const discrepanze = calcolaDiscrepanzeIngressi({
    ...VUOTI,
    requisiti: [
      requisito("REQ-1", "specs/prestiti/spec.md", 3),
      requisito("REQ-1", "changes/a/specs/prestiti/spec.md", 4, [], "a"),
    ],
    rimossiORinominati: [toccato("REQ-1", "rinominato", "a", 20), toccato("REQ-2", "rimosso", "b", 6)],
  });
  assert.deepEqual(discrepanze, []);
});

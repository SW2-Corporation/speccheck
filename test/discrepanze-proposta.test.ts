import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { calcolaDiscrepanzeIngressi, type IngressiLetti } from "../src/discrepanze.ts";
import { leggiIngressi } from "../src/ingressi.ts";
import { leggiChange } from "../src/specifiche.ts";

// RF-131 (decisione 05): un caso d'uso della sezione dei casi d'uso di un proposal.md che non compare in un diagramma
// né ha una sezione di testo è una discrepanza degli ingressi, con il change, il caso d'uso, il file e la riga.

const PROPOSTA = "openspec/changes/restituzione/proposal.md";

// i casi d'uso solo nel diagramma o solo nel testo danno anche RF-32 e RF-33: qui contano solo RF-34 e RF-131
const RF_131 = "caso d'uso inesistente nella proposta";
const soloCasiInesistenti = (i: IngressiLetti) =>
  calcolaDiscrepanzeIngressi(i).filter((d) => d.tipo === RF_131 || d.tipo === "caso d'uso dichiarato inesistente");

const INGRESSI: IngressiLetti = {
  casiNeiDiagrammi: [{ id: "UC1", file: "casi-d-uso/prestiti.md", riga: 3 }],
  sezioniDiTesto: [{ id: "UC2", file: "casi-d-uso/ricerca.md", riga: 7 }],
  requisiti: [],
  casiDelleProposte: [
    { change: "restituzione", id: "UC1", file: PROPOSTA, riga: 5 },
    { change: "restituzione", id: "UC2", file: PROPOSTA, riga: 8 },
    { change: "restituzione", id: "UC9", file: PROPOSTA, riga: 11 },
  ],
};

test("RF-131 segnala il caso d'uso della proposta che non è in un diagramma né in un testo", () => {
  assert.deepEqual(soloCasiInesistenti(INGRESSI), [
    {
      tipo: RF_131,
      identificativi: ["restituzione", "UC9"],
      posizioni: [{ file: PROPOSTA, riga: 11 }],
    },
  ]);
});

test("RF-131 non si calcola se i casi d'uso sono un ingresso mancante, come RF-34", () => {
  assert.deepEqual(soloCasiInesistenti({ ...INGRESSI, casiDUsoMancanti: true }), []);
});

test("RF-131 RQ-1 l'ordine delle discrepanze non dipende dall'ordine dei change e viene dopo RF-34", () => {
  const prestiti = "openspec/changes/prestiti/proposal.md";
  const ingressi: IngressiLetti = {
    ...INGRESSI,
    requisiti: [
      {
        id: "REQ-1",
        nome: "Prestito",
        testo: "Il sistema SHALL registrare il prestito.",
        scenari: [],
        tipo: "funzionale",
        casiUso: ["UC8"],
        capacita: "prestiti",
        file: "openspec/specs/prestiti/spec.md",
        riga: 3,
      },
    ],
    casiDelleProposte: [
      { change: "restituzione", id: "UC9", file: PROPOSTA, riga: 11 },
      { change: "prestiti", id: "UC7", file: prestiti, riga: 4 },
    ],
  };
  const attese = [
    ["caso d'uso dichiarato inesistente", "REQ-1", "UC8"],
    ["caso d'uso inesistente nella proposta", "prestiti", "UC7"],
    ["caso d'uso inesistente nella proposta", "restituzione", "UC9"],
  ];
  const ottenute = (i: IngressiLetti) => soloCasiInesistenti(i).map((d) => [d.tipo, ...d.identificativi]);
  assert.deepEqual(ottenute(ingressi), attese);
  assert.deepEqual(ottenute({ ...ingressi, casiDelleProposte: [...ingressi.casiDelleProposte!].reverse() }), attese);
});

test("RF-131 la lettura di un change dà la riga del primo titolo di ogni caso d'uso della sezione", () => {
  const testo = ["# Restituzione", "", "## Casi d'uso", "", "### UC2 Restituzione", "", "### UC3 Ritardo", "### UC2 Ripetuto", ""].join("\n");
  const { change } = leggiChange("restituzione", { file: PROPOSTA, testo }, undefined);
  assert.deepEqual(change.casiUso, ["UC2", "UC3"]);
  assert.deepEqual(change.righeCasiUso, [5, 7]);
});

test("RF-131 UC4.1 la lettura degli ingressi segnala i casi d'uso inesistenti delle proposte dei change", async () => {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-rf131-"));
  const file: Record<string, string> = {
    "speccheck.json": JSON.stringify({
      casiDUso: { percorsi: ["casi-d-uso"] },
      openspec: { percorsi: ["openspec"] },
      codice: { percorsi: ["src"] },
    }),
    "casi-d-uso/UC1-prestito.md": "# UC1 Prestito\n",
    [PROPOSTA]: "# Restituzione\n\n## Casi d'uso\n\n### UC1 Prestito\n\n### UC9 Restituzione\n",
    "openspec/changes/restituzione/design.md": "# Progettazione\n",
    "openspec/changes/senza-proposta/design.md": "# Progettazione\n",
    "openspec/specs/prestiti/spec.md": "## Requirements\n",
    "src/prestiti.ts": "export {};\n",
  };
  try {
    for (const [relativo, testo] of Object.entries(file)) {
      mkdirSync(path.join(radice, path.dirname(relativo)), { recursive: true });
      writeFileSync(path.join(radice, relativo), testo);
    }
    // lettore finto: ogni file dichiara il caso d'uso del suo nome, nel diagramma e nel testo
    const esito = await leggiIngressi(radice, (documenti) => {
      const occorrenze = documenti.map((d) => ({ id: path.posix.basename(d.file).split("-")[0]!, file: d.file, riga: 1 }));
      return { casiNeiDiagrammi: occorrenze, sezioniDiTesto: occorrenze, errori: [] };
    });
    assert.equal(esito.stato, "letti");
    if (esito.stato !== "letti") return;
    assert.deepEqual(esito.ingressi.discrepanze, [
      {
        tipo: "caso d'uso inesistente nella proposta",
        identificativi: ["restituzione", "UC9"],
        posizioni: [{ file: PROPOSTA, riga: 7 }],
      },
    ]);
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
});

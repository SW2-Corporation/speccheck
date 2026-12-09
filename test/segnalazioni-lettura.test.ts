import { test } from "node:test";
import assert from "node:assert/strict";
import { segnalazioniLettura } from "../src/segnalazioni-lettura.ts";
import { GRAVITA } from "../src/verifiche.ts";

const NESSUN_PROBLEMA = { discrepanze: [], errori: [], mancanti: [], avvisi: [] };

test("RF-31, RF-34: ogni discrepanza degli ingressi è una discrepanza media con tipo, identificativi e posizioni", () => {
  const { discrepanze, avvisi } = segnalazioniLettura({
    ...NESSUN_PROBLEMA,
    discrepanze: [
      {
        tipo: "identificativo duplicato",
        identificativi: ["UC1"],
        posizioni: [
          { file: "casi-d-uso/a.md", riga: 3 },
          { file: "casi-d-uso/b.md", riga: 7 },
        ],
      },
      {
        tipo: "caso d'uso dichiarato inesistente",
        identificativi: ["REQ-2", "UC9"],
        posizioni: [{ file: "openspec/specs/lista/spec.md", riga: 12 }],
      },
    ],
  });
  assert.deepEqual(discrepanze, [
    { tipo: "identificativo duplicato", gravita: "media", descrizione: "UC1 (casi-d-uso/a.md:3, casi-d-uso/b.md:7)" },
    {
      tipo: "caso d'uso dichiarato inesistente",
      gravita: "media",
      descrizione: "REQ-2, UC9 (openspec/specs/lista/spec.md:12)",
    },
  ]);
  assert.ok(discrepanze.every((d) => GRAVITA.includes(d.gravita)));
  assert.deepEqual(avvisi, []);
});

test("RF-29, RF-30, RF-132: errori di lettura, ingressi mancanti e change senza casi d'uso sono avvisi", () => {
  const { discrepanze, avvisi } = segnalazioniLettura({
    ...NESSUN_PROBLEMA,
    errori: [{ file: "openspec/specs/lista/spec.md", riga: 4, motivo: "requisito senza identificativo" }],
    mancanti: [{ tipo: "codice" }, { tipo: "openspec", file: "openspec/changes/condivisione/design.md" }],
    avvisi: [{ change: "gestione-lista", motivo: "change senza casi d'uso" }],
  });
  assert.deepEqual(discrepanze, []);
  assert.deepEqual(avvisi, [
    "errore di lettura: openspec/specs/lista/spec.md:4: requisito senza identificativo",
    "ingresso mancante: codice",
    "ingresso mancante: openspec/changes/condivisione/design.md",
    "change senza casi d'uso: gestione-lista",
  ]);
});

test("RF-29: il tipo di ingresso mancante ha il suo nome in italiano", () => {
  const { avvisi } = segnalazioniLettura({
    ...NESSUN_PROBLEMA,
    mancanti: [{ tipo: "casiDUso" }, { tipo: "openspec" }],
  });
  assert.deepEqual(avvisi, ["ingresso mancante: casi d'uso", "ingresso mancante: OpenSpec"]);
});

test("RQ-1: le segnalazioni seguono l'ordine della lettura; una lettura senza problemi non ne dà", () => {
  assert.deepEqual(segnalazioniLettura(NESSUN_PROBLEMA), { discrepanze: [], avvisi: [] });
  const errori = [
    { file: "a.md", riga: 1, motivo: "primo" },
    { file: "b.md", riga: 2, motivo: "secondo" },
  ];
  const lettura = { ...NESSUN_PROBLEMA, errori };
  assert.deepEqual(segnalazioniLettura(lettura).avvisi, ["errore di lettura: a.md:1: primo", "errore di lettura: b.md:2: secondo"]);
  assert.deepEqual(segnalazioniLettura(lettura), segnalazioniLettura(lettura));
});

test("RF-29–RF-34, RF-132: discrepanze e avvisi della stessa lettura restano ciascuno nel proprio elenco", () => {
  const { discrepanze, avvisi } = segnalazioniLettura({
    discrepanze: [
      { tipo: "identificativo duplicato", identificativi: ["REQ-1"], posizioni: [{ file: "spec.md", riga: 5 }] },
    ],
    errori: [{ file: "casi-d-uso/a.md", riga: 2, motivo: "blocco mermaid non chiuso" }],
    mancanti: [{ tipo: "codice" }],
    avvisi: [{ change: "condivisione", motivo: "change senza casi d'uso" }],
  });
  assert.deepEqual(discrepanze, [{ tipo: "identificativo duplicato", gravita: "media", descrizione: "REQ-1 (spec.md:5)" }]);
  assert.deepEqual(avvisi, [
    "errore di lettura: casi-d-uso/a.md:2: blocco mermaid non chiuso",
    "ingresso mancante: codice",
    "change senza casi d'uso: condivisione",
  ]);
});

test("RF-29: un ingresso mancante dei casi d'uso con il file è segnalato con il file", () => {
  const { avvisi } = segnalazioniLettura({ ...NESSUN_PROBLEMA, mancanti: [{ tipo: "casiDUso", file: "casi-d-uso/UC1.md" }] });
  assert.deepEqual(avvisi, ["ingresso mancante: casi-d-uso/UC1.md"]);
});

test("RQ-1: la funzione non modifica il risultato della lettura e dà sempre le stesse segnalazioni", () => {
  const lettura = Object.freeze({
    discrepanze: Object.freeze([
      Object.freeze({
        tipo: "identificativo duplicato" as const,
        identificativi: Object.freeze(["UC1"]),
        posizioni: Object.freeze([Object.freeze({ file: "a.md", riga: 1 }), Object.freeze({ file: "b.md", riga: 4 })]),
      }),
    ]),
    errori: Object.freeze([Object.freeze({ file: "a.md", riga: 9, motivo: "riga non riconosciuta" })]),
    mancanti: Object.freeze([Object.freeze({ tipo: "openspec" as const })]),
    avvisi: Object.freeze([Object.freeze({ change: "lista", motivo: "change senza casi d'uso" })]),
  });
  const copia = structuredClone(lettura);
  const prima = segnalazioniLettura(lettura);
  assert.deepEqual(lettura, copia);
  assert.deepEqual(segnalazioniLettura(lettura), prima);
});

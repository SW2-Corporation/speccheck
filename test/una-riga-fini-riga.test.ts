import { test } from "node:test";
import assert from "node:assert/strict";
import { calcolaEsiti, componiRapporto, validaGiudizi, type LetturaPronta, type Richiesta } from "../src/confronto.ts";
import { riepilogoVerificaChange } from "../src/riepilogo-change.ts";
import type { Verifica } from "../src/verifiche.ts";

// Fine riga diverse da LF nelle motivazioni del modello (docs#401): il solo CR riporta il cursore a inizio riga e nel
// terminale sovrascrive la voce; CRLF e i separatori di riga Unicode spezzano la voce come LF.
const FINI_RIGA = [
  ["\r", "CR"],
  ["\r\n", "CRLF"],
  ["\u2028", "U+2028"],
  ["\u2029", "U+2029"],
] as const;

const richiesta: Richiesta = {
  casoDUso: "UC1",
  testo: {
    id: "UC1",
    nome: "Acquistare un biglietto",
    file: "casi-d-uso/uc1.md",
    riga: 1,
    voci: [],
    passi: [{ numero: 1, testo: "Lo Spettatore acquista un biglietto." }],
    scenariAlternativi: [],
    scenariDiErrore: [],
    relazioni: "",
    termini: "",
  },
  elementi: [{ nome: "proposal.md", testo: "testo di proposal.md" }],
};

const lettura: LetturaPronta = { stato: "pronta", change: "prova", richieste: [richiesta], segnalazioni: { discrepanze: [], avvisi: [] } };

for (const [fine, nome] of FINI_RIGA) {

  test(`RF-52: nel rapporto motivazione e citazione con la fine riga ${nome} stanno su una riga sola`, () => {
    const giudizi = [
      {
        casoDUso: "UC1",
        elementi: [
          {
            elemento: "proposal.md",
            esito: "coerente",
            motivazione: `Tratta l'acquisto.${fine}  Cita il pagamento.`,
            citazioni: [`Lo Spettatore${fine}acquista`],
          },
        ],
        nonRiportati: [],
      },
    ];
    const rapporto = componiRapporto(lettura, calcolaEsiti([richiesta], validaGiudizi([richiesta], giudizi)));
    assert.ok(
      rapporto.includes("- proposal.md: coerente. Tratta l'acquisto. Cita il pagamento. Citazioni: «Lo Spettatore acquista»."),
      rapporto,
    );
  });

  test(`RF-151: nel riepilogo motivazione e descrizione con la fine riga ${nome} stanno su una riga sola`, () => {
    const verifica: Verifica = {
      data: "2026-12-13T10:00:00.000Z",
      tipo: "change",
      ambito: "prova",
      esiti: [{ id: "UC2", esito: "incoerente", motivazione: `design.md toglie${fine}il prodotto acquistato` }],
      discrepanze: [{ tipo: "comportamento diverso", gravita: "media", descrizione: `UC2:${fine}prodotto tolto` }],
      avvisi: [],
    };
    const righe = riepilogoVerificaChange(verifica).split("\n");
    assert.ok(righe.includes("- UC2 incoerente: design.md toglie il prodotto acquistato"), righe.join("|"));
    assert.ok(righe.includes("- media: comportamento diverso: UC2: prodotto tolto"), righe.join("|"));
  });
}

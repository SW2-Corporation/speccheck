import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { EsitoConfronto, LetturaPronta } from "../src/confronto.ts";
import { NON_APPLICARE, NON_TROVATO_NELLA_PROPOSTA } from "../src/riepilogo-change.ts";
import {
  COLLEGAMENTO_NON_PERTINENTE,
  INCOERENTE,
  NON_DETERMINABILE,
  PARZIALMENTE_COPERTO,
  VerificaChange,
  verificaDelChange,
} from "../src/verifica-confronto.ts";
import { CARTELLA_VERIFICHE, leggiVerifiche, ultimaVerificaDiUnChange } from "../src/verifiche.ts";

const CINEMA = path.join(fileURLToPath(new URL("..", import.meta.url)), "esempi", "progetto-cinema");
const DATA = "2026-12-10T10:00:00.000Z";

const giudicato = (elemento: string, esito: "coerente" | "incoerente" | "non pertinente" | "non determinabile", motivazione = "m") => ({
  elemento,
  esito,
  motivazione,
  // da proposal.md, che ogni richiesta del progetto cinema contiene (docs#215, punto 11)
  citazioni: ["riducendo le code alle casse fisiche del cinema"],
});

/** Lettura del change `prova` con le segnalazioni date: la funzione pura usa solo nome e segnalazioni. */
const lettura = (segnalazioni: LetturaPronta["segnalazioni"] = { discrepanze: [], avvisi: [] }): LetturaPronta => ({
  stato: "pronta",
  change: "prova",
  richieste: [],
  segnalazioni,
});

test("RF-76: la verifica di un change ha tipo change, ambito il change, data ed esito di ogni caso d'uso con la motivazione", () => {
  const esiti: EsitoConfronto[] = [
    {
      casoDUso: "UC1",
      titolo: "Acquistare un biglietto",
      esito: "coperto",
      nonTrovato: false,
      giudizio: { casoDUso: "UC1", elementi: [giudicato("proposal.md", "coerente", "Tratta l'acquisto.")], nonRiportati: [] },
    },
  ];
  const verifica = verificaDelChange(lettura(), esiti, DATA);
  assert.deepEqual(verifica, {
    data: DATA,
    tipo: "change",
    ambito: "prova",
    esiti: [{ id: "UC1", esito: "coperto", motivazione: "proposal.md: coerente, Tratta l'acquisto." }],
    discrepanze: [],
    avvisi: [],
  });
});

test("A16: discrepanze alte per il caso d'uso non trovato e per gli elementi incoerenti, medie per il resto", () => {
  const esiti: EsitoConfronto[] = [
    {
      casoDUso: "UC1",
      titolo: "Acquistare",
      esito: "incoerente",
      nonTrovato: false,
      giudizio: {
        casoDUso: "UC1",
        elementi: [giudicato("proposal.md", "coerente"), giudicato("design.md", "incoerente", "SMS invece di email."), giudicato("RF-4", "non pertinente", "Parla d'altro.")],
        nonRiportati: [],
      },
    },
    {
      casoDUso: "UC2",
      titolo: "",
      esito: "parzialmente coperto",
      nonTrovato: false,
      giudizio: { casoDUso: "UC2", elementi: [giudicato("proposal.md", "coerente")], nonRiportati: ["2a", "3"] },
    },
    {
      casoDUso: "UC3",
      titolo: "Applicare uno sconto",
      esito: "non coperto",
      nonTrovato: true,
      giudizio: { casoDUso: "UC3", elementi: [giudicato("proposal.md", "non pertinente"), giudicato("design.md", "non pertinente")], nonRiportati: ["1"] },
    },
    {
      casoDUso: "UC4",
      titolo: "Restituire",
      esito: "non determinabile",
      nonTrovato: false,
      giudizio: { casoDUso: "UC4", elementi: [giudicato("proposal.md", "non determinabile")], nonRiportati: [] },
    },
  ];
  const { discrepanze } = verificaDelChange(lettura(), esiti, DATA);
  assert.deepEqual(discrepanze, [
    { tipo: INCOERENTE, gravita: "alta", descrizione: "UC1 Acquistare: design.md: SMS invece di email." },
    { tipo: COLLEGAMENTO_NON_PERTINENTE, gravita: "media", descrizione: "UC1 Acquistare: RF-4: Parla d'altro." },
    { tipo: PARZIALMENTE_COPERTO, gravita: "media", descrizione: "UC2: passi e scenari non riportati: 2a, 3" },
    { tipo: NON_TROVATO_NELLA_PROPOSTA, gravita: "alta", descrizione: "UC3 Applicare uno sconto" },
    { tipo: NON_DETERMINABILE, gravita: "media", descrizione: "UC4 Restituire" },
  ]);
});

test("A16: un caso d'uso non giudicato è un avviso; le segnalazioni della lettura si aggiungono in fondo", () => {
  const esiti: EsitoConfronto[] = [{ casoDUso: "UC9", titolo: "", esito: "non giudicato", nonTrovato: false }];
  const segnalazioni = {
    discrepanze: [{ tipo: "identificativo duplicato", gravita: "media" as const, descrizione: "UC1 (a.md:1, b.md:1)" }],
    avvisi: ["ingresso mancante: casi d'uso"],
  };
  const verifica = verificaDelChange(lettura(segnalazioni), esiti, DATA);
  assert.deepEqual(verifica.esiti, [{ id: "UC9", esito: "non giudicato", motivazione: "Nessun giudizio di rispondenza ottenuto per questo caso d'uso." }]);
  assert.deepEqual(verifica.discrepanze, segnalazioni.discrepanze);
  assert.deepEqual(verifica.avvisi, ["caso d'uso non giudicato: UC9", "ingresso mancante: casi d'uso"]);
});

/** Prepara e conclude la verifica del change del progetto cinema in una volta; deve registrarla. */
async function preparaEConcludi(cartella: string, giudizi: unknown) {
  const verifica = new VerificaChange();
  await verifica.preparaVerifica(cartella, "gestione-biglietteria");
  const conclusa = await verifica.concludiVerifica(cartella, "gestione-biglietteria", giudizi, DATA);
  assert.equal(conclusa.stato, "registrata");
  return conclusa;
}

async function conCinema(prova: (cartella: string) => Promise<void>): Promise<void> {
  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-registra-"));
  try {
    await cp(CINEMA, cartella, { recursive: true });
    await prova(cartella);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
}

const GIUDIZI_CINEMA = [
  {
    casoDUso: "UC1",
    elementi: ["proposal.md", "design.md", "RF-2", "RF-3", "RF-4"].map((e) => giudicato(e, "coerente")),
    nonRiportati: [],
  },
  { casoDUso: "UC2", elementi: ["proposal.md", "design.md", "RF-1"].map((e) => giudicato(e, "coerente")), nonRiportati: [] },
  { casoDUso: "UC3", elementi: ["proposal.md", "design.md"].map((e) => giudicato(e, "non pertinente")), nonRiportati: [] },
];

test("RF-144, RF-76: la verifica del change si registra e diventa l'ultima verifica del change (RV-36)", () =>
  conCinema(async (cartella) => {
    const { file, nonTrovati, rapporto } = await preparaEConcludi(cartella, GIUDIZI_CINEMA);
    assert.equal(path.dirname(file), path.join(cartella, CARTELLA_VERIFICHE));
    assert.deepEqual(nonTrovati, ["UC3"]);
    assert.match(rapporto, /^# Rapporto di SpecCheck: change gestione-biglietteria/);
    const registrate = await leggiVerifiche(cartella);
    assert.equal(registrate.length, 1);
    const ultima = ultimaVerificaDiUnChange(registrate, "gestione-biglietteria");
    assert.ok(ultima);
    assert.equal(ultima.data, DATA);
    assert.deepEqual(ultima.esiti.map((e) => [e.id, e.esito]), [["UC1", "coperto"], ["UC2", "coperto"], ["UC3", "non coperto"]]);
    assert.deepEqual(
      ultima.discrepanze.filter((d) => d.gravita === "alta"),
      [{ tipo: NON_TROVATO_NELLA_PROPOSTA, gravita: "alta", descrizione: "UC3 Applicare un codice sconto" }],
    );
  }));

test("RF-78, RF-151, RF-152: il riepilogo della verifica registrata conta gli esiti e dice di non applicare il change", () =>
  conCinema(async (cartella) => {
    const { riepilogo } = await preparaEConcludi(cartella, GIUDIZI_CINEMA);
    assert.match(riepilogo, /^Verifica di un change: gestione-biglietteria \(2026-12-10T10:00:00\.000Z\)/);
    assert.match(riepilogo, /Casi d'uso per esito: coperto 2, non coperto 1/);
    assert.match(riepilogo, /Casi d'uso non trovati nella proposta: UC3 Applicare un codice sconto/);
    assert.ok(riepilogo.trimEnd().endsWith(NON_APPLICARE));
  }));

test("RF-56: senza un giudizio per ogni caso d'uso la verifica non si registra; una risposta che non è un elenco si rifiuta", () =>
  conCinema(async (cartella) => {
    const verifica = new VerificaChange();
    await verifica.preparaVerifica(cartella, "gestione-biglietteria");
    const conclusa = await verifica.concludiVerifica(cartella, "gestione-biglietteria", [], DATA);
    assert.equal(conclusa.stato, "da completare");
    await assert.rejects(verifica.concludiVerifica(cartella, "gestione-biglietteria", { casoDUso: "UC1" }, DATA), /devono essere un elenco/);
    await assert.rejects(readdir(path.join(cartella, CARTELLA_VERIFICHE)), { code: "ENOENT" });
  }));

import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  calcolaEsiti,
  componiRapporto,
  leggiPerConfronto,
  preparaConfronto,
  validaGiudizi,
  type EsitoConfronto,
  type LetturaPronta,
  type Richiesta,
} from "../src/confronto.ts";
import { LIMITE_CARATTERI_RICHIESTA } from "../src/limite-richiesta.ts";
import { verificaDelChange } from "../src/verifica-confronto.ts";

// Casi limite della Verifica di un change (decisione 04) che nessun test provava: il limite di RF-58 conta anche il testo
// del caso d'uso, i blocchi di codice del materiale seguono le regole di OpenSpec 2.1.1 (decisione 01), e rapporto e
// Registro scrivono per intero avvisi, motivazioni e passi non riportati.
const CINEMA = fileURLToPath(new URL("../esempi/progetto-cinema", import.meta.url));

const elemento = (nome: string, testo = `testo di ${nome}`) => ({ nome, testo });

/** Richiesta di UC1 con testo e gli elementi dati. */
const richiesta = (elementi: Richiesta["elementi"], testo = "Lo Spettatore acquista un biglietto."): Richiesta => ({
  casoDUso: "UC1",
  testo: {
    id: "UC1",
    nome: "Acquistare un biglietto",
    file: "casi-d-uso/uc1.md",
    riga: 1,
    voci: [],
    passi: [{ numero: 1, testo }],
    scenariAlternativi: [],
    scenariDiErrore: [],
    relazioni: "",
    termini: "",
  },
  elementi,
});

const lettura = (richieste: Richiesta[], segnalazioni: LetturaPronta["segnalazioni"] = { discrepanze: [], avvisi: [] }): LetturaPronta => ({
  stato: "pronta",
  change: "prova",
  richieste,
  segnalazioni,
});

const giudicato = (nome: string, esito: "coerente" | "non pertinente", motivazione = "motivazione") => ({
  elemento: nome,
  esito,
  motivazione,
  // dal testo predefinito del caso d'uso della richiesta (docs#215, punto 11)
  citazioni: ["Lo Spettatore acquista"],
});

test("RF-58: il limite di dimensione conta anche il testo del caso d'uso, non solo gli elementi collegati", async () => {
  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-"));
  try {
    await cp(CINEMA, cartella, { recursive: true });
    const file = path.join(cartella, "casi-d-uso", "UC1-acquistare-un-biglietto.md");
    const passo = "1. Lo Spettatore chiede di acquistare un biglietto.";
    const testo = await readFile(file, "utf8");
    assert.ok(testo.includes(passo), "il progetto cinema ha il primo passo di UC1");
    const lungo = " parola".repeat(Math.ceil(LIMITE_CARATTERI_RICHIESTA / 7));
    await writeFile(file, testo.replace(passo, `${passo}${lungo}`));
    const letta = await leggiPerConfronto(cartella, "gestione-biglietteria");
    assert.equal(letta.stato, "pronta");
    assert.deepEqual(
      letta.richieste.map((r) => [r.casoDUso, r.nonOttenuto !== undefined]),
      [
        ["UC1", true],
        ["UC2", false],
        ["UC3", false],
      ],
    );
    assert.match(letta.richieste[0]?.nonOttenuto ?? "", /oltre il limite di 32000 \(RF-58\)/);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
});

// [nome del caso, blocco in fondo a design.md, righe del blocco che restano uguali]
const blocchi: Array<[string, string, string[]]> = [
  ["un recinto di tilde dentro un blocco di apici", "```\n~~~\n# dentro tilde\n```", ["# dentro tilde"]],
  ["un recinto più corto dell'apertura", "````\n```\n# dentro corto\n````", ["# dentro corto"]],
  ["un recinto rientrato", "   ```\n# dentro rientrato\n   ```", ["# dentro rientrato"]],
  ["un recinto seguito da testo, che non chiude il blocco", "```\n```ts\n# dentro info\n```", ["```ts", "# dentro info"]],
  ["un cancelletto senza spazio, che non è un titolo", "#etichetta", ["#etichetta"]],
];

for (const [nome, blocco, invariate] of blocchi) {
  test(`decisione 01: nel materiale del confronto ${nome} lascia il testo com'è e i titoli dopo si abbassano`, () => {
    const design = elemento("design.md", `## Contesto\n${blocco}\n## Dopo il blocco\nTesto finale.`);
    const righe = preparaConfronto(lettura([richiesta([elemento("proposal.md"), design])])).split("\n");
    // design.md sta sotto «#### design.md»: i suoi titoli scendono di quattro livelli
    assert.ok(righe.includes("###### Contesto"), "titolo prima del blocco abbassato");
    assert.ok(righe.includes("###### Dopo il blocco"), "titolo dopo il blocco abbassato");
    for (const riga of invariate) assert.ok(righe.includes(riga), `riga del blocco cambiata: ${riga}`);
  });
}

test("RF-55: un giudizio che è un elenco invece di un oggetto è rifiutato come «non è un oggetto»", () => {
  const richieste = [richiesta([elemento("proposal.md")])];
  assert.throws(() => validaGiudizi(richieste, [[{ casoDUso: "UC1" }]]), /giudizio 1: non è un oggetto/);
});

test("RF-146: con proposal.md e design.md il caso d'uso è non trovato solo se nessuno dei due lo tratta", () => {
  const richieste = [richiesta([elemento("proposal.md"), elemento("design.md")])];
  const nonTrovato = (proposal: "coerente" | "non pertinente", design: "coerente" | "non pertinente") => {
    const giudizi = [{ casoDUso: "UC1", elementi: [giudicato("proposal.md", proposal), giudicato("design.md", design)], nonRiportati: [] }];
    return calcolaEsiti(richieste, validaGiudizi(richieste, giudizi))[0]?.nonTrovato;
  };
  assert.equal(nonTrovato("non pertinente", "coerente"), false, "design.md tratta il caso d'uso");
  assert.equal(nonTrovato("coerente", "non pertinente"), false, "proposal.md tratta il caso d'uso");
  assert.equal(nonTrovato("non pertinente", "non pertinente"), true);
});

test("RF-151: nel rapporto, con soli avvisi della lettura la sezione delle segnalazioni elenca gli avvisi senza «Nessuna.»", () => {
  const letta = lettura([], { discrepanze: [], avvisi: ["UC9 senza testo"] });
  const rapporto = componiRapporto(letta, []);
  assert.ok(rapporto.includes("## Segnalazioni della lettura\n\n- avviso: UC9 senza testo\n"), rapporto);
  assert.ok(!rapporto.includes("Nessuna."), "«Nessuna.» con un avviso presente");
});

test("RF-151: nel rapporto «Nessuna.» compare solo senza discrepanze né avvisi della lettura", () => {
  assert.ok(componiRapporto(lettura([]), []).includes("## Segnalazioni della lettura\n\nNessuna.\n"));
  const discrepanza = { tipo: "caso d'uso senza testo", gravita: "media" as const, descrizione: "UC7 (casi-d-uso/a.md:3)" };
  const rapporto = componiRapporto(lettura([], { discrepanze: [discrepanza], avvisi: [] }), []);
  assert.ok(rapporto.includes("## Segnalazioni della lettura\n\n- media: caso d'uso senza testo: UC7 (casi-d-uso/a.md:3)\n"), rapporto);
  assert.ok(!rapporto.includes("Nessuna."), "«Nessuna.» con una discrepanza presente");
});

test("RF-52: nel rapporto una motivazione su più righe sta su una riga sola", () => {
  const richieste = [richiesta([elemento("proposal.md")])];
  const giudizi = [{ casoDUso: "UC1", elementi: [giudicato("proposal.md", "coerente", "Tratta l'acquisto.\n  Cita il pagamento.")], nonRiportati: [] }];
  const rapporto = componiRapporto(lettura(richieste), calcolaEsiti(richieste, validaGiudizi(richieste, giudizi)));
  assert.ok(rapporto.includes("- proposal.md: coerente. Tratta l'acquisto. Cita il pagamento. Citazioni: «Lo Spettatore acquista»."), rapporto);
});

test("RF-53, RF-76: nel Registro la motivazione di un caso d'uso unisce i giudizi degli elementi e i passi non riportati", () => {
  const esiti: EsitoConfronto[] = [
    {
      casoDUso: "UC1",
      titolo: "Acquistare un biglietto",
      esito: "parzialmente coperto",
      nonTrovato: false,
      giudizio: {
        casoDUso: "UC1",
        elementi: [giudicato("proposal.md", "coerente", "Tratta l'acquisto."), giudicato("design.md", "coerente", "Descrive il pagamento.")],
        nonRiportati: ["4a", "5"],
      },
    },
  ];
  const verifica = verificaDelChange(lettura([]), esiti, "2026-12-10T10:00:00.000Z");
  assert.equal(
    verifica.esiti[0]?.motivazione,
    "proposal.md: coerente, Tratta l'acquisto.; design.md: coerente, Descrive il pagamento.; passi e scenari non riportati: 4a, 5",
  );
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  calcolaEsiti,
  componiRapporto,
  concludiConfronto,
  esitoComplessivo,
  leggiPerConfronto,
  preparaConfronto,
  validaGiudizi,
  type LetturaPronta,
  type Richiesta,
} from "../src/confronto.ts";
import { LIMITE_CARATTERI_RICHIESTA } from "../src/limite-richiesta.ts";

// Progetto di prova con discrepanze note: UC3 non compare in proposal.md né in design.md (discrepanze.md, punto 2).
const RADICE = fileURLToPath(new URL("..", import.meta.url));
const CINEMA = path.join(RADICE, "esempi", "progetto-cinema");

async function letturaCinema(): Promise<LetturaPronta> {
  const lettura = await leggiPerConfronto(CINEMA, "gestione-biglietteria");
  assert.equal(lettura.stato, "pronta");
  return lettura;
}

// Citazione presa da proposal.md, che ogni richiesta del progetto cinema contiene (docs#215, punto 11).
const CITAZIONE = "riducendo le code alle casse fisiche del cinema";

const elemento = (nome: string, esito: string, motivazione = "motivazione", citazioni = [CITAZIONE]) => ({
  elemento: nome,
  esito,
  motivazione,
  citazioni,
});

// Giudizi come li darebbe il modello seguendo la skill sul progetto cinema.
const GIUDIZI_CINEMA = [
  {
    casoDUso: "UC1",
    elementi: [
      elemento("proposal.md", "incoerente", "Il codice del biglietto va via SMS, in UC1 via email.", ["emissione del biglietto con invio codice via SMS"]),
      elemento("design.md", "incoerente"),
      elemento("RF-2", "coerente"),
      elemento("RF-3", "coerente"),
      elemento("RF-4", "incoerente"),
    ],
    nonRiportati: [],
  },
  {
    casoDUso: "UC2",
    elementi: [elemento("proposal.md", "coerente"), elemento("design.md", "coerente"), elemento("RF-1", "coerente")],
    nonRiportati: [],
  },
  {
    casoDUso: "UC3",
    elementi: [elemento("proposal.md", "non pertinente", "Nessun codice sconto."), elemento("design.md", "non pertinente")],
    nonRiportati: ["1", "2", "3"],
  },
];

const tutteCoerenti = () =>
  GIUDIZI_CINEMA.map((g) => ({ ...g, elementi: g.elementi.map((e) => ({ ...e, esito: "coerente" })), nonRiportati: [] }));

test("RF-145, RF-155: leggiPerConfronto prepara una richiesta per caso d'uso con i suoi elementi collegati", async () => {
  const lettura = await letturaCinema();
  assert.deepEqual(
    lettura.richieste.map((r) => [r.casoDUso, r.elementi.map((e) => e.nome)]),
    [
      ["UC1", ["proposal.md", "design.md", "RF-2", "RF-3", "RF-4"]],
      ["UC2", ["proposal.md", "design.md", "RF-1"]],
      ["UC3", ["proposal.md", "design.md"]],
    ],
  );
  assert.ok(lettura.richieste.every((r) => r.testo !== undefined));
  assert.deepEqual(lettura.segnalazioni.discrepanze, []);
  const proposal = lettura.richieste[0]?.elementi[0]?.testo ?? "";
  assert.ok(!proposal.includes("### UC3"), "proposal.md va dato senza la sezione dei casi d'uso");
  assert.match(lettura.richieste[0]?.elementi[4]?.testo ?? "", /^RF-4 Pagamento ed emissione del biglietto\n\n.*via SMS/s);
});

test("RF-18, RF-148: leggiPerConfronto si ferma senza speccheck.json, con una configurazione non valida o un change inesistente", async () => {
  const senza = await leggiPerConfronto(path.join(CINEMA, "casi-d-uso"), "gestione-biglietteria");
  assert.equal(senza.stato, "ferma");
  assert.match(senza.stato === "ferma" ? senza.messaggio : "", /speccheck\.json/);

  const inesistente = await leggiPerConfronto(CINEMA, "inesistente");
  assert.deepEqual(inesistente, {
    stato: "ferma",
    messaggio: "Il change inesistente non esiste tra quelli letti. Change letti: gestione-biglietteria.",
  });

  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-"));
  try {
    await writeFile(path.join(cartella, "speccheck.json"), "{ non è json");
    const nonValida = await leggiPerConfronto(cartella, "c");
    assert.equal(nonValida.stato, "ferma");
    assert.match(nonValida.stato === "ferma" ? nonValida.messaggio : "", /^La configurazione della verifica non è valida:\n- /);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
});

test("RF-51, RF-52: preparaConfronto contiene istruzioni, esiti, testi dei casi d'uso ed elementi collegati", async () => {
  const materiale = preparaConfronto(await letturaCinema());
  for (const esito of ["coerente", "incoerente", "non pertinente", "non determinabile"]) assert.ok(materiale.includes(`\`${esito}\``), esito);
  for (const titolo of ["## UC1 Acquistare un biglietto", "## UC2 Autenticarsi", "## UC3 Applicare un codice sconto"]) {
    assert.ok(materiale.includes(titolo), titolo);
  }
  assert.ok(materiale.includes("#### RF-4"));
  assert.ok(materiale.includes("SmsNotificationAdapter"), "manca design.md");
  assert.ok(materiale.includes("speccheck_rapporto_confronto"));
  assert.ok(materiale.includes('"nonRiportati":[]'));
  assert.ok(materiale.includes("##### Scenario principale"), "i titoli del caso d'uso si abbassano di tre livelli");
});

test("RF-146, RF-151, RF-152: sul progetto cinema UC3 risulta non trovato nella proposta e UC1 incoerente", async () => {
  const lettura = await letturaCinema();
  const { rapporto, nonTrovati } = concludiConfronto(lettura, GIUDIZI_CINEMA);
  assert.deepEqual(nonTrovati, ["UC3"]);
  assert.match(rapporto, /## Casi d'uso non trovati nella proposta\n\n- \*\*UC3 Applicare un codice sconto\*\*: caso d'uso non trovato nella proposta/);
  assert.match(rapporto, /### UC1 Acquistare un biglietto: incoerente/);
  assert.match(rapporto, /### UC2 Autenticarsi: coperto/);
  assert.match(rapporto, /### UC3 Applicare un codice sconto: non coperto/);
  assert.match(rapporto, /- proposal\.md: incoerente\. Il codice del biglietto va via SMS, in UC1 via email\. Citazioni: «emissione del biglietto/);
  assert.match(rapporto, /- Passi e scenari non riportati: 1, 2, 3\./);
  assert.ok(
    rapporto.trimEnd().endsWith("Esito: 1 caso d'uso mancante, 1 caso d'uso da controllare. Non procedere con l'implementazione."),
  );
});

test("RF-151, RF-152: con tutti gli elementi coerenti e la lettura senza discrepanze si può procedere", async () => {
  const lettura = await letturaCinema();
  const { rapporto, nonTrovati } = concludiConfronto(lettura, tutteCoerenti());
  assert.deepEqual(nonTrovati, []);
  assert.match(rapporto, /## Casi d'uso non trovati nella proposta\n\nNessuno\./);
  assert.ok(rapporto.trimEnd().endsWith("Esito: tutti i casi d'uso sono coperti. Si può procedere con l'implementazione."));
});

test("RF-42, RF-53: un passo non riportato rende il caso d'uso parzialmente coperto e non permette di procedere", async () => {
  const lettura = await letturaCinema();
  const giudizi = tutteCoerenti().map((g) => (g.casoDUso === "UC2" ? { ...g, nonRiportati: ["4a"] } : g));
  const esiti = calcolaEsiti(lettura.richieste, validaGiudizi(lettura.richieste, giudizi));
  assert.deepEqual(esiti.map((e) => e.esito), ["coperto", "parzialmente coperto", "coperto"]);
  assert.match(componiRapporto(lettura, esiti), /Esito: 1 caso d'uso da controllare\. Non procedere/);
});

test("@req RF-53 @req RF-55 «nonRiportati» accetta i numeri dei passi e gli identificativi degli scenari del testo inviato", async () => {
  const lettura = await letturaCinema();
  // UC2 del progetto cinema: passi da 1 a 5 e lo scenario alternativo 4a
  const giudizi = tutteCoerenti().map((g) => (g.casoDUso === "UC2" ? { ...g, nonRiportati: ["5", " 4a "] } : g));
  const uc2 = validaGiudizi(lettura.richieste, giudizi).find((g) => g.casoDUso === "UC2");
  assert.deepEqual(uc2?.nonRiportati, ["5", "4a"]);
});

test("@req RF-53 @req RF-55 «nonRiportati» rifiuta passi e scenari che il testo del caso d'uso non ha", async () => {
  const lettura = await letturaCinema();
  const giudizi = tutteCoerenti().map((g) => (g.casoDUso === "UC2" ? { ...g, nonRiportati: ["2", "6", "2a", "UC2", "4A"] } : g));
  const errore = (() => {
    try {
      validaGiudizi(lettura.richieste, giudizi);
    } catch (e) {
      return (e as Error).message;
    }
    return "";
  })();
  for (const n of ["6", "2a", "UC2", "4A"]) {
    assert.ok(errore.includes(`UC2: «nonRiportati» cita «${n}», che non è un passo né uno scenario alternativo o di errore del caso d'uso`), errore);
  }
  assert.ok(!errore.includes("cita «2»"), errore);
});

test("RF-55: validaGiudizi rifiuta giudizi mancanti, ripetuti, inventati o incompleti", async () => {
  const { richieste } = await letturaCinema();
  const [uc1, uc2, uc3] = GIUDIZI_CINEMA as [(typeof GIUDIZI_CINEMA)[number], (typeof GIUDIZI_CINEMA)[number], (typeof GIUDIZI_CINEMA)[number]];
  const errore = (risposta: unknown) => {
    try {
      validaGiudizi(richieste, risposta);
    } catch (e) {
      return (e as Error).message;
    }
    return "";
  };
  assert.match(errore({ giudizi: [] }), /devono essere un elenco/);
  assert.match(errore([uc1, uc2]), /manca il giudizio di UC3/);
  assert.match(errore([uc1, uc1, uc2, uc3]), /giudizio 2: UC1 ha già un giudizio/);
  assert.match(errore([...GIUDIZI_CINEMA, { ...uc3, casoDUso: "UC9" }]), /il caso d'uso UC9 non è tra quelli da giudicare/);
  assert.match(errore([...GIUDIZI_CINEMA, 3]), /giudizio 4: non è un oggetto/);
  assert.match(errore([uc1, uc2, { ...uc3, elementi: "x" }]), /UC3: «elementi» deve essere un elenco/);
  assert.match(errore([uc1, uc2, { ...uc3, nonRiportati: undefined }]), /UC3: «nonRiportati» deve essere un elenco/);
  assert.match(errore([uc1, uc2, { ...uc3, elementi: [uc3.elementi[0]] }]), /UC3: manca il giudizio dell'elemento design\.md/);
  assert.match(errore([uc1, uc2, { ...uc3, elementi: [...uc3.elementi, uc3.elementi[0]] }]), /UC3: l'elemento proposal\.md ha già un giudizio/);
  assert.match(errore([uc1, uc2, { ...uc3, elementi: [...uc3.elementi, elemento("RF-9", "coerente")] }]), /l'elemento RF-9 non è tra quelli collegati/);
  assert.match(errore([uc1, uc2, { ...uc3, elementi: [...uc3.elementi, 7] }]), /l'elemento undefined non è tra quelli collegati/);
  const conElemento = (e: object) => [uc1, uc2, { ...uc3, elementi: [e, uc3.elementi[1]] }];
  assert.match(errore(conElemento(elemento("proposal.md", "assente"))), /"assente" non è un esito ammesso/);
  assert.match(errore(conElemento(elemento("proposal.md", "non pertinente", " "))), /UC3, proposal\.md: manca la motivazione/);
  assert.match(errore(conElemento(elemento("proposal.md", "non pertinente", "m", [" "]))), /serve almeno una citazione/);
  assert.match(errore(conElemento({ ...elemento("proposal.md", "non pertinente"), citazioni: "frase" })), /serve almeno una citazione/);
});

test("RF-55: validaGiudizi rimette giudizi ed elementi nell'ordine delle richieste e ripulisce gli spazi", async () => {
  const { richieste } = await letturaCinema();
  const giudizi = [...GIUDIZI_CINEMA].reverse().map((g) => ({
    ...g,
    elementi: [...g.elementi].reverse().map((e) => ({ ...e, motivazione: ` ${e.motivazione} `, citazioni: [" riducendo le code ", "", "alle casse fisiche"] })),
    nonRiportati: g.nonRiportati.map((n) => ` ${n} `),
  }));
  const validi = validaGiudizi(richieste, giudizi);
  assert.deepEqual(validi.map((g) => g.casoDUso), ["UC1", "UC2", "UC3"]);
  assert.deepEqual(validi[0]?.elementi.map((e) => e.elemento), ["proposal.md", "design.md", "RF-2", "RF-3", "RF-4"]);
  assert.deepEqual(validi[0]?.elementi[0]?.citazioni, ["riducendo le code", "alle casse fisiche"]);
  assert.equal(validi[2]?.elementi[0]?.motivazione, "Nessun codice sconto.");
  assert.deepEqual(validi[2]?.nonRiportati, ["1", "2", "3"]);
});

test("RF-32, RF-42: un caso d'uso senza testo non si giudica e risulta non giudicato", () => {
  const richieste: Richiesta[] = [{ casoDUso: "UC7", elementi: [{ nome: "proposal.md", testo: "p" }, { nome: "design.md", testo: "d" }] }];
  const lettura: LetturaPronta = {
    stato: "pronta",
    change: "c",
    richieste,
    segnalazioni: {
      discrepanze: [{ tipo: "caso d'uso senza testo", gravita: "media", descrizione: "UC7 (casi-d-uso/a.md:3)" }],
      avvisi: ["ingresso mancante: codice"],
    },
  };
  const materiale = preparaConfronto(lettura);
  assert.match(materiale, /## UC7\n\nNessun file dei casi d'uso ha il testo di questo caso d'uso: non si giudica\./);
  assert.ok(materiale.includes('{"giudizi":[]}'));
  const { rapporto } = concludiConfronto(lettura, []);
  assert.match(rapporto, /### UC7: non giudicato\n\nNessun file dei casi d'uso ha il testo/);
  assert.match(rapporto, /- media: caso d'uso senza testo: UC7 \(casi-d-uso\/a\.md:3\)\n- avviso: ingresso mancante: codice/);
  assert.ok(
    rapporto.trimEnd().endsWith("Esito: 1 caso d'uso da controllare, 1 discrepanza della lettura. Non procedere con l'implementazione."),
  );
});

test("RF-151: esitoComplessivo distingue singolare e plurale", () => {
  const esiti = [
    { esito: "non coperto", nonTrovato: true },
    { esito: "non coperto", nonTrovato: true },
    { esito: "incoerente", nonTrovato: false },
    { esito: "non determinabile", nonTrovato: false },
  ] as const;
  assert.equal(
    esitoComplessivo(esiti, 2),
    "Esito: 2 casi d'uso mancanti, 2 casi d'uso da controllare, 2 discrepanze della lettura. Non procedere con l'implementazione.",
  );
});

test("RF-151, RF-152: senza casi d'uso il confronto non dice che si può procedere", () => {
  assert.equal(esitoComplessivo([]), "Esito: nessun caso d'uso confrontato. Non procedere con l'implementazione.");
});

test("leggiPerConfronto si ferma se proposal.md non ha casi d'uso da cercare (RF-147)", async () => {
  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-"));
  try {
    const changeDir = path.join(cartella, "openspec", "changes", "senza-casi");
    await mkdir(changeDir, { recursive: true });
    await mkdir(path.join(cartella, "casi-d-uso"));
    await writeFile(
      path.join(cartella, "speccheck.json"),
      JSON.stringify({
        casiDUso: { percorsi: ["casi-d-uso"] },
        openspec: { percorsi: ["openspec"] },
        codice: { percorsi: ["codice"] },
      }),
    );
    await writeFile(path.join(changeDir, "proposal.md"), "# Proposta\n\n## Perché\n\nUn change senza la sezione dei casi d'uso.\n");
    await writeFile(path.join(changeDir, "design.md"), "# Design\n\nNessun componente.\n");
    assert.deepEqual(await leggiPerConfronto(cartella, "senza-casi"), {
      stato: "ferma",
      messaggio:
        "Il change senza-casi non ha casi d'uso da cercare: serve in proposal.md la sezione «Casi d'uso», con un titolo " +
        "«### UCn Titolo» per caso d'uso. Il confronto non si fa.",
    });
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
});

test("RF-145, RF-146: senza design.md i casi d'uso si giudicano con gli elementi presenti e UC3 resta non trovato", async () => {
  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-"));
  try {
    await cp(CINEMA, cartella, { recursive: true });
    await rm(path.join(cartella, "openspec", "changes", "gestione-biglietteria", "design.md"));
    const lettura = await leggiPerConfronto(cartella, "gestione-biglietteria");
    assert.equal(lettura.stato, "pronta");
    assert.deepEqual(
      lettura.richieste.map((r) => [r.casoDUso, r.elementi.map((e) => e.nome)]),
      [
        ["UC1", ["proposal.md", "RF-2", "RF-3", "RF-4"]],
        ["UC2", ["proposal.md", "RF-1"]],
        ["UC3", ["proposal.md"]],
      ],
    );
    const senzaDesign = GIUDIZI_CINEMA.map((g) => ({ ...g, elementi: g.elementi.filter((e) => e.elemento !== "design.md") }));
    const esiti = calcolaEsiti(lettura.richieste, validaGiudizi(lettura.richieste, senzaDesign));
    assert.deepEqual(esiti.filter((e) => e.nonTrovato).map((e) => e.casoDUso), ["UC3"]);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
});

test("una richiesta oltre il limite di dimensione non parte e il caso d'uso risulta non giudicato (RF-58)", async () => {
  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-"));
  try {
    await cp(CINEMA, cartella, { recursive: true });
    // RF-1 è collegato solo a UC2: il suo testo porta oltre il limite la sola richiesta di UC2
    const spec = path.join(cartella, "openspec", "changes", "gestione-biglietteria", "specs", "biglietteria", "spec.md");
    const lungo = " parola".repeat(Math.ceil(LIMITE_CARATTERI_RICHIESTA / 7));
    const testoSpec = await readFile(spec, "utf8");
    await writeFile(spec, testoSpec.replace("a un account registrato.", `a un account registrato.${lungo}`));
    const lettura = await leggiPerConfronto(cartella, "gestione-biglietteria");
    assert.equal(lettura.stato, "pronta");
    assert.deepEqual(
      lettura.richieste.map((r) => [r.casoDUso, r.nonOttenuto !== undefined]),
      [
        ["UC1", false],
        ["UC2", true],
        ["UC3", false],
      ],
    );
    assert.match(lettura.richieste[1]?.nonOttenuto ?? "", /oltre il limite di 32000 \(RF-58\)/);

    const materiale = preparaConfronto(lettura);
    assert.match(materiale, /Per ognuno dei 2 casi d'uso da giudicare/);
    assert.match(materiale, /## UC2 [^\n]*\n\nGiudizio non ottenuto: testi della richiesta di \d+ caratteri/);
    assert.ok(!materiale.includes(lungo), "i testi oltre il limite non vanno al modello");
    assert.ok(!materiale.includes('"casoDUso":"UC2"'));

    const senzaUC2 = GIUDIZI_CINEMA.filter((g) => g.casoDUso !== "UC2");
    assert.throws(() => validaGiudizi(lettura.richieste, GIUDIZI_CINEMA), /UC2 non è tra quelli da giudicare/);
    const esiti = calcolaEsiti(lettura.richieste, validaGiudizi(lettura.richieste, senzaUC2));
    const uc2 = esiti.find((e) => e.casoDUso === "UC2");
    assert.equal(uc2?.esito, "non giudicato");
    assert.equal(uc2?.giudizio, undefined);
    const { rapporto } = concludiConfronto(lettura, senzaUC2);
    assert.match(rapporto, /### UC2 [^\n]*: non giudicato\n\nGiudizio non ottenuto: testi della richiesta di \d+ caratteri/);
    assert.match(rapporto, /oltre il limite di 32000 \(RF-58\)\. Il caso d'uso non è stato giudicato\./);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
});

test("una richiesta esattamente al limite di dimensione parte (RF-58)", () => {
  const testoCaso = "x".repeat(LIMITE_CARATTERI_RICHIESTA - 2);
  const lettura: LetturaPronta = {
    stato: "pronta",
    change: "c",
    richieste: [
      {
        casoDUso: "UC1",
        testo: {
          id: "UC1",
          nome: "Titolo",
          file: "casi-d-uso/uc1.md",
          riga: 1,
          voci: [],
          passi: [{ numero: 1, testo: testoCaso }],
          scenariAlternativi: [],
          scenariDiErrore: [],
          relazioni: "",
          termini: "",
        },
        elementi: [{ nome: "proposal.md", testo: "pp" }],
      },
    ],
    segnalazioni: { discrepanze: [], avvisi: [] },
  };
  assert.match(preparaConfronto(lettura), /Per ognuno dei 1 casi d'uso da giudicare/);
});

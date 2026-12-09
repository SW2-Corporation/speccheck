import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { leggiProgetto } from "../src/file-progetto.ts";
import { casiNonTrovati, componiRapporto, esitoComplessivo, preparaConfronto, validaEsiti, type EsitoCasoDUso } from "../src/confronto.ts";

// Progetto di prova con discrepanze note: UC3 non compare in proposal.md né in design.md (discrepanze.md, punto 2).
const CINEMA = fileURLToPath(new URL("../esempi/progetto-cinema/", import.meta.url));
const { casi, change } = await leggiProgetto(CINEMA, "gestione-biglietteria");

// Esiti come li darebbe l'LLM seguendo la skill sul progetto cinema.
const ESITI_CINEMA: EsitoCasoDUso[] = [
  { id: "UC1", esito: "incoerente", motivazione: 'proposal.md: "emissione del biglietto con invio codice via SMS"; UC1 lo invia via email.' },
  { id: "UC2", esito: "coperto", motivazione: 'proposal.md: "Autenticazione degli utenti registrati tramite email e password."' },
  { id: "UC3", esito: "non coperto", motivazione: "Né proposal.md né design.md parlano di codici sconto o di riduzioni del prezzo." },
];

test("preparaConfronto contiene istruzioni, tutti i casi d'uso, proposal.md e design.md", () => {
  const materiale = preparaConfronto(casi, change);
  for (const titolo of ["UC1 Acquistare un biglietto", "UC2 Autenticarsi", "UC3 Applicare un codice sconto"]) {
    assert.ok(materiale.includes(`### ${titolo}`), titolo);
  }
  for (const esito of ["coperto", "parzialmente coperto", "non coperto", "incoerente", "non determinabile"]) {
    assert.ok(materiale.includes(`\`${esito}\``), esito);
  }
  assert.ok(materiale.includes("SmsNotificationAdapter"), "manca design.md");
  assert.ok(materiale.includes("riducendo le code alle casse"), "manca proposal.md");
  assert.ok(!materiale.includes("SHALL"), "specs/ non va dato all'LLM");
  assert.ok(materiale.includes("speccheck_rapporto_confronto"));
});

test("preparaConfronto abbassa i titoli dei file inclusi ma non tocca il diagramma", () => {
  const materiale = preparaConfronto(casi, change);
  assert.ok(materiale.includes("#### UC3 Applicare un codice sconto"));
  assert.ok(materiale.includes("##### Scenario principale"));
  assert.ok(materiale.includes("### Proposal: sistema di biglietteria online del cinema"));
  assert.ok(!/^#+ (?:usecase-beta|direction LR)/m.test(materiale));
});

test("sul progetto cinema il rapporto segnala UC3 come caso d'uso non trovato", () => {
  const esiti = validaEsiti(casi, ESITI_CINEMA);
  assert.deepEqual(casiNonTrovati(casi, esiti).map((caso) => caso.id), ["UC3"]);
  const rapporto = componiRapporto(change, casi, esiti);
  assert.match(rapporto, /## Casi d'uso non trovati\n\n- \*\*UC3 Applicare un codice sconto\*\* \(`UC3-applicare-un-codice-sconto\.md`\)/);
  assert.match(rapporto, /\| UC1 Acquistare un biglietto \| incoerente \|/);
  assert.ok(
    rapporto.trimEnd().endsWith("Esito: 1 caso d'uso mancante, 1 caso d'uso da controllare. Non procedere con l'implementazione."),
  );
});

test("con tutti i casi d'uso coperti il rapporto non ne elenca e permette di procedere", () => {
  const esiti = validaEsiti(casi, ESITI_CINEMA.map((voce) => ({ ...voce, esito: "coperto" })));
  const rapporto = componiRapporto(change, casi, esiti);
  assert.match(rapporto, /## Casi d'uso non trovati\n\nNessuno\./);
  assert.ok(rapporto.trimEnd().endsWith("Esito: tutti i casi d'uso sono coperti. Si può procedere con l'implementazione."));
});

test("senza casi d'uso mancanti ma con uno incoerente il rapporto non permette di procedere", () => {
  const esiti = validaEsiti(casi, ESITI_CINEMA.map((voce) => ({ ...voce, esito: voce.id === "UC1" ? "incoerente" : "coperto" })));
  const rapporto = componiRapporto(change, casi, esiti);
  assert.match(rapporto, /## Casi d'uso non trovati\n\nNessuno\./);
  assert.ok(rapporto.trimEnd().endsWith("Esito: 1 caso d'uso da controllare. Non procedere con l'implementazione."));
  assert.ok(!rapporto.includes("Si può procedere"));
});

test("parzialmente coperto e non determinabile non permettono di procedere", () => {
  for (const esito of ["parzialmente coperto", "non determinabile"] as const) {
    assert.match(esitoComplessivo([{ id: "UC1", esito, motivazione: "x" }]), /Non procedere/, esito);
  }
});

test("componiRapporto protegge le barre verticali della tabella", () => {
  const esiti = validaEsiti(casi, ESITI_CINEMA.map((voce) => ({ ...voce, motivazione: "a | b" })));
  assert.ok(componiRapporto(change, casi, esiti).includes("a \| b"));
});

test("validaEsiti rimette gli esiti nell'ordine dei casi d'uso", () => {
  assert.deepEqual(validaEsiti(casi, [...ESITI_CINEMA].reverse()).map((voce) => voce.id), ["UC1", "UC2", "UC3"]);
});

test("validaEsiti rifiuta esiti mancanti, ripetuti, inventati o non ammessi", () => {
  const [uc1, uc2, uc3] = ESITI_CINEMA;
  assert.throws(() => validaEsiti(casi, [uc1, uc2]), /manca l'esito di UC3 Applicare un codice sconto/);
  assert.throws(() => validaEsiti(casi, [uc1, uc1, uc2, uc3]), /UC1 ha già un esito/);
  assert.throws(() => validaEsiti(casi, [...ESITI_CINEMA, { id: "UC9", esito: "coperto", motivazione: "x" }]), /UC9 non esiste/);
  assert.throws(() => validaEsiti(casi, [uc1, uc2, { ...uc3, esito: "assente" }]), /"assente" non è un esito ammesso/);
  assert.throws(() => validaEsiti(casi, [uc1, uc2, { ...uc3, motivazione: " " }]), /UC3 non ha la motivazione/);
  assert.throws(() => validaEsiti(casi, { esiti: ESITI_CINEMA }), /devono essere un elenco/);
});

test("validaEsiti non ripete 'manca l'esito' per un caso d'uso con esito sbagliato", () => {
  const [uc1, uc2, uc3] = ESITI_CINEMA;
  assert.throws(
    () => validaEsiti(casi, [uc1, uc2, { ...uc3, esito: "assente" }]),
    (errore: Error) => !errore.message.includes("manca l'esito"),
  );
});

test("esitoComplessivo distingue singolare e plurale", () => {
  const esiti: EsitoCasoDUso[] = [
    { id: "UC1", esito: "non coperto", motivazione: "x" },
    { id: "UC2", esito: "non coperto", motivazione: "x" },
    { id: "UC3", esito: "incoerente", motivazione: "x" },
    { id: "UC4", esito: "parzialmente coperto", motivazione: "x" },
  ];
  assert.equal(
    esitoComplessivo(esiti),
    "Esito: 2 casi d'uso mancanti, 2 casi d'uso da controllare. Non procedere con l'implementazione.",
  );
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { controllaGiudizi, type Richiesta } from "../src/confronto.ts";

// Controllo della risposta caso d'uso per caso d'uso (decisione 04, tentativi del giudizio): `controllaGiudizi` è
// usato dalla Verifica di un change per accettare i giudizi validi e rimandare solo i casi d'uso con problemi (RF-56).
// I test di `validaGiudizi` provano i messaggi; questi provano come la risposta si divide tra accettati, problemi e
// voci non attribuibili.

/** Richiesta con un passo e uno scenario alternativo, e un solo elemento collegato. */
const richiesta = (casoDUso: string, altro: Partial<Richiesta> = {}): Richiesta => ({
  casoDUso,
  testo: {
    id: casoDUso,
    nome: `Caso ${casoDUso}`,
    file: `casi-d-uso/${casoDUso}.md`,
    riga: 1,
    voci: [],
    passi: [{ numero: 1, testo: `Lo Spettatore conferma la prenotazione di ${casoDUso}.` }],
    scenariAlternativi: [{ id: "1a", testo: "Il posto è già occupato." }],
    scenariDiErrore: [],
    relazioni: "",
    termini: "",
  },
  elementi: [{ nome: "proposal.md", testo: "La proposta tratta la prenotazione dei posti." }],
  ...altro,
});

/** Giudizio valido: citazione di almeno tre parole presa dal testo inviato. */
const giudizio = (casoDUso: string, altro: Record<string, unknown> = {}) => ({
  casoDUso,
  elementi: [{ elemento: "proposal.md", esito: "coerente", motivazione: "tratta il caso", citazioni: ["Lo Spettatore conferma"] }],
  nonRiportati: [],
  ...altro,
});

const UC1 = richiesta("UC1");
const UC2 = richiesta("UC2");

test("RF-56 controllaGiudizi accetta i casi d'uso con un giudizio valido e tiene i problemi solo degli altri", () => {
  const controllo = controllaGiudizi([UC1, UC2], [giudizio("UC1", { nonRiportati: ["9"] }), giudizio("UC2")]);
  assert.deepEqual(controllo.accettati.map((g) => g.casoDUso), ["UC2"]);
  assert.deepEqual([...controllo.problemi.keys()], ["UC1"]);
  assert.match(controllo.problemi.get("UC1")![0]!, /«nonRiportati» cita «9», che non è un passo né uno scenario alternativo/);
  assert.deepEqual(controllo.nonAttribuibili, []);
});

test("@req RF-53 «nonRiportati» accetta uno scenario di errore del testo inviato e rifiuta quello di un altro caso d'uso", () => {
  const conErrore = richiesta("UC3", {
    testo: { ...(UC1.testo as NonNullable<Richiesta["testo"]>), id: "UC3", scenariDiErrore: [{ id: "1b", testo: "Il pagamento è rifiutato." }] },
  });
  const accettato = controllaGiudizi([conErrore], [giudizio("UC3", { nonRiportati: ["1a", "1b"] })]);
  assert.deepEqual(accettato.accettati[0]?.nonRiportati, ["1a", "1b"]);
  const rifiutato = controllaGiudizi([UC1], [giudizio("UC1", { nonRiportati: ["1b"] })]);
  assert.match(rifiutato.problemi.get("UC1")![0]!, /cita «1b», che non è un passo né uno scenario alternativo o di errore del caso d'uso/);
});

test("RF-56 i giudizi accettati seguono l'ordine delle richieste, non quello della risposta", () => {
  const controllo = controllaGiudizi([UC1, UC2], [giudizio("UC2"), giudizio("UC1", { nonRiportati: [" 1a "] })]);
  assert.deepEqual(controllo.accettati.map((g) => g.casoDUso), ["UC1", "UC2"]);
  assert.deepEqual(controllo.accettati[0]!.nonRiportati, ["1a"]);
  assert.equal(controllo.problemi.size, 0);
});

test("RF-56 un caso d'uso con due giudizi non è accettato, anche se il primo è valido", () => {
  const controllo = controllaGiudizi([UC1, UC2], [giudizio("UC1"), giudizio("UC2"), giudizio("UC1")]);
  assert.deepEqual(controllo.accettati.map((g) => g.casoDUso), ["UC2"]);
  assert.deepEqual(controllo.problemi.get("UC1"), ["giudizio 3: UC1 ha già un giudizio"]);
});

test("RF-56 un caso d'uso senza giudizio nella risposta non è tra i problemi", () => {
  const controllo = controllaGiudizi([UC1, UC2], [giudizio("UC1")]);
  assert.deepEqual(controllo.accettati.map((g) => g.casoDUso), ["UC1"]);
  assert.equal(controllo.problemi.size, 0);
  assert.deepEqual(controllo.nonAttribuibili, []);
});

test("RF-56 le voci dei casi d'uso già chiusi si ignorano e non fermano gli altri", () => {
  const chiusi = new Map([["UC1", "è già giudicato"]]);
  const controllo = controllaGiudizi([UC2], [giudizio("UC1"), giudizio("UC2")], chiusi);
  assert.deepEqual(controllo.accettati.map((g) => g.casoDUso), ["UC2"]);
  assert.deepEqual(controllo.nonAttribuibili, ["giudizio 1: UC1 è già giudicato: questo giudizio si ignora"]);
  assert.equal(controllo.problemi.size, 0);
});

test("RF-56 una voce che non è un oggetto o di un caso d'uso non richiesto non conta e non ferma gli altri", () => {
  const controllo = controllaGiudizi([UC1], [3, giudizio("UC9"), giudizio("UC1")]);
  assert.deepEqual(controllo.accettati.map((g) => g.casoDUso), ["UC1"]);
  assert.deepEqual(controllo.nonAttribuibili, [
    "giudizio 1: non è un oggetto",
    "giudizio 2: il caso d'uso UC9 non è tra quelli da giudicare",
  ]);
  assert.equal(controllo.problemi.size, 0);
});

test("RF-56 le richieste senza testo o non ottenute non sono da giudicare", () => {
  const senzaTesto: Richiesta = { casoDUso: "UC3", elementi: UC1.elementi };
  const nonOttenuta = richiesta("UC4", { nonOttenuto: "supera il limite di dimensione" });
  const controllo = controllaGiudizi([senzaTesto, nonOttenuta], [giudizio("UC3"), giudizio("UC4")]);
  assert.deepEqual(controllo.accettati, []);
  assert.deepEqual(controllo.nonAttribuibili, [
    "giudizio 1: il caso d'uso UC3 non è tra quelli da giudicare",
    "giudizio 2: il caso d'uso UC4 non è tra quelli da giudicare",
  ]);
});

test("RF-55 controllaGiudizi rifiuta una risposta che non è un elenco", () => {
  assert.throws(() => controllaGiudizi([UC1], giudizio("UC1")), /I giudizi devono essere un elenco di oggetti/);
});

// Tentativi e memoria della Verifica di un change tra i due tool (decisione 04; risposte di SW2-Corporation/docs#354).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VerificaChange, verificaDelChange } from "../src/verifica-confronto.ts";
import type { EsitoConfronto, LetturaPronta } from "../src/confronto.ts";
import { CARTELLA_VERIFICHE, leggiVerifiche } from "../src/verifiche.ts";

const CINEMA = path.join(fileURLToPath(new URL("..", import.meta.url)), "esempi", "progetto-cinema");
const CHANGE = "gestione-biglietteria";
const DATA = "2026-12-12T10:00:00.000Z";
// da proposal.md, che ogni richiesta del progetto cinema contiene (docs#215, punto 11)
const CITAZIONE = "riducendo le code alle casse fisiche del cinema";

const ELEMENTI: Readonly<Record<string, readonly string[]>> = {
  UC1: ["proposal.md", "design.md", "RF-2", "RF-3", "RF-4"],
  UC2: ["proposal.md", "design.md", "RF-1"],
  UC3: ["proposal.md", "design.md"],
};

/** Giudizio accettato del caso d'uso: tutti gli elementi coerenti, con la citazione da proposal.md. */
const buono = (casoDUso: string) => ({
  casoDUso,
  elementi: (ELEMENTI[casoDUso] ?? []).map((elemento) => ({ elemento, esito: "coerente", motivazione: "m", citazioni: [CITAZIONE] })),
  nonRiportati: [],
});

/** Giudizio non accettato: un esito che non è tra quelli ammessi. */
const sbagliato = (casoDUso: string) => {
  const giudizio = buono(casoDUso);
  return { ...giudizio, elementi: giudizio.elementi.map((e) => ({ ...e, esito: "forse" })) };
};

async function conCinema(prova: (cartella: string, verifica: VerificaChange) => Promise<void>): Promise<void> {
  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-tentativi-"));
  try {
    await cp(CINEMA, cartella, { recursive: true });
    const verifica = new VerificaChange();
    assert.match(await verifica.preparaVerifica(cartella, CHANGE), /^# Confronto di SpecCheck: change gestione-biglietteria/);
    await prova(cartella, verifica);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
}

async function nienteRegistrato(cartella: string): Promise<void> {
  await assert.rejects(readdir(path.join(cartella, CARTELLA_VERIFICHE)), { code: "ENOENT" });
}

function testo(conclusa: Awaited<ReturnType<VerificaChange["concludiVerifica"]>>): string {
  assert.notEqual(conclusa.stato, "registrata");
  return conclusa.stato === "registrata" ? "" : conclusa.testo;
}

test("RF-56, decisione 04: la risposta da completare non ha sezioni vuote", () =>
  conCinema(async (cartella, verifica) => {
    const conclusa = await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1"), sbagliato("UC2"), buono("UC3")], DATA);
    assert.equal(conclusa.stato, "da completare");
    const risposta = testo(conclusa);
    assert.match(risposta, /## Da correggere e rimandare, una volta sola\n/);
    for (const sezione of ["## Ancora da giudicare", "## Voci ignorate", "## Giudizi non ottenuti"]) {
      assert.ok(!risposta.includes(sezione), `${sezione} senza voci`);
    }
    await nienteRegistrato(cartella);
  }));

test("RF-56, decisione 04: i tentativi si contano per caso d'uso; si rimandano solo i casi d'uso non accettati", () =>
  conCinema(async (cartella, verifica) => {
    const prima = await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1"), sbagliato("UC2")], DATA);
    assert.equal(prima.stato, "da completare");
    const risposta = testo(prima);
    assert.match(risposta, /Giudizi accettati: UC1\./);
    assert.match(risposta, /## Da correggere e rimandare, una volta sola\n[\s\S]*- UC2:\n  - UC2, proposal\.md: "forse" non è un esito ammesso/);
    assert.match(risposta, /## Ancora da giudicare\n\n- UC3: nessun giudizio ricevuto\./);
    await nienteRegistrato(cartella);

    const seconda = await verifica.concludiVerifica(cartella, CHANGE, [buono("UC2"), buono("UC3")], DATA);
    assert.equal(seconda.stato, "registrata");
    const [registrata] = await leggiVerifiche(cartella);
    assert.deepEqual(registrata?.esiti.map((e) => [e.id, e.esito]), [["UC1", "coperto"], ["UC2", "coperto"], ["UC3", "coperto"]]);
  }));

test("RF-57, RF-42: con la seconda risposta non accettata il caso d'uso è «non giudicato», con il motivo nella motivazione e nell'avviso", () =>
  conCinema(async (cartella, verifica) => {
    await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1"), sbagliato("UC2"), buono("UC3")], DATA);
    const conclusa = await verifica.concludiVerifica(cartella, CHANGE, [sbagliato("UC2")], DATA);
    assert.equal(conclusa.stato, "registrata");
    assert.match(conclusa.rapporto, /### UC2 .+: non giudicato\n\nGiudizio non ottenuto: giudizio non accettato neppure dopo la nuova richiesta: /);
    const [registrata] = await leggiVerifiche(cartella);
    const uc2 = registrata?.esiti.find((e) => e.id === "UC2");
    assert.equal(uc2?.esito, "non giudicato");
    assert.match(uc2?.motivazione ?? "", /^Giudizio non ottenuto: giudizio non accettato neppure dopo la nuova richiesta: UC2, proposal\.md: "forse"/);
    assert.ok(registrata?.avvisi.some((a) => /^caso d'uso non giudicato: UC2 .+: giudizio non accettato neppure dopo la nuova richiesta: /.test(a)));
    assert.deepEqual(registrata?.esiti.filter((e) => e.id !== "UC2").map((e) => e.esito), ["coperto", "coperto"]);
  }));

test("RF-56, decisione 04: due giudizi dello stesso caso d'uso sono un problema di quel caso d'uso e contano come risposta", () =>
  conCinema(async (cartella, verifica) => {
    const prima = await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1"), buono("UC1"), buono("UC2"), buono("UC3")], DATA);
    assert.match(testo(prima), /- UC1:\n  - giudizio 2: UC1 ha già un giudizio/);
    assert.match(testo(prima), /Giudizi accettati: UC2, UC3\./);
    const seconda = await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1"), buono("UC1")], DATA);
    assert.equal(seconda.stato, "registrata");
    const [registrata] = await leggiVerifiche(cartella);
    assert.equal(registrata?.esiti.find((e) => e.id === "UC1")?.esito, "non giudicato");
  }));

test("decisione 04: il giudizio di un caso d'uso già accettato si ignora e vale quello accettato", () =>
  conCinema(async (cartella, verifica) => {
    await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1"), sbagliato("UC2")], DATA);
    const incoerente = { ...buono("UC1"), elementi: buono("UC1").elementi.map((e) => ({ ...e, esito: "incoerente" })) };
    const conclusa = await verifica.concludiVerifica(cartella, CHANGE, [incoerente, sbagliato("UC1")], DATA);
    const risposta = testo(conclusa);
    assert.match(risposta, /- giudizio 1: UC1 ha già un giudizio accettato, che resta valido: questo giudizio si ignora/);
    assert.match(risposta, /- giudizio 2: UC1 ha già un giudizio accettato/);
    // UC2 non è stato mandato: non conta e resta da rimandare una volta
    const finale = await verifica.concludiVerifica(cartella, CHANGE, [buono("UC2"), buono("UC3")], DATA);
    assert.equal(finale.stato, "registrata");
    const [registrata] = await leggiVerifiche(cartella);
    assert.deepEqual(registrata?.esiti.map((e) => e.esito), ["coperto", "coperto", "coperto"]);
  }));

test("decisione 04: una voce che non riguarda un caso d'uso da giudicare non conta e non ferma le altre", () =>
  conCinema(async (cartella, verifica) => {
    const prima = await verifica.concludiVerifica(cartella, CHANGE, ["testo", { ...buono("UC9") }, buono("UC1")], DATA);
    const risposta = testo(prima);
    assert.match(risposta, /## Voci ignorate\n\n- giudizio 1: non è un oggetto\n- giudizio 2: il caso d'uso UC9 non è tra quelli da giudicare/);
    assert.match(risposta, /Giudizi accettati: UC1\./);
    assert.doesNotMatch(risposta, /Da correggere/);
    // le voci sbagliate non hanno contato: UC2 ha ancora le sue due risposte
    await verifica.concludiVerifica(cartella, CHANGE, [sbagliato("UC2"), buono("UC3")], DATA);
    const finale = await verifica.concludiVerifica(cartella, CHANGE, [buono("UC2")], DATA);
    assert.equal(finale.stato, "registrata");
  }));

test("decisione 04: senza preparazione in memoria il secondo tool chiede di richiamare il primo e non registra niente", async () => {
  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-tentativi-"));
  try {
    await cp(CINEMA, cartella, { recursive: true });
    const verifica = new VerificaChange();
    const conclusa = await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1"), buono("UC2"), buono("UC3")], DATA);
    assert.equal(conclusa.stato, "non preparata");
    assert.match(testo(conclusa), /richiama speccheck_prepara_confronto/);
    await nienteRegistrato(cartella);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
});

test("decisione 04: dopo la registrazione la memoria del change si svuota", () =>
  conCinema(async (cartella, verifica) => {
    assert.equal((await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1"), buono("UC2"), buono("UC3")], DATA)).stato, "registrata");
    assert.equal((await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1")], DATA)).stato, "non preparata");
  }));

test("RF-56, decisione 04: una nuova preparazione dello stesso change riparte da zero", () =>
  conCinema(async (cartella, verifica) => {
    await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1"), sbagliato("UC2"), buono("UC3")], DATA);
    await verifica.preparaVerifica(cartella, CHANGE);
    // UC1 non è più accettato e UC2 ha di nuovo due risposte
    const prima = await verifica.concludiVerifica(cartella, CHANGE, [sbagliato("UC2")], DATA);
    assert.match(testo(prima), /Giudizi accettati: nessuno\./);
    assert.match(testo(prima), /- UC2:/);
    await nienteRegistrato(cartella);
  }));

test("RF-55, decisione 04: il secondo tool controlla le citazioni sui testi mandati, anche se un file cambia tra le due chiamate", () =>
  conCinema(async (cartella, verifica) => {
    const proposta = path.join(cartella, "openspec", "changes", CHANGE, "proposal.md");
    const originale = await readFile(proposta, "utf8");
    assert.ok(originale.includes(CITAZIONE));
    await writeFile(proposta, originale.replace(CITAZIONE, "riducendo le attese allo sportello"));
    const conclusa = await verifica.concludiVerifica(cartella, CHANGE, [buono("UC1"), buono("UC2"), buono("UC3")], DATA);
    assert.equal(conclusa.stato, "registrata");
  }));

test("RF-58, decisione 04: il motivo del giudizio non ottenuto per il limite va nella motivazione e nell'avviso", () => {
  const lettura: LetturaPronta = { stato: "pronta", change: "prova", richieste: [], segnalazioni: { discrepanze: [], avvisi: [] } };
  const motivo = "i testi della richiesta superano il limite di 32000 caratteri";
  const esiti: EsitoConfronto[] = [{ casoDUso: "UC4", titolo: "Restituire", esito: "non giudicato", nonTrovato: false, nonOttenuto: motivo }];
  const verifica = verificaDelChange(lettura, esiti, DATA);
  assert.deepEqual(verifica.esiti, [{ id: "UC4", esito: "non giudicato", motivazione: `Giudizio non ottenuto: ${motivo}.` }]);
  assert.deepEqual(verifica.avvisi, [`caso d'uso non giudicato: UC4 Restituire: ${motivo}`]);
});

test("RF-57, decisione 04: un giudizio non ottenuto resta tale mentre altri casi d'uso sono ancora da giudicare", () =>
  conCinema(async (cartella, verifica) => {
    await verifica.concludiVerifica(cartella, CHANGE, [sbagliato("UC2")], DATA);
    const seconda = testo(await verifica.concludiVerifica(cartella, CHANGE, [sbagliato("UC2")], DATA));
    assert.match(seconda, /## Giudizi non ottenuti\n\n- UC2: giudizio non accettato neppure dopo la nuova richiesta: /);
    assert.match(seconda, /## Ancora da giudicare\n\n- UC1: nessun giudizio ricevuto\.\n- UC3: nessun giudizio ricevuto\./);
    const terza = testo(await verifica.concludiVerifica(cartella, CHANGE, [buono("UC2"), buono("UC1")], DATA));
    assert.match(terza, /- giudizio 1: UC2 ha già il giudizio non ottenuto dopo la nuova richiesta: questo giudizio si ignora/);
    assert.match(terza, /Giudizi accettati: UC1\./);
    await nienteRegistrato(cartella);
    assert.equal((await verifica.concludiVerifica(cartella, CHANGE, [buono("UC3")], DATA)).stato, "registrata");
    const [registrata] = await leggiVerifiche(cartella);
    assert.deepEqual(registrata?.esiti.map((e) => [e.id, e.esito]), [["UC1", "coperto"], ["UC2", "non giudicato"], ["UC3", "coperto"]]);
  }));

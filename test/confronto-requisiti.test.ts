import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  calcolaEsiti,
  componiRapporto,
  concludiConfronto,
  leggiPerConfronto,
  preparaConfronto,
  validaGiudizi,
  type LetturaPronta,
} from "../src/confronto.ts";
import { PAROLE_MINIME_CITAZIONE, testoConfrontabile } from "../src/citazioni.ts";
import { ESITI_ELEMENTO } from "../src/esito-caso-d-uso.ts";

// Requisiti del giudizio di rispondenza (RF-52, RF-53, RF-54) e della verifica di un change chiesta (RF-144), sul
// progetto di prova cinema. I giudizi sono costruiti dalle richieste, come li darebbe il modello seguendo la skill.
const CINEMA = path.join(fileURLToPath(new URL("..", import.meta.url)), "esempi", "progetto-cinema");
const CHANGE = "gestione-biglietteria";

async function lettura(): Promise<LetturaPronta> {
  const letta = await leggiPerConfronto(CINEMA, CHANGE);
  assert.equal(letta.stato, "pronta");
  return letta;
}

/** Prime parole di un testo: una citazione testuale che il controllo delle citazioni accetta (docs#215, punto 11). */
const citazioneDa = (testo: string): string => testoConfrontabile(testo).trim().split(" ").slice(0, 6).join(" ");

/** Un passo di ogni caso d'uso del progetto cinema: compare nel testo del caso d'uso che la richiesta manda. */
const PASSO: Record<string, string> = {
  UC1: "Lo Spettatore conferma l'acquisto del biglietto",
  UC2: "L'Utente inserisce indirizzo email e password",
  UC3: "Lo Spettatore inserisce il codice sconto",
};

/** Un giudizio per ogni caso d'uso da giudicare, con ogni elemento collegato; `voce` cambia il singolo elemento. */
function giudizi(
  letta: LetturaPronta,
  voce: (casoDUso: string, elemento: string, i: number) => Record<string, unknown> = () => ({}),
  nonRiportati: (casoDUso: string) => unknown = () => [],
) {
  return letta.richieste
    .filter((r) => r.testo !== undefined)
    .map((r) => ({
      casoDUso: r.casoDUso,
      elementi: r.elementi.map((e, i) => ({
        elemento: e.nome,
        esito: "coerente",
        motivazione: `Motivazione di ${e.nome} per ${r.casoDUso}.`,
        citazioni: [citazioneDa(e.testo)],
        ...voce(r.casoDUso, e.nome, i),
      })),
      nonRiportati: nonRiportati(r.casoDUso),
    }));
}

test("RF-52: un giudizio accettato dà a ogni elemento collegato uno dei quattro esiti, con la motivazione", async () => {
  const letta = await lettura();
  const risposta = giudizi(letta, (_, __, i) => ({ esito: ESITI_ELEMENTO[i % ESITI_ELEMENTO.length] }));
  const accettati = validaGiudizi(letta.richieste, risposta);

  const daGiudicare = letta.richieste.filter((r) => r.testo !== undefined);
  assert.deepEqual(accettati.map((g) => g.casoDUso), daGiudicare.map((r) => r.casoDUso));
  for (const [i, g] of accettati.entries()) {
    assert.deepEqual(g.elementi.map((e) => e.elemento), daGiudicare[i]!.elementi.map((e) => e.nome));
    for (const e of g.elementi) {
      assert.ok((ESITI_ELEMENTO as readonly string[]).includes(e.esito), `${g.casoDUso}, ${e.elemento}: ${e.esito}`);
      assert.match(e.motivazione, /^Motivazione di /);
    }
  }
  // tutti e quattro gli esiti sono stati accettati almeno una volta
  assert.deepEqual(new Set(accettati.flatMap((g) => g.elementi.map((e) => e.esito))), new Set(ESITI_ELEMENTO));
});

test("RF-52: un esito fuori elenco o una motivazione vuota rendono il giudizio non valido", async () => {
  const letta = await lettura();
  const [primo] = letta.richieste;
  assert.ok(primo);
  const elemento = primo.elementi[0]!.nome;

  const fuoriElenco = giudizi(letta, (c, e) => (c === primo.casoDUso && e === elemento ? { esito: "parzialmente coerente" } : {}));
  assert.throws(
    () => validaGiudizi(letta.richieste, fuoriElenco),
    new RegExp(`${primo.casoDUso}, ${elemento}: "parzialmente coerente" non è un esito ammesso`),
  );

  const senzaMotivazione = giudizi(letta, (c, e) => (c === primo.casoDUso && e === elemento ? { motivazione: "   " } : {}));
  assert.throws(() => validaGiudizi(letta.richieste, senzaMotivazione), new RegExp(`${primo.casoDUso}, ${elemento}: manca la motivazione`));
});

test("RF-52: il rapporto riporta esito e motivazione di ogni elemento collegato", async () => {
  const letta = await lettura();
  const { rapporto } = concludiConfronto(letta, giudizi(letta));
  for (const r of letta.richieste.filter((x) => x.testo !== undefined)) {
    for (const e of r.elementi) {
      assert.ok(rapporto.includes(`- ${e.nome}: coerente. Motivazione di ${e.nome} per ${r.casoDUso}.`), `${r.casoDUso}, ${e.nome}`);
    }
  }
});

test("RF-53: la skill chiede i passi e gli scenari non riportati da nessun elemento collegato", async () => {
  const materiale = preparaConfronto(await lettura());
  assert.match(materiale, /In `nonRiportati` elenca i passi dello scenario principale .*, gli scenari alternativi .* e gli scenari di errore/);
  assert.match(materiale, /"nonRiportati":\[\]/);
});

test("RF-53: lo scenario alternativo 2a non riportato resta nel giudizio e nel rapporto", async () => {
  const letta = await lettura();
  const [primo] = letta.richieste;
  assert.ok(primo);
  const risposta = giudizi(letta, undefined, (c) => (c === primo.casoDUso ? [" 2a ", "3"] : []));
  const accettati = validaGiudizi(letta.richieste, risposta);
  assert.deepEqual(accettati.find((g) => g.casoDUso === primo.casoDUso)?.nonRiportati, ["2a", "3"]);

  const esiti = calcolaEsiti(letta.richieste, accettati);
  const esito = esiti.find((e) => e.casoDUso === primo.casoDUso);
  assert.equal(esito?.esito, "parzialmente coperto");
  assert.match(componiRapporto(letta, esiti), /- Passi e scenari non riportati: 2a, 3\./);
});

test("RF-53: «nonRiportati» deve essere un elenco di passi e scenari, anche vuoto", async () => {
  const letta = await lettura();
  const [primo] = letta.richieste;
  assert.ok(primo);
  for (const sbagliato of [undefined, "2a", ["2a", ""], [3]]) {
    const risposta = giudizi(letta, undefined, (c) => (c === primo.casoDUso ? sbagliato : []));
    assert.throws(
      () => validaGiudizi(letta.richieste, risposta),
      new RegExp(`${primo.casoDUso}: «nonRiportati» deve essere un elenco di passi e scenari, anche vuoto`),
      JSON.stringify(sbagliato),
    );
  }
});

test("RF-54: ogni esito accettato ha le sue citazioni e il rapporto le riporta", async () => {
  const letta = await lettura();
  const richiesta = (c: string) => letta.richieste.find((r) => r.casoDUso === c)!;
  const delCaso = (c: string) => PASSO[c]!;
  const dellElemento = (c: string, e: string) => citazioneDa(richiesta(c).elementi.find((x) => x.nome === e)!.testo);
  // una citazione dal testo del caso d'uso e una dall'elemento, con un a capo al posto del primo spazio
  const aCapo = (citazione: string) => citazione.replace(" ", "\n");
  const risposta = giudizi(letta, (c, e) => ({ citazioni: [` ${delCaso(c)} `, aCapo(dellElemento(c, e)), "  "] }));
  const accettati = validaGiudizi(letta.richieste, risposta);
  for (const g of accettati) {
    for (const e of g.elementi) {
      // le citazioni vuote non contano; le altre restano, ripulite agli estremi
      assert.deepEqual(e.citazioni, [delCaso(g.casoDUso), aCapo(dellElemento(g.casoDUso, e.elemento))]);
    }
  }
  const rapporto = componiRapporto(letta, calcolaEsiti(letta.richieste, accettati));
  const [g] = accettati;
  assert.ok(g);
  const citate = `Citazioni: «${delCaso(g.casoDUso)}», «${dellElemento(g.casoDUso, g.elementi[0]!.elemento)}».`;
  assert.ok(rapporto.includes(citate), rapporto);
});

test("RF-55: una citazione assente dai testi della richiesta o più corta di 3 parole rende il giudizio non valido", async () => {
  const letta = await lettura();
  const primo = letta.richieste.find((r) => r.casoDUso === "UC1");
  assert.ok(primo);
  const elemento = primo.elementi[0]!.nome;
  const prova = (citazione: string) =>
    validaGiudizi(letta.richieste, giudizi(letta, (c, e) => (c === primo.casoDUso && e === elemento ? { citazioni: [citazione] } : {})));
  assert.throws(
    () => prova("una frase che nessun testo della richiesta contiene"),
    (errore: Error) =>
      errore.message.includes(`${primo.casoDUso}, ${elemento}: citazione «una frase che nessun testo della richiesta contiene» assente dai testi inviati`),
  );
  const corta = citazioneDa(primo.elementi[0]!.testo).split(" ").slice(0, PAROLE_MINIME_CITAZIONE - 1).join(" ");
  assert.throws(() => prova(corta), (errore: Error) => errore.message.includes(`citazione «${corta}» con meno di ${PAROLE_MINIME_CITAZIONE} parole`));
  // un passo di UC3 non vale per UC1: si cerca solo nei testi della richiesta di quel caso d'uso
  assert.throws(() => prova(PASSO.UC3!), /assente dai testi inviati/);
  assert.doesNotThrow(() => prova(PASSO.UC1!));
});

test("RF-54: un esito senza citazioni rende il giudizio non valido", async () => {
  const letta = await lettura();
  const [primo] = letta.richieste;
  assert.ok(primo);
  const elemento = primo.elementi[0]!.nome;
  for (const citazioni of [[], ["", "   "], "una frase", undefined]) {
    const risposta = giudizi(letta, (c, e) => (c === primo.casoDUso && e === elemento ? { citazioni } : {}));
    assert.throws(
      () => validaGiudizi(letta.richieste, risposta),
      new RegExp(`${primo.casoDUso}, ${elemento}: serve almeno una citazione`),
      JSON.stringify(citazioni),
    );
  }
});

test("RF-144: la verifica chiesta per un change prepara le richieste e il rapporto di quel change", async () => {
  const letta = await lettura();
  assert.equal(letta.change, CHANGE);
  assert.ok(letta.richieste.length > 0);
  assert.match(preparaConfronto(letta), new RegExp(`^# Confronto di SpecCheck: change ${CHANGE}\\n`));
  const { rapporto } = concludiConfronto(letta, giudizi(letta));
  assert.match(rapporto, new RegExp(`^# Rapporto di SpecCheck: change ${CHANGE}\\n`));

  const altro = await leggiPerConfronto(CINEMA, "change-che-non-esiste");
  assert.equal(altro.stato, "ferma");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leggiDiagramma, type DiagrammiLetti } from "../src/diagrammi-casi-d-uso.ts";

// Le prove con l'agente di RV-29 e RV-30 (decisione 04: senza componenti propri) stanno solo nel README: questi test
// controllano che i loro numeri e i loro requisiti tornino con il progetto di prova e con il lettore dei diagrammi.
const radice = new URL("../", import.meta.url);
const leggi = (percorso: string) => readFileSync(new URL(percorso, radice), "utf8").replaceAll("\r\n", "\n");
const readme = leggi("README.md");

const DIAGRAMMA = "esempi/progetto-cinema/casi-d-uso/UC1-acquistare-un-biglietto.md";
const SPEC = "esempi/progetto-cinema/openspec/changes/gestione-biglietteria/specs/biglietteria/spec.md";
// I cinque esiti di un giudizio di implementazione (RF-72).
const ESITI_RF72 = ["implementato", "parzialmente implementato", "non conforme", "non implementato", "non determinabile"];

/** Testo della sezione «## <titolo>» del README, fino alla sezione successiva. */
function sezione(testo: string, titolo: string): string {
  const inizio = testo.indexOf(`\n## ${titolo}\n`);
  assert.notEqual(inizio, -1, `il README non ha la sezione «${titolo}»`);
  const fine = testo.indexOf("\n## ", inizio + 1);
  return testo.slice(inizio, fine === -1 ? undefined : fine);
}

/** Righe di tabella della sezione, senza intestazione e separatore, come celle. */
function righe(testo: string): string[][] {
  return testo
    .split("\n")
    .filter((riga) => riga.startsWith("| ") && !/^\|[\s|:-]+\|$/.test(riga))
    .slice(1)
    .map((riga) => riga.slice(1, -1).split("|").map((cella) => cella.trim()));
}

/** Problemi della prova di RV-30: totali del disegno diversi dalla lettura del sorgente, punteggi fuori dai totali. */
function problemiProvaImmagini(testo: string, letto: DiagrammiLetti): string[] {
  const problemi: string[] = [];
  const conta = (tipo: string) => letto.relazioni.filter((r) => r.tipo === tipo).length;
  const totali = /Contiene (\d+) attori, (\d+) casi d'uso, (\d+) relazioni \((\d+) associazioni, un'inclusione, un'estensione, una generalizzazione tra attori\)/.exec(testo);
  if (totali === null) return ["la prova non dice quanti elementi contiene il diagramma"];
  const attesi = [letto.attori.length, letto.casiDUso.length, letto.relazioni.length, conta("associazione")];
  const nomi = ["attori", "casi d'uso", "relazioni", "associazioni"];
  attesi.forEach((atteso, i) => {
    if (Number(totali[i + 1]) !== atteso) problemi.push(`${nomi[i]}: il README scrive ${totali[i + 1]}, il sorgente ne ha ${atteso}`);
  });
  for (const tipo of ["inclusione", "estensione", "generalizzazione"]) {
    if (conta(tipo) !== 1) problemi.push(`${tipo}: il README ne scrive una, il sorgente ne ha ${conta(tipo)}`);
  }
  for (const [modello = "", , ...punteggi] of righe(testo)) {
    punteggi.forEach((cella, i) => {
      for (const [, letti, totale] of cella.matchAll(/(\d+)\/(\d+)/g)) {
        if (Number(totale) !== attesi[i]) problemi.push(`${modello}: ${letti}/${totale} non è su ${attesi[i]} ${nomi[i]}`);
        if (Number(letti) > Number(totale)) problemi.push(`${modello}: ${letti}/${totale} supera il totale`);
      }
    });
  }
  return problemi;
}

/** Problemi della prova di RV-29: meno di tre requisiti, requisiti non della spec, esiti fuori da RF-72. */
function problemiProvaGiudizio(testo: string, spec: string): string[] {
  const requisiti = new Set([...spec.matchAll(/^### Requirement: (.+)$/gm)].map((m) => m[1]));
  const tabella = righe(testo);
  const problemi = tabella.length < 3 ? [`la prova giudica ${tabella.length} requisiti, RV-29 ne chiede almeno tre`] : [];
  for (const [requisito = "", ...celle] of tabella) {
    if (!requisiti.has(requisito)) problemi.push(`${requisito}: non è un requisito della spec del progetto di prova`);
    for (const esito of celle.slice(0, -1)) {
      if (!ESITI_RF72.includes(esito)) problemi.push(`${requisito}: «${esito}» non è un esito di RF-72`);
    }
  }
  return problemi;
}

test("RV-30: la prova da immagini conta attori, casi d'uso e relazioni come la lettura del sorgente Mermaid", async () => {
  const testo = sezione(readme, "Prova di lettura dei diagrammi da immagini");
  assert.ok(testo.includes(DIAGRAMMA), "la prova non cita il diagramma usato");
  const letto = await leggiDiagramma({ file: DIAGRAMMA, testo: leggi(DIAGRAMMA) });
  assert.deepEqual(letto.errori, []);
  assert.ok(righe(testo).length > 0, "la prova non ha la tabella dei risultati");
  assert.deepEqual(problemiProvaImmagini(testo, letto), []);
});

test("RV-29: la prova del giudizio di implementazione giudica almeno tre requisiti della spec con gli esiti di RF-72", () => {
  const testo = sezione(readme, "Prova del giudizio di implementazione");
  assert.ok(testo.includes(SPEC), "la prova non cita la spec del progetto di prova");
  assert.deepEqual(problemiProvaGiudizio(testo, leggi(SPEC)), []);
});

test("RV-29 RV-30: totali sbagliati, punteggi fuori scala, requisiti estranei ed esiti non ammessi sono problemi", async () => {
  const letto = await leggiDiagramma({ file: DIAGRAMMA, testo: leggi(DIAGRAMMA) });
  const immagini = [
    "Contiene 5 attori, 3 casi d'uso, 7 relazioni (4 associazioni, un'inclusione, un'estensione, una generalizzazione tra attori).",
    "| Modello | Sessioni | Attori | Casi d'uso | Relazioni |",
    "|---|---|---|---|---|",
    "| `m` | 1 su 1 | 4/4 | 4/3 | 6/8 |",
  ].join("\n");
  assert.deepEqual(problemiProvaImmagini(immagini, letto), [
    "attori: il README scrive 5, il sorgente ne ha 4",
    "`m`: 4/3 supera il totale",
    "`m`: 6/8 non è su 7 relazioni",
  ]);
  assert.deepEqual(problemiProvaImmagini("Nessun numero.", letto), ["la prova non dice quanti elementi contiene il diagramma"]);
  const giudizio = [
    "| Requisito | Sessione 4 | Evidenze |",
    "|---|---|---|",
    "| RF-1 Autenticazione utente | implementato | 4 |",
    "| RF-9 Inventato | giusto | 4 |",
  ].join("\n");
  assert.deepEqual(problemiProvaGiudizio(giudizio, "### Requirement: RF-1 Autenticazione utente\n"), [
    "la prova giudica 2 requisiti, RV-29 ne chiede almeno tre",
    "RF-9 Inventato: non è un requisito della spec del progetto di prova",
    "RF-9 Inventato: «giusto» non è un esito di RF-72",
  ]);
});

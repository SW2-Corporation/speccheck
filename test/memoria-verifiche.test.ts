import { test } from "node:test";
import assert from "node:assert/strict";
import type { LetturaPronta } from "../src/confronto.ts";
import { MemoriaVerifiche } from "../src/memoria-verifiche.ts";

/** Preparazione del change con una richiesta per caso d'uso: la memoria usa solo il change e i casi d'uso. */
const preparazione = (change: string, ...casi: string[]): LetturaPronta => ({
  stato: "pronta",
  change,
  richieste: casi.map((casoDUso) => ({ casoDUso, elementi: [] })),
  segnalazioni: { discrepanze: [], avvisi: ["avviso della lettura"] },
});

test("decisione 04: ricorda la preparazione del change, con richieste e segnalazioni della lettura, per progetto e change", () => {
  const memoria = new MemoriaVerifiche();
  const lettura = preparazione("aggiungi-prodotto", "UC1", "UC2");
  memoria.ricorda("/progetto", lettura);
  const verifica = memoria.verifica("/progetto", "aggiungi-prodotto");
  assert.equal(verifica?.lettura, lettura);
  assert.equal(verifica?.accettati.size, 0);
  assert.equal(verifica?.nonOttenuti.size, 0);
  assert.equal(memoria.verifica("/altro-progetto", "aggiungi-prodotto"), undefined);
  assert.equal(memoria.verifica("/progetto", "altro-change"), undefined);
});

test("RF-56: conta le risposte di ogni caso d'uso, separate per caso d'uso, change e progetto", () => {
  const memoria = new MemoriaVerifiche();
  memoria.ricorda("/p", preparazione("a", "UC1", "UC2"));
  memoria.ricorda("/p", preparazione("b", "UC1"));
  memoria.ricorda("/q", preparazione("a", "UC1"));
  assert.equal(memoria.nuovoTentativo("/p", "a", "UC1"), 1);
  assert.equal(memoria.nuovoTentativo("/p", "a", "UC1"), 2);
  assert.equal(memoria.nuovoTentativo("/p", "a", "UC2"), 1);
  assert.equal(memoria.nuovoTentativo("/p", "b", "UC1"), 1);
  assert.equal(memoria.nuovoTentativo("/q", "a", "UC1"), 1);
});

test("RF-56, decisione 04: una nuova preparazione dello stesso change sostituisce quella in corso e riparte da zero", () => {
  const memoria = new MemoriaVerifiche();
  memoria.ricorda("/p", preparazione("c", "UC1", "UC2"));
  memoria.nuovoTentativo("/p", "c", "UC1");
  memoria.verifica("/p", "c")?.nonOttenuti.set("UC2", "motivo");
  memoria.ricorda("/p", preparazione("c", "UC1"));
  assert.equal(memoria.nuovoTentativo("/p", "c", "UC2"), undefined);
  assert.equal(memoria.nuovoTentativo("/p", "c", "UC1"), 1);
  assert.equal(memoria.verifica("/p", "c")?.nonOttenuti.size, 0);
});

test("decisione 04: senza preparazione, o dopo averlo dimenticato, il change non ha verifica né tentativi", () => {
  const memoria = new MemoriaVerifiche();
  assert.equal(memoria.nuovoTentativo("/p", "c", "UC1"), undefined);
  memoria.ricorda("/p", preparazione("c", "UC1"));
  assert.equal(memoria.nuovoTentativo("/p", "c", "UC9"), undefined);
  memoria.dimentica("/p", "c");
  assert.equal(memoria.verifica("/p", "c"), undefined);
  assert.equal(memoria.nuovoTentativo("/p", "c", "UC1"), undefined);
});

test("decisione 04: dimenticare un change, anche mai preparato, lascia invariati gli altri change in corso", () => {
  const memoria = new MemoriaVerifiche();
  memoria.ricorda("/p", preparazione("a", "UC1"));
  memoria.ricorda("/p", preparazione("b", "UC1"));
  memoria.nuovoTentativo("/p", "a", "UC1");
  memoria.dimentica("/p", "mai-preparato");
  memoria.dimentica("/p", "b");
  assert.equal(memoria.nuovoTentativo("/p", "a", "UC1"), 2);
  assert.equal(memoria.verifica("/p", "b"), undefined);
});

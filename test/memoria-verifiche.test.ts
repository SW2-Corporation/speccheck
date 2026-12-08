import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoriaVerifiche } from "../src/memoria-verifiche.ts";

const richieste = (...casi: string[]) => new Map(casi.map((uc) => [uc, `testi di ${uc}`]));

test("RQ-14: ricorda una richiesta per caso d'uso del change preparato", () => {
  const memoria = new MemoriaVerifiche<string>();
  memoria.ricorda("aggiungi-prodotto", richieste("UC1", "UC2"));
  assert.equal(memoria.richiesta("aggiungi-prodotto", "UC1"), "testi di UC1");
  assert.equal(memoria.richiesta("aggiungi-prodotto", "UC2"), "testi di UC2");
  assert.equal(memoria.richiesta("aggiungi-prodotto", "UC3"), undefined);
});

test("RQ-14: la memoria non cambia se cambia la mappa passata alla preparazione", () => {
  const memoria = new MemoriaVerifiche<string>();
  const mandate = richieste("UC1");
  memoria.ricorda("c", mandate);
  mandate.set("UC1", "altro");
  assert.equal(memoria.richiesta("c", "UC1"), "testi di UC1");
});

test("RF-56: conta le risposte di ogni caso d'uso, separate per caso d'uso e per change", () => {
  const memoria = new MemoriaVerifiche<string>();
  memoria.ricorda("a", richieste("UC1", "UC2"));
  memoria.ricorda("b", richieste("UC1"));
  assert.equal(memoria.nuovoTentativo("a", "UC1"), 1);
  assert.equal(memoria.nuovoTentativo("a", "UC1"), 2);
  assert.equal(memoria.nuovoTentativo("a", "UC2"), 1);
  assert.equal(memoria.nuovoTentativo("b", "UC1"), 1);
});

test("RF-56: una nuova preparazione dello stesso change sostituisce richieste e tentativi", () => {
  const memoria = new MemoriaVerifiche<string>();
  memoria.ricorda("c", richieste("UC1", "UC2"));
  memoria.nuovoTentativo("c", "UC1");
  memoria.nuovoTentativo("c", "UC1");
  memoria.ricorda("c", richieste("UC1"));
  assert.equal(memoria.richiesta("c", "UC2"), undefined);
  assert.equal(memoria.nuovoTentativo("c", "UC1"), 1);
});

test("decisione 04: senza preparazione, o dopo averlo dimenticato, il change non ha richieste né tentativi", () => {
  const memoria = new MemoriaVerifiche<string>();
  assert.equal(memoria.richiesta("c", "UC1"), undefined);
  assert.equal(memoria.nuovoTentativo("c", "UC1"), undefined);
  memoria.ricorda("c", richieste("UC1"));
  assert.equal(memoria.nuovoTentativo("c", "UC9"), undefined);
  memoria.dimentica("c");
  assert.equal(memoria.richiesta("c", "UC1"), undefined);
  assert.equal(memoria.nuovoTentativo("c", "UC1"), undefined);
});

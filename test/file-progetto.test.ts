import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiProgetto, risolviCartellaProgetto } from "../src/file-progetto.ts";

const RADICE = fileURLToPath(new URL("..", import.meta.url));
const CINEMA = path.join(RADICE, "esempi", "progetto-cinema");

test("leggiProgetto legge i casi d'uso in ordine e il change del progetto cinema", async () => {
  const { casi, change } = await leggiProgetto(CINEMA, "gestione-biglietteria");
  assert.deepEqual(casi.map((caso) => caso.id), ["UC1", "UC2", "UC3"]);
  assert.equal(change.nome, "gestione-biglietteria");
  assert.match(change.proposal, /^# Proposal: sistema di biglietteria online del cinema/);
  assert.match(change.design, /^# Design: architettura del modulo biglietteria/);
});

test("leggiProgetto segnala un change o una cartella dei casi d'uso inesistenti", async () => {
  await assert.rejects(leggiProgetto(CINEMA, "inesistente"), /Il change inesistente non ha proposal\.md e design\.md/);
  await assert.rejects(leggiProgetto(RADICE, "gestione-biglietteria"), /Manca la cartella dei casi d'uso/);
});

test("risolviCartellaProgetto resta dentro la cartella aperta in OpenCode", () => {
  assert.equal(risolviCartellaProgetto(RADICE, "esempi/progetto-cinema"), CINEMA);
  assert.equal(risolviCartellaProgetto(RADICE, "."), path.resolve(RADICE));
  assert.throws(() => risolviCartellaProgetto(RADICE, ".."), /fuori da/);
  assert.throws(() => risolviCartellaProgetto(CINEMA, "../../src"), /fuori da/);
});

test("risolviCartellaProgetto accetta una cartella il cui nome comincia con due punti", () => {
  assert.equal(risolviCartellaProgetto(RADICE, "..bozze"), path.join(path.resolve(RADICE), "..bozze"));
  assert.equal(risolviCartellaProgetto(RADICE, "esempi/..cinema"), path.join(path.resolve(RADICE), "esempi", "..cinema"));
});

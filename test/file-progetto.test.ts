import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiProgetto, risolviCartellaProgetto, scriviRapporto } from "../src/file-progetto.ts";

const RADICE = fileURLToPath(new URL("..", import.meta.url));
const CINEMA = path.join(RADICE, "esempi", "progetto-cinema");

test("leggiProgetto legge i casi d'uso in ordine e il change del progetto cinema", async () => {
  const { casi, change } = await leggiProgetto(CINEMA, "gestione-biglietteria");
  assert.deepEqual(casi.map((caso) => caso.id), ["UC1", "UC2", "UC3"]);
  assert.equal(change.nome, "gestione-biglietteria");
  assert.match(change.proposal, /^# Proposal: Sistema di Biglietteria Online Cinema/);
  assert.match(change.design, /^# Design: Architettura Modulo Biglietteria/);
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

test("scriviRapporto scrive speccheck.md nella cartella del change", async () => {
  const copia = await mkdtemp(path.join(tmpdir(), "speccheck-"));
  try {
    await cp(CINEMA, copia, { recursive: true });
    const file = await scriviRapporto(copia, "gestione-biglietteria", "# Rapporto\n");
    assert.equal(file, path.join(copia, "openspec", "changes", "gestione-biglietteria", "speccheck.md"));
    assert.equal(await readFile(file, "utf8"), "# Rapporto\n");
  } finally {
    await rm(copia, { recursive: true, force: true });
  }
});

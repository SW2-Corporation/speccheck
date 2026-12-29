import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { leggiDiagramma } from "../src/diagrammi-casi-d-uso.ts";
import { leggiTesto } from "../src/testo-casi-d-uso.ts";

// RV-10, RV-11: lo scheletro del modello dei casi d'uso (modello-casi-d-uso/scheletro.md, speccheck#1) è il file da
// copiare per un caso d'uso nuovo. Compilato, si legge senza errori; copiato senza compilarlo, i lettori lo segnalano.
const FILE = "casi-d-uso/UC1-titolo.md";
const scheletro = readFileSync(join(import.meta.dirname, "..", "modello-casi-d-uso", "scheletro.md"), "utf8");

/** Lo scheletro con identificativi veri al posto dei segnaposto: UCn il caso d'uso, UCm e UCk quelli citati. */
const compilato = scheletro
  .replaceAll("UCn", "UC1")
  .replaceAll("UCm", "UC2")
  .replaceAll("UCk", "UC3")
  .replaceAll("**na.**", "**2b.**")
  .replaceAll("**nb.**", "**2c.**")
  .replaceAll("dal passo n.", "dal passo 2.")
  .replaceAll("(passo na)", "(passo 2b)");

test("RV-10 RF-19 lo scheletro compilato dà il caso d'uso e l'attore principale senza errori di lettura", async () => {
  const letti = await leggiDiagramma({ file: FILE, testo: compilato });
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(
    letti.casiDUso.map(({ id, nome }) => [id, nome]),
    [["UC1", "Titolo del caso d'uso"]],
  );
  assert.deepEqual(
    letti.attori.map(({ id }) => id),
    ["AttorePrincipale"],
  );
  assert.deepEqual(
    letti.relazioni.map(({ tipo, da, a }) => [tipo, da, a]),
    [["associazione", "AttorePrincipale", "UC1"]],
  );
});

test("RV-11 RF-24 RF-25 lo scheletro compilato dà voci, passi, scenari alternativi e di errore senza errori di lettura", () => {
  const letti = leggiTesto({ file: FILE, testo: compilato });
  assert.deepEqual(letti.errori, []);
  assert.equal(letti.testi.length, 1);
  const [testo] = letti.testi;
  assert.equal(testo?.id, "UC1");
  assert.equal(testo?.nome, "Titolo del caso d'uso");
  assert.deepEqual(
    testo?.voci.map(({ nome }) => nome),
    ["Attore principale", "Attori secondari", "Precondizioni", "Postcondizioni"],
  );
  assert.deepEqual(
    testo?.passi.map(({ numero }) => numero),
    [1, 2],
  );
  assert.deepEqual(
    testo?.scenariAlternativi.map(({ id }) => id),
    ["2a", "2b"],
  );
  assert.deepEqual(
    testo?.scenariDiErrore.map(({ id }) => id),
    ["2c"],
  );
});

test("RV-10 RV-11 RF-30 lo scheletro copiato senza compilarlo non passa in silenzio: il segnaposto UCn è un errore", async () => {
  const diagramma = await leggiDiagramma({ file: FILE, testo: scheletro });
  assert.deepEqual(diagramma.casiDUso, []);
  assert.equal(diagramma.errori.length, 1);
  assert.match(diagramma.errori[0]?.motivo ?? "", /«UCn Titolo del caso d'uso» non è nella forma «UCn Titolo»/);

  const testo = leggiTesto({ file: FILE, testo: scheletro });
  assert.deepEqual(testo.testi, []);
  assert.deepEqual(
    testo.errori.map(({ riga, motivo }) => [riga, motivo]),
    [[1, "manca il titolo «# UCn Titolo» del modello dei casi d'uso"]],
  );
});

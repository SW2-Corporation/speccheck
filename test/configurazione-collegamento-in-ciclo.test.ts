import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { FILE_CONFIGURAZIONE } from "../src/configurazione.ts";
import { leggiConfigurazione } from "../src/ingressi.ts";

// Un speccheck.json che è un collegamento simbolico a sé stesso, o a un collegamento che torna indietro, non si apre:
// Node.js dà ELOOP. Il motivo lo dice in italiano, come gli altri errori del disco, e non lo scambia per un file mancante.

test("RF-17 speccheck.json collegato a sé stesso: collegamenti simbolici in ciclo, non configurazione mancante", async (t) => {
  const radice = await mkdtemp(path.join(tmpdir(), "speccheck-ciclo-"));
  try {
    try {
      await symlink(FILE_CONFIGURAZIONE, path.join(radice, FILE_CONFIGURAZIONE), "file");
    } catch (errore) {
      if ((errore as NodeJS.ErrnoException).code !== "EPERM") throw errore;
      t.skip("il sistema non permette di creare collegamenti simbolici");
      return;
    }
    assert.deepEqual(await leggiConfigurazione(radice), {
      stato: "non valida",
      errori: [`${FILE_CONFIGURAZIONE} non si legge: collegamenti simbolici in ciclo (ELOOP)`],
    });
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
});

test("RF-17 due collegamenti che rimandano l'uno all'altro danno lo stesso motivo", async () => {
  const esito = await leggiConfigurazione("/progetto", async () => {
    throw Object.assign(new Error("ELOOP: too many symbolic links encountered, open '/progetto/speccheck.json'"), {
      code: "ELOOP",
    });
  });
  assert.deepEqual(esito, {
    stato: "non valida",
    errori: [`${FILE_CONFIGURAZIONE} non si legge: collegamenti simbolici in ciclo (ELOOP)`],
  });
});

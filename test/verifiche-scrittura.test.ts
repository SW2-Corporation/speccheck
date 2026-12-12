// Registro delle verifiche (RF-76): un file che non si può scrivere per un motivo diverso da un nome già usato.

import { test } from "node:test";
import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARTELLA_VERIFICHE, registraVerifica, type Verifica } from "../src/verifiche.ts";

const VERIFICA: Verifica = {
  data: "2026-12-01T10:00:00.000Z",
  tipo: "change",
  ambito: "gestione-lista",
  esiti: [{ id: "UC1", esito: "coperto", motivazione: "«Il sistema aggiunge il prodotto» in proposal.md" }],
  discrepanze: [],
  avvisi: [],
};

test(
  "RF-76: se il file della verifica non si può scrivere, la registrazione fallisce subito con l'errore del disco",
  {
    skip: process.platform === "win32" || process.getuid?.() === 0 ? "i permessi delle cartelle non bloccano la scrittura" : false,
    // senza il rilancio dell'errore la ricerca di un nome libero non finirebbe mai
    timeout: 10_000,
  },
  async () => {
    const progetto = await mkdtemp(join(tmpdir(), "speccheck-scrittura-"));
    const cartella = join(progetto, CARTELLA_VERIFICHE);
    try {
      await mkdir(cartella, { recursive: true });
      await chmod(cartella, 0o500);
      await assert.rejects(registraVerifica(progetto, VERIFICA), (errore: NodeJS.ErrnoException) => {
        assert.equal(errore.code, "EACCES", "l'errore del disco arriva a chi registra");
        assert.doesNotMatch(errore.message, /verifica non valida/);
        return true;
      });
      assert.deepEqual(await readdir(cartella), [], "nessun file scritto con un altro nome");
    } finally {
      await chmod(cartella, 0o700).catch(() => {});
      await rm(progetto, { recursive: true, force: true });
    }
  },
);

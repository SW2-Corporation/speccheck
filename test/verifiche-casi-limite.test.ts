// Casi limite del Registro delle verifiche (RF-76): voci non valide e cartelle che non si possono usare.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARTELLA_VERIFICHE, FORMATO, leggiVerifiche, registraVerifica, type Verifica } from "../src/verifiche.ts";

const VERIFICA: Verifica = {
  data: "2026-12-01T10:00:00.000Z",
  tipo: "change",
  ambito: "gestione-lista",
  esiti: [{ id: "UC1", esito: "coperto", motivazione: "«Il sistema aggiunge il prodotto» in proposal.md" }],
  discrepanze: [{ tipo: "comportamento diverso", gravita: "media", descrizione: "UC2" }],
  avvisi: [],
};

/** Verifiche che il registro deve rifiutare: elementi nulli, campi non testuali, data impossibile. */
const NON_VALIDE: Record<string, Verifica> = {
  "esito nullo": { ...VERIFICA, esiti: [null as never] },
  "discrepanza nulla": { ...VERIFICA, discrepanze: [null as never] },
  "tipo della discrepanza non testuale": { ...VERIFICA, discrepanze: [{ ...VERIFICA.discrepanze[0]!, tipo: 4 as never }] },
  "avviso non testuale": { ...VERIFICA, avvisi: [1 as never] },
  "ambito non testuale": { ...VERIFICA, ambito: 3 as never },
  "data non testuale": { ...VERIFICA, data: 20261201 as never },
  "data impossibile": { ...VERIFICA, data: "2026-13-45T10:00:00Z" },
  "esiti non in un elenco": { ...VERIFICA, esiti: "coperto" as never },
};

async function conProgetto(prova: (progetto: string) => Promise<void>): Promise<void> {
  const progetto = await mkdtemp(join(tmpdir(), "speccheck-verifiche-limite-"));
  try {
    await prova(progetto);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
}

test("RF-76: una verifica con elementi nulli, campi non testuali o una data impossibile non si registra", () =>
  conProgetto(async (progetto) => {
    for (const [caso, verifica] of Object.entries(NON_VALIDE)) {
      await assert.rejects(registraVerifica(progetto, verifica), /Verifica non valida/, caso);
    }
    await assert.rejects(readdir(join(progetto, CARTELLA_VERIFICHE)), { code: "ENOENT" });
  }));

test("RF-76: le stesse voci scritte nel registro da fuori si saltano in lettura", () =>
  conProgetto(async (progetto) => {
    await registraVerifica(progetto, { ...VERIFICA, ambito: "valida" });
    const cartella = join(progetto, CARTELLA_VERIFICHE);
    for (const [caso, verifica] of Object.entries(NON_VALIDE)) {
      await writeFile(join(cartella, `${caso}.json`), JSON.stringify({ formato: FORMATO, ...verifica }));
    }
    await writeFile(join(cartella, "elenco.json"), JSON.stringify([{ formato: FORMATO, ...VERIFICA }]));
    assert.deepEqual((await leggiVerifiche(progetto)).map((v) => v.ambito), ["valida"]);
  }));

test("RF-76: se al posto della cartella delle verifiche c'è un file, la lettura non trova verifiche", () =>
  conProgetto(async (progetto) => {
    await mkdir(join(progetto, ".speccheck"));
    await writeFile(join(progetto, CARTELLA_VERIFICHE), "non è una cartella");
    assert.deepEqual(await leggiVerifiche(progetto), []);
  }));

test("RF-76: se la cartella dei risultati non si può creare, la registrazione fallisce con l'errore del disco", () =>
  conProgetto(async (progetto) => {
    await writeFile(join(progetto, ".speccheck"), "non è una cartella");
    await assert.rejects(registraVerifica(progetto, VERIFICA), (errore: NodeJS.ErrnoException) => {
      assert.ok(errore.code, "errore del disco con il suo codice");
      assert.doesNotMatch(errore.message, /Verifica non valida/);
      return true;
    });
  }));

// Registro delle verifiche (RF-76): discrepanza con tipo non testuale, ordine dei file con date diverse e ripetute.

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

async function conProgetto(prova: (progetto: string) => Promise<void>): Promise<void> {
  const progetto = await mkdtemp(join(tmpdir(), "speccheck-verifiche-rami-"));
  try {
    await prova(progetto);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
}

test("RF-76: una discrepanza con il tipo non testuale non si registra e l'errore lo dice", () =>
  conProgetto(async (progetto) => {
    const verifica = { ...VERIFICA, discrepanze: [{ ...VERIFICA.discrepanze[0]!, tipo: 4 as never }] };
    await assert.rejects(registraVerifica(progetto, verifica), /discrepanze, voce 1: tipo non testuale/);
    await assert.rejects(readdir(join(progetto, CARTELLA_VERIFICHE)), { code: "ENOENT" });
  }));

test("RF-76: una discrepanza con il tipo non testuale scritta nel registro da fuori si salta in lettura", () =>
  conProgetto(async (progetto) => {
    const cartella = join(progetto, CARTELLA_VERIFICHE);
    await mkdir(cartella, { recursive: true });
    const scritta = { formato: FORMATO, ...VERIFICA, discrepanze: [{ ...VERIFICA.discrepanze[0]!, tipo: null }] };
    await writeFile(join(cartella, "2026-12-01T10-00-00.000Z.json"), JSON.stringify(scritta));
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-02T10:00:00.000Z" });
    const lette = await leggiVerifiche(progetto);
    assert.deepEqual(lette.map((v) => v.data), ["2026-12-02T10:00:00.000Z"]);
  }));

test("RF-76: verifiche di date diverse registrate alternate si rileggono per data e, a parità di data, per registrazione", () =>
  conProgetto(async (progetto) => {
    const PRIMA = "2026-12-01T10:00:00.000Z";
    const DOPO = "2026-12-02T10:00:00.000Z";
    const ULTIMA = "2026-12-03T10:00:00.000Z";
    const registrazioni: [string, string][] = [
      [DOPO, "dopo 1"], [PRIMA, "prima 1"], [DOPO, "dopo 2"], [PRIMA, "prima 2"], [ULTIMA, "ultima"], [PRIMA, "prima 3"],
    ];
    for (const [data, nome] of registrazioni) await registraVerifica(progetto, { ...VERIFICA, data, avvisi: [nome] });
    const lette = await leggiVerifiche(progetto);
    assert.deepEqual(lette.map((v) => v.avvisi[0]), ["prima 1", "prima 2", "prima 3", "dopo 1", "dopo 2", "ultima"]);
  }));

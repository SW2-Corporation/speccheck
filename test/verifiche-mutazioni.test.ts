// Casi del Registro delle verifiche (RF-76) e del riepilogo (RF-78) che i test non coprivano: data con più di tre
// decimali e verifica tra casi d'uso e requisiti, che usa gli esiti dei casi d'uso (RF-42) come la verifica di un change.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CARTELLA_VERIFICHE,
  FORMATO,
  leggiVerifiche,
  registraVerifica,
  riepilogoVerifica,
  type Verifica,
} from "../src/verifiche.ts";

const TRA_CASI_E_REQUISITI: Verifica = {
  data: "2026-12-10T09:00:00.123Z",
  tipo: "casi d'uso e requisiti",
  ambito: "progetto",
  esiti: [
    { id: "UC2", esito: "incoerente", motivazione: "«Il prodotto resta barrato» contro «il prodotto si toglie»" },
    { id: "UC1", esito: "parzialmente coperto", motivazione: "«Il nome è vuoto» senza requisito" },
  ],
  discrepanze: [],
  avvisi: [],
};

async function conProgetto(prova: (progetto: string) => Promise<void>): Promise<void> {
  const progetto = await mkdtemp(join(tmpdir(), "speccheck-verifiche-mutazioni-"));
  try {
    await prova(progetto);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
}

test("RF-76: la data ha al più tre decimali dei secondi, anche se Date.parse ne accetterebbe di più", () =>
  conProgetto(async (progetto) => {
    await assert.rejects(
      registraVerifica(progetto, { ...TRA_CASI_E_REQUISITI, data: "2026-12-10T09:00:00.1234Z" }),
      /data «2026-12-10T09:00:00\.1234Z» non in formato ISO 8601 UTC/,
    );
    await registraVerifica(progetto, TRA_CASI_E_REQUISITI);
    const cartella = join(progetto, CARTELLA_VERIFICHE);
    await writeFile(
      join(cartella, "quattro-decimali.json"),
      JSON.stringify({ formato: FORMATO, ...TRA_CASI_E_REQUISITI, data: "2026-12-10T08:00:00.1234Z", ambito: "scritta da fuori" }),
    );
    assert.deepEqual((await leggiVerifiche(progetto)).map((v) => v.ambito), ["progetto"]);
  }));

test("RF-42, RF-76: la verifica tra casi d'uso e requisiti ammette gli esiti dei casi d'uso, non quelli dei requisiti", () =>
  conProgetto(async (progetto) => {
    await registraVerifica(progetto, TRA_CASI_E_REQUISITI);
    await assert.rejects(
      registraVerifica(progetto, {
        ...TRA_CASI_E_REQUISITI,
        esiti: [{ id: "UC1", esito: "implementato", motivazione: "«Il sistema aggiunge»" }],
      }),
      /esiti, voce 1: esito «implementato» non ammesso/,
    );
    assert.deepEqual(
      (await leggiVerifiche(progetto)).map((v) => v.esiti.map((e) => e.esito)),
      [["incoerente", "parzialmente coperto"]],
    );
  }));

test("RF-78: il riepilogo della verifica tra casi d'uso e requisiti conta i casi d'uso nell'ordine dei loro esiti", () => {
  assert.equal(
    riepilogoVerifica(TRA_CASI_E_REQUISITI),
    [
      "Verifica tra casi d'uso e requisiti: progetto (2026-12-10T09:00:00.123Z)",
      "Casi d'uso per esito: parzialmente coperto 1, incoerente 1",
      "Discrepanze per gravità: alta 0, media 0",
      "Avvisi: 0",
    ].join("\n"),
  );
});

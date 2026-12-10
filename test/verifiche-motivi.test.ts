// Registro delle verifiche (RF-76): l'errore di una verifica non valida dice perché non si registra.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { CARTELLA_VERIFICHE, registraVerifica, type Verifica } from "../src/verifiche.ts";

const VERIFICA: Verifica = {
  data: "2026-12-01T10:00:00.000Z",
  tipo: "change",
  ambito: "gestione-biglietteria",
  esiti: [{ id: "UC1", esito: "coperto", motivazione: "«Il sistema emette il biglietto» in proposal.md" }],
  discrepanze: [{ tipo: "comportamento diverso", gravita: "media", descrizione: "UC3" }],
  avvisi: ["UC2 senza testo"],
};

async function conProgetto(prova: (progetto: string) => Promise<void>): Promise<void> {
  const progetto = await mkdtemp(join(tmpdir(), "speccheck-verifiche-motivi-"));
  try {
    await prova(progetto);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
}

/** Messaggio dell'errore di registrazione della verifica. */
async function messaggio(progetto: string, verifica: Verifica): Promise<string> {
  try {
    await registraVerifica(progetto, verifica);
  } catch (errore) {
    return (errore as Error).message;
  }
  throw new Error("la verifica si è registrata");
}

test("RF-76: l'errore di una verifica non valida nomina tipo, ambito e motivo", () =>
  conProgetto(async (progetto) => {
    const casi: [string, Verifica, string][] = [
      ["tipo", { ...VERIFICA, tipo: "codice" as never }, "tipo «codice» non ammesso"],
      ["data", { ...VERIFICA, data: "2026-12-01 10:00" }, "data «2026-12-01 10:00» non in formato ISO 8601 UTC"],
      ["ambito", { ...VERIFICA, ambito: 3 as never }, "ambito non testuale"],
      ["esito", { ...VERIFICA, esiti: [{ ...VERIFICA.esiti[0]!, esito: "implementato" }] }, "esiti, voce 1: esito «implementato» non ammesso"],
      ["esito nullo", { ...VERIFICA, esiti: [VERIFICA.esiti[0]!, null as never] }, "esiti, voce 2: non è un oggetto"],
      ["esiti", { ...VERIFICA, esiti: "coperto" as never }, "esiti non in un elenco"],
      ["tipo della discrepanza", { ...VERIFICA, discrepanze: [{ ...VERIFICA.discrepanze[0]!, tipo: 4 as never }] }, "discrepanze, voce 1: tipo non testuale"],
      ["gravità", { ...VERIFICA, discrepanze: [{ ...VERIFICA.discrepanze[0]!, gravita: "bassa" as never }] }, "discrepanze, voce 1: gravità «bassa» non ammessa"],
      ["descrizione", { ...VERIFICA, discrepanze: [{ ...VERIFICA.discrepanze[0]!, descrizione: 1 as never }] }, "discrepanze, voce 1: descrizione non testuale"],
      ["avviso", { ...VERIFICA, avvisi: ["ok", 2 as never] }, "avvisi, voce 2: non testuale"],
      ["avvisi", { ...VERIFICA, avvisi: undefined as never }, "avvisi non in un elenco"],
    ];
    for (const [caso, verifica, motivo] of casi) {
      const testo = await messaggio(progetto, verifica);
      assert.match(testo, /^verifica non valida, non registrata: /, caso);
      assert.ok(testo.includes(motivo), `${caso}: «${motivo}» manca in «${testo}»`);
    }
    await assert.rejects(readdir(join(progetto, CARTELLA_VERIFICHE)), { code: "ENOENT" });
  }));

test("RF-76: con più motivi l'errore li elenca tutti, in ordine, separati da punto e virgola", () =>
  conProgetto(async (progetto) => {
    const testo = await messaggio(progetto, {
      ...VERIFICA,
      data: "ieri",
      esiti: [{ id: 7 as never, esito: "coperto", motivazione: undefined as never }],
    });
    assert.equal(
      testo,
      "verifica non valida, non registrata: change gestione-biglietteria " +
        "(data «ieri» non in formato ISO 8601 UTC; esiti, voce 1: id non testuale; esiti, voce 1: motivazione non testuale)",
    );
  }));

test("RF-76: con un tipo non ammesso gli esiti non si confrontano con nessun elenco di esiti", () =>
  conProgetto(async (progetto) => {
    const testo = await messaggio(progetto, { ...VERIFICA, tipo: "codice" as never, esiti: [{ ...VERIFICA.esiti[0]!, esito: "boh" }] });
    assert.ok(testo.includes("tipo «codice» non ammesso"));
    assert.doesNotMatch(testo, /esito «boh»/);
  }));

test("RF-76: una verifica valida si registra ancora", () =>
  conProgetto(async (progetto) => {
    const file = await registraVerifica(progetto, VERIFICA);
    assert.deepEqual(await readdir(join(progetto, CARTELLA_VERIFICHE)), [basename(file)]);
  }));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARTELLA_VERIFICHE, leggiVerifiche, registraVerifica, riepilogoVerifica, type Verifica } from "../src/verifiche.ts";

const VERIFICA: Verifica = {
  data: "2026-12-01T10:00:00.000Z",
  tipo: "change",
  ambito: "gestione-lista",
  esiti: [
    { id: "UC1", esito: "coperto", motivazione: "«Il sistema aggiunge il prodotto» in proposal.md" },
    { id: "UC2", esito: "incoerente", motivazione: "design.md toglie il prodotto acquistato" },
    { id: "UC3", esito: "non coperto", motivazione: "lo svuotamento non compare" },
  ],
  discrepanze: [
    { tipo: "caso d'uso non trovato nella proposta", gravita: "alta", descrizione: "UC3" },
    { tipo: "comportamento diverso", gravita: "media", descrizione: "UC2" },
  ],
  avvisi: ["change senza casi d'uso: condivisione"],
};

async function progettoVuoto(): Promise<string> {
  return mkdtemp(join(tmpdir(), "speccheck-verifiche-"));
}

test("RF-76: registra la verifica con data, tipo, ambito, esiti, discrepanze e avvisi", async () => {
  const progetto = await progettoVuoto();
  try {
    const file = await registraVerifica(progetto, VERIFICA);
    assert.ok(file.startsWith(join(progetto, CARTELLA_VERIFICHE)));
    assert.deepEqual(JSON.parse(await readFile(file, "utf8")), VERIFICA);
    assert.deepEqual(await leggiVerifiche(progetto), [VERIFICA]);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
});

test("RF-76: due verifiche con la stessa data restano entrambe registrate", async () => {
  const progetto = await progettoVuoto();
  try {
    const primo = await registraVerifica(progetto, VERIFICA);
    const secondo = await registraVerifica(progetto, { ...VERIFICA, ambito: "altro" });
    assert.notEqual(primo, secondo);
    assert.deepEqual((await leggiVerifiche(progetto)).map((v) => v.ambito).sort(), ["altro", "gestione-lista"]);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
});

test("RF-76: le verifiche si rileggono in ordine di data, saltando i file incompleti o illeggibili", async () => {
  const progetto = await progettoVuoto();
  try {
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-03T09:00:00.000Z", ambito: "dopo" });
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-02T09:00:00.000Z", ambito: "prima" });
    const cartella = join(progetto, CARTELLA_VERIFICHE);
    await writeFile(join(cartella, "rotto.json"), "{ non è JSON");
    await writeFile(join(cartella, "incompleto.json"), JSON.stringify({ ...VERIFICA, esiti: [{ id: "UC1" }] }));
    await writeFile(join(cartella, "gravita.json"), JSON.stringify({ ...VERIFICA, discrepanze: [{ tipo: "x", gravita: "enorme", descrizione: "y" }] }));
    await writeFile(join(cartella, "tipo.json"), JSON.stringify({ ...VERIFICA, tipo: "sconosciuto" }));
    await writeFile(join(cartella, "nullo.json"), "null");
    await writeFile(join(cartella, "nota.txt"), "non è una verifica");
    assert.deepEqual((await leggiVerifiche(progetto)).map((v) => v.ambito), ["prima", "dopo"]);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
});

test("RF-76: senza verifiche registrate la lettura restituisce un elenco vuoto", async () => {
  const progetto = await progettoVuoto();
  try {
    assert.deepEqual(await leggiVerifiche(progetto), []);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
});

test("RF-78: il riepilogo mostra i casi d'uso per esito, le discrepanze per gravità e gli avvisi", () => {
  assert.equal(
    riepilogoVerifica(VERIFICA),
    [
      "Verifica di un change: gestione-lista (2026-12-01T10:00:00.000Z)",
      "Casi d'uso per esito: coperto 1, non coperto 1, incoerente 1",
      "Discrepanze per gravità: alta 1, media 1, bassa 0",
      "Avvisi: 1",
      "- change senza casi d'uso: condivisione",
    ].join("\n"),
  );
});

test("RF-78: il riepilogo di una verifica tra requisiti e codice conta i requisiti, anche con esiti non previsti", () => {
  const verifica: Verifica = {
    data: "2026-12-01T11:00:00.000Z",
    tipo: "requisiti e codice",
    ambito: "progetto",
    esiti: [
      { id: "REQ-2", esito: "implementato", motivazione: "m" },
      { id: "REQ-1", esito: "non giudicato", motivazione: "m" },
      { id: "REQ-3", esito: "implementato", motivazione: "m" },
    ],
    discrepanze: [],
    avvisi: [],
  };
  assert.equal(
    riepilogoVerifica(verifica),
    [
      "Verifica tra requisiti e codice: progetto (2026-12-01T11:00:00.000Z)",
      "Requisiti per esito: non giudicato 1, implementato 2",
      "Discrepanze per gravità: alta 0, media 0, bassa 0",
      "Avvisi: 0",
    ].join("\n"),
  );
});

test("RF-78: il riepilogo di una verifica senza esiti lo dice", () => {
  const riepilogo = riepilogoVerifica({ ...VERIFICA, tipo: "requisito", ambito: "REQ-9", esiti: [], discrepanze: [], avvisi: [] });
  assert.match(riepilogo, /^Verifica di un requisito: REQ-9/);
  assert.match(riepilogo, /Requisiti per esito: nessuno/);
});

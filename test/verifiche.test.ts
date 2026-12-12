import { test } from "node:test";
import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CARTELLA_VERIFICHE,
  ESITI_REQUISITO,
  FORMATO,
  leggiVerifiche,
  registraVerifica,
  riepilogoVerifica,
  ultimaVerificaDiUnChange,
  type Verifica,
} from "../src/verifiche.ts";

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

const REQUISITI: Verifica = {
  data: "2026-12-01T11:00:00.000Z",
  tipo: "requisiti e codice",
  ambito: "progetto",
  esiti: [
    { id: "REQ-2", esito: "implementato", motivazione: "m" },
    { id: "REQ-1", esito: "non giudicato", motivazione: "m" },
    { id: "REQ-3", esito: "implementato", motivazione: "m" },
    { id: "REQ-4", esito: "non verificabile sul codice", motivazione: "requisito di qualità" },
  ],
  discrepanze: [],
  avvisi: [],
};

async function conProgetto(prova: (progetto: string) => Promise<void>): Promise<void> {
  const progetto = await mkdtemp(join(tmpdir(), "speccheck-verifiche-"));
  try {
    await prova(progetto);
  } finally {
    await rm(progetto, { recursive: true, force: true });
  }
}

test("RF-76: registra la verifica con formato, data, tipo, ambito, esiti, discrepanze e avvisi", () =>
  conProgetto(async (progetto) => {
    const file = await registraVerifica(progetto, VERIFICA);
    assert.ok(file.startsWith(join(progetto, CARTELLA_VERIFICHE)));
    assert.match(file, /2026-12-01T10-00-00\.000Z\.json$/);
    const scritta = JSON.parse(await readFile(file, "utf8"));
    assert.deepEqual(scritta, { formato: FORMATO, ...VERIFICA });
    assert.equal(scritta.formato, 1);
    assert.deepEqual(await leggiVerifiche(progetto), [{ formato: 1, ...VERIFICA }]);
  }));

test("RF-76: registra gli esiti dei requisiti nelle verifiche tra requisiti e codice e di un requisito", () =>
  conProgetto(async (progetto) => {
    await registraVerifica(progetto, REQUISITI);
    await registraVerifica(progetto, { ...REQUISITI, tipo: "requisito", ambito: "REQ-4", data: "2026-12-01T12:00:00Z" });
    assert.deepEqual((await leggiVerifiche(progetto)).map((v) => v.ambito), ["progetto", "REQ-4"]);
  }));

test("RF-76: due verifiche con la stessa data restano entrambe registrate", () =>
  conProgetto(async (progetto) => {
    const primo = await registraVerifica(progetto, VERIFICA);
    const secondo = await registraVerifica(progetto, { ...VERIFICA, ambito: "altro" });
    assert.notEqual(primo, secondo);
    assert.match(secondo, /-2\.json$/);
    assert.deepEqual((await leggiVerifiche(progetto)).map((v) => v.ambito), ["gestione-lista", "altro"]);
  }));

test("RF-76: una verifica non valida non si registra", () =>
  conProgetto(async (progetto) => {
    const nonValide: Verifica[] = [
      { ...VERIFICA, data: "2026-12-01T11:00:00+01:00" },
      { ...VERIFICA, data: "1 dicembre 2026" },
      { ...VERIFICA, discrepanze: [{ tipo: "x", gravita: "bassa" as never, descrizione: "y" }] },
      { ...VERIFICA, esiti: [{ id: "UC1", esito: "implementato", motivazione: "m" }] },
      { ...REQUISITI, esiti: [{ id: "REQ-1", esito: "coperto", motivazione: "m" }] },
    ];
    for (const verifica of nonValide) await assert.rejects(registraVerifica(progetto, verifica), /Verifica non valida/);
    await assert.rejects(readdir(join(progetto, CARTELLA_VERIFICHE)), { code: "ENOENT" });
  }));

test("RF-76: le verifiche si rileggono in ordine di data, saltando i file non validi o illeggibili", () =>
  conProgetto(async (progetto) => {
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-03T09:00:00.000Z", ambito: "dopo" });
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-02T09:00:00.000Z", ambito: "prima" });
    const cartella = join(progetto, CARTELLA_VERIFICHE);
    const scrivi = (nome: string, dati: unknown) => writeFile(join(cartella, nome), JSON.stringify(dati));
    await writeFile(join(cartella, "rotto.json"), "{ non è JSON");
    await writeFile(join(cartella, "nullo.json"), "null");
    await writeFile(join(cartella, "nota.txt"), "non è una verifica");
    await scrivi("senza-formato.json", VERIFICA);
    await scrivi("formato-2.json", { ...VERIFICA, formato: 2 });
    await scrivi("incompleto.json", { formato: 1, ...VERIFICA, esiti: [{ id: "UC1" }] });
    await scrivi("gravita.json", { formato: 1, ...VERIFICA, discrepanze: [{ tipo: "x", gravita: "bassa", descrizione: "y" }] });
    await scrivi("tipo.json", { formato: 1, ...VERIFICA, tipo: "sconosciuto" });
    await scrivi("esito.json", { formato: 1, ...VERIFICA, esiti: [{ id: "UC1", esito: "implementato", motivazione: "m" }] });
    await scrivi("data.json", { formato: 1, ...VERIFICA, data: "2026-12-04T09:00:00+01:00" });
    assert.deepEqual((await leggiVerifiche(progetto)).map((v) => v.ambito), ["prima", "dopo"]);
  }));

test("RF-76: l'ordine per data vale anche tra date con e senza millisecondi", () =>
  conProgetto(async (progetto) => {
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-02T09:00:00.500Z", ambito: "dopo" });
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-02T09:00:00Z", ambito: "prima" });
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-02T09:00:00.25Z", ambito: "in mezzo" });
    assert.deepEqual((await leggiVerifiche(progetto)).map((v) => v.ambito), ["prima", "in mezzo", "dopo"]);
  }));

test("RV-36: l'ultima verifica di un change è la più recente anche se la data ha i millisecondi", () =>
  conProgetto(async (progetto) => {
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-05T09:00:00.500Z", avvisi: ["ultima"] });
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-05T09:00:00Z", avvisi: ["precedente"] });
    assert.deepEqual(ultimaVerificaDiUnChange(await leggiVerifiche(progetto), "gestione-lista")?.avvisi, ["ultima"]);
  }));

test("RF-76: senza verifiche registrate la lettura restituisce un elenco vuoto", () =>
  conProgetto(async (progetto) => {
    assert.deepEqual(await leggiVerifiche(progetto), []);
  }));

test("RV-36: l'ultima verifica di un change è la più recente con un caso d'uso giudicato", () => {
  const nonGiudicata: Verifica = {
    ...VERIFICA,
    data: "2026-12-04T09:00:00.000Z",
    esiti: [{ id: "UC1", esito: "non giudicato", motivazione: "giudizio non ottenuto" }],
  };
  const verifiche: Verifica[] = [
    { ...VERIFICA, data: "2026-12-02T09:00:00.000Z", ambito: "gestione-lista", avvisi: ["prima"] },
    { ...VERIFICA, data: "2026-12-03T09:00:00.000Z", ambito: "gestione-lista", avvisi: ["seconda"] },
    { ...VERIFICA, data: "2026-12-03T10:00:00.000Z", ambito: "altro-change" },
    { ...REQUISITI, data: "2026-12-03T11:00:00.000Z", ambito: "gestione-lista" },
    nonGiudicata,
  ];
  assert.deepEqual(ultimaVerificaDiUnChange(verifiche, "gestione-lista")?.avvisi, ["seconda"]);
  assert.equal(ultimaVerificaDiUnChange(verifiche, "altro-change")?.data, "2026-12-03T10:00:00.000Z");
  assert.equal(ultimaVerificaDiUnChange(verifiche, "senza-verifiche"), undefined);
  assert.equal(ultimaVerificaDiUnChange([nonGiudicata], "gestione-lista"), undefined);
});

test("RV-36: l'ultima verifica si ricava dal registro letto dal disco", () =>
  conProgetto(async (progetto) => {
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-05T09:00:00.000Z", avvisi: ["ultima"] });
    await registraVerifica(progetto, { ...VERIFICA, data: "2026-12-01T09:00:00.000Z", avvisi: ["vecchia"] });
    assert.deepEqual(ultimaVerificaDiUnChange(await leggiVerifiche(progetto), "gestione-lista")?.avvisi, ["ultima"]);
  }));

test("RV-36: con la stessa data vale l'ultima verifica registrata, anche oltre la decima", () =>
  conProgetto(async (progetto) => {
    for (let n = 1; n <= 11; n++) await registraVerifica(progetto, { ...VERIFICA, avvisi: [`registrata ${n}`] });
    const verifiche = await leggiVerifiche(progetto);
    assert.deepEqual(verifiche.map((v) => v.avvisi[0]), Array.from({ length: 11 }, (_, i) => `registrata ${i + 1}`));
    assert.deepEqual(ultimaVerificaDiUnChange(verifiche, "gestione-lista")?.avvisi, ["registrata 11"]);
  }));

test("RF-78: il riepilogo mostra i casi d'uso per esito, le discrepanze per gravità e gli avvisi", () => {
  assert.equal(
    riepilogoVerifica(VERIFICA),
    [
      "Verifica di un change: gestione-lista (2026-12-01T10:00:00.000Z)",
      "Casi d'uso per esito: coperto 1, non coperto 1, incoerente 1",
      "Discrepanze per gravità: alta 1, media 1",
      "Avvisi: 1",
      "- change senza casi d'uso: condivisione",
    ].join("\n"),
  );
});

test("RF-78: il riepilogo di una verifica tra requisiti e codice conta i requisiti per esito", () => {
  assert.equal(
    riepilogoVerifica(REQUISITI),
    [
      "Verifica tra requisiti e codice: progetto (2026-12-01T11:00:00.000Z)",
      "Requisiti per esito: implementato 2, non verificabile sul codice 1, non giudicato 1",
      "Discrepanze per gravità: alta 0, media 0",
      "Avvisi: 0",
    ].join("\n"),
  );
});

test("RF-78: i requisiti per esito seguono l'ordine degli esiti di un requisito (A14), non quello dei casi d'uso", () => {
  const esiti = [...ESITI_REQUISITO].reverse().map((esito, n) => ({ id: `REQ-${n + 1}`, esito, motivazione: "m" }));
  const riepilogo = riepilogoVerifica({ ...REQUISITI, tipo: "requisito", ambito: "REQ-1", esiti });
  assert.ok(riepilogo.includes(`Requisiti per esito: ${ESITI_REQUISITO.map((e) => `${e} 1`).join(", ")}\n`), riepilogo);
});

test("RF-78: un esito fuori dall'elenco del tipo di verifica va in fondo al riepilogo, in ordine alfabetico", () => {
  const esiti = [{ id: "REQ-8", esito: "sconosciuto", motivazione: "m" }, { id: "REQ-9", esito: "altro", motivazione: "m" }, ...REQUISITI.esiti];
  assert.match(riepilogoVerifica({ ...REQUISITI, esiti }), /Requisiti per esito: implementato 2, non verificabile sul codice 1, non giudicato 1, altro 1, sconosciuto 1\n/);
});

test("RF-78: il riepilogo di una verifica senza esiti lo dice", () => {
  const riepilogo = riepilogoVerifica({ ...VERIFICA, tipo: "requisito", ambito: "REQ-9", esiti: [], discrepanze: [], avvisi: [] });
  assert.match(riepilogo, /^Verifica di un requisito: REQ-9/);
  assert.match(riepilogo, /Requisiti per esito: nessuno/);
});

test(
  "RF-76: un errore di scrittura diverso da un file già presente non si nasconde e la verifica non si registra",
  { skip: process.platform === "win32" || process.getuid?.() === 0 ? "i permessi delle cartelle non bloccano la scrittura" : false },
  () =>
    conProgetto(async (progetto) => {
      const cartella = join(progetto, CARTELLA_VERIFICHE);
      await mkdir(cartella, { recursive: true });
      await chmod(cartella, 0o500);
      try {
        await assert.rejects(registraVerifica(progetto, VERIFICA), { code: "EACCES" });
      } finally {
        await chmod(cartella, 0o700);
      }
      assert.deepEqual(await readdir(cartella), []);
    }),
);

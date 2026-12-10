import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  FILE_CONFIGURAZIONE,
  MESSAGGIO_CONFIGURAZIONE_MANCANTE,
  analizzaConfigurazione,
  appartiene,
  type Configurazione,
} from "../src/configurazione.ts";
// la lettura dal disco è di Lettura degli ingressi (decisione 04 della progettazione)
import { leggiConfigurazione } from "../src/ingressi.ts";
import { fileDiIngresso } from "../src/ricerca-ingressi.ts";

const CONFIGURAZIONE = {
  casiDUso: { percorsi: ["casi-d-uso"] },
  openspec: { percorsi: ["openspec"], escludi: [] },
  codice: { percorsi: ["src", "test/"], escludi: ["src/generato"] },
};

/** Crea un progetto di prova con i file dati (contenuto vuoto) e lo cancella dopo la prova. */
async function conProgetto(file: readonly string[], prova: (radice: string) => Promise<void>): Promise<void> {
  const radice = await mkdtemp(path.join(tmpdir(), "speccheck-configurazione-"));
  try {
    for (const nome of file) {
      await mkdir(path.dirname(path.join(radice, nome)), { recursive: true });
      await writeFile(path.join(radice, nome), "");
    }
    await prova(radice);
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
}

function letta(testo: string): Configurazione {
  const esito = analizzaConfigurazione(testo);
  assert.equal(esito.stato, "letta", JSON.stringify(esito));
  return (esito as { configurazione: Configurazione }).configurazione;
}

test("RF-17 legge percorsi ed esclusi di ciascun tipo di ingresso", () => {
  assert.deepEqual(letta(JSON.stringify(CONFIGURAZIONE)), {
    casiDUso: { percorsi: ["casi-d-uso"], escludi: [] },
    openspec: { percorsi: ["openspec"], escludi: [] },
    codice: { percorsi: ["src", "test"], escludi: ["src/generato"] },
  });
});

test("RF-17 normalizza i percorsi: barre rovesciate, barra finale, punto iniziale", () => {
  const configurazione = letta(
    JSON.stringify({ ...CONFIGURAZIONE, codice: { percorsi: [".\\src\\", "./test"], escludi: ["src//vecchio/"] } }),
  );
  assert.deepEqual(configurazione.codice, { percorsi: ["src", "test"], escludi: ["src/vecchio"] });
});

test("RF-17 un file appartiene all'ingresso se sta sotto un percorso e fuori dagli esclusi", () => {
  const codice = letta(JSON.stringify(CONFIGURAZIONE)).codice;
  assert.equal(appartiene(codice, "src/plugin.ts"), true);
  assert.equal(appartiene(codice, "test\\plugin.test.ts"), true);
  assert.equal(appartiene(codice, "src/generato/tipi.ts"), false);
  assert.equal(appartiene(codice, "src/generatore.ts"), true);
  assert.equal(appartiene(codice, "srcaltro/file.ts"), false);
  assert.equal(appartiene({ percorsi: ["."], escludi: ["node_modules"] }, "node_modules/x/index.ts"), false);
});

test("RF-17 ricava dalla configurazione i file di ciascun tipo di ingresso, senza quelli esclusi", async () => {
  await conProgetto(
    [
      "casi-d-uso/UC1-acquistare.md",
      "casi-d-uso/UC2-annullare.md",
      "openspec/specs/biglietteria/spec.md",
      "openspec/changes/gestione/proposal.md",
      "src/biglietteria.ts",
      "src/generato/tipi.ts",
      "test/biglietteria.test.ts",
      "README.md",
    ],
    async (radice) => {
      await writeFile(path.join(radice, FILE_CONFIGURAZIONE), JSON.stringify(CONFIGURAZIONE));
      const esito = await leggiConfigurazione(radice);
      assert.equal(esito.stato, "letta");
      const { casiDUso, openspec, codice } = (esito as { configurazione: Configurazione }).configurazione;
      assert.deepEqual(await fileDiIngresso(radice, casiDUso), ["casi-d-uso/UC1-acquistare.md", "casi-d-uso/UC2-annullare.md"]);
      assert.deepEqual(await fileDiIngresso(radice, openspec), [
        "openspec/changes/gestione/proposal.md",
        "openspec/specs/biglietteria/spec.md",
      ]);
      assert.deepEqual(await fileDiIngresso(radice, codice), ["src/biglietteria.ts", "test/biglietteria.test.ts"]);
    },
  );
});

test("RF-17 un percorso che indica un file o che non esiste, e un file indicato due volte", async () => {
  await conProgetto(["casi-d-uso/UC1.md"], async (radice) => {
    const ingresso = { percorsi: ["casi-d-uso/UC1.md", "casi-d-uso", "manca"], escludi: [] };
    assert.deepEqual(await fileDiIngresso(radice, ingresso), ["casi-d-uso/UC1.md"]);
  });
});

test("RF-17 una configurazione non valida dà un errore con il motivo", () => {
  const casi: [string, string][] = [
    ["{", "non è un JSON valido"],
    ["[]", "deve contenere un oggetto JSON"],
    [JSON.stringify({ ...CONFIGURAZIONE, codici: {} }), "chiave sconosciuta «codici»"],
    [JSON.stringify({ casiDUso: CONFIGURAZIONE.casiDUso, codice: CONFIGURAZIONE.codice }), "«openspec» manca"],
    [JSON.stringify({ ...CONFIGURAZIONE, openspec: { escludi: [] } }), "«openspec.percorsi» manca"],
    [JSON.stringify({ ...CONFIGURAZIONE, openspec: { percorsi: [] } }), "«openspec.percorsi» è vuoto"],
    [JSON.stringify({ ...CONFIGURAZIONE, openspec: { percorsi: "openspec" } }), "deve essere un elenco di percorsi"],
    [JSON.stringify({ ...CONFIGURAZIONE, openspec: { percorsi: ["openspec", "altro"] } }), "«openspec.percorsi» deve avere un solo percorso"],
    [JSON.stringify({ ...CONFIGURAZIONE, openspec: { percorsi: ["openspec"], altro: 1 } }), "chiave sconosciuta «openspec.altro»"],
    [JSON.stringify({ ...CONFIGURAZIONE, codice: { percorsi: ["/src"] } }), "«/src» non è un percorso relativo"],
    [JSON.stringify({ ...CONFIGURAZIONE, codice: { percorsi: ["C:\\src"] } }), "non è un percorso relativo"],
    [JSON.stringify({ ...CONFIGURAZIONE, codice: { percorsi: ["../altro"] } }), "«../altro» non è un percorso relativo"],
    [JSON.stringify({ ...CONFIGURAZIONE, codice: { percorsi: ["src"], escludi: ["", 3] } }), "«3» non è un percorso"],
  ];
  for (const [testo, motivo] of casi) {
    const esito = analizzaConfigurazione(testo);
    assert.equal(esito.stato, "non valida", testo);
    const errori = (esito as { errori: readonly string[] }).errori.join(" | ");
    assert.ok(errori.includes(motivo), `${testo}: atteso «${motivo}», trovato «${errori}»`);
  }
});

test("RF-17 casi limite dei percorsi: spazi, risalite dopo la normalizzazione, radice del progetto", () => {
  const codice = letta(
    JSON.stringify({ ...CONFIGURAZIONE, codice: { percorsi: [" src ", "src/../test"], escludi: ["src/.."] } }),
  ).codice;
  // gli spazi ai lati si tolgono; «src/../test» è «test»; «src/..» è la radice del progetto
  assert.deepEqual(codice, { percorsi: ["src", "test"], escludi: ["."] });
  assert.equal(appartiene(codice, "src/plugin.ts"), false, "la radice esclusa toglie tutti i file");
  const casi: [unknown, string][] = [
    ["   ", "«   » non è un percorso relativo"],
    ["", "«» non è un percorso relativo"],
    ["src/../../altro", "«src/../../altro» non è un percorso relativo"],
    ["..", "«..» non è un percorso relativo"],
    ["//server/cartella", "«//server/cartella» non è un percorso relativo"],
    [null, "«null» non è un percorso relativo"],
  ];
  for (const [voce, motivo] of casi) {
    const testo = JSON.stringify({ ...CONFIGURAZIONE, codice: { percorsi: [voce] } });
    const esito = analizzaConfigurazione(testo);
    assert.equal(esito.stato, "non valida", testo);
    const errori = (esito as { errori: readonly string[] }).errori.join(" | ");
    assert.ok(errori.includes(motivo), `${testo}: atteso «${motivo}», trovato «${errori}»`);
  }
});

test("RF-17 un tipo di ingresso che non è un oggetto dà l'errore del tipo", () => {
  for (const valore of [[], "openspec", 3, null]) {
    const esito = analizzaConfigurazione(JSON.stringify({ ...CONFIGURAZIONE, openspec: valore }));
    assert.deepEqual(esito, {
      stato: "non valida",
      errori: ["«openspec» manca o non è un oggetto con «percorsi» ed «escludi»"],
    }, JSON.stringify(valore));
  }
});

test("RF-17 una configurazione con più errori li riporta tutti, nell'ordine dei tipi di ingresso", () => {
  const esito = analizzaConfigurazione(
    JSON.stringify({ casiDUso: { percorsi: [] }, codice: { percorsi: ["/src"], altro: 1 }, extra: true }),
  );
  assert.deepEqual(esito, {
    stato: "non valida",
    errori: [
      "chiave sconosciuta «extra»",
      "«casiDUso.percorsi» è vuoto",
      "«openspec» manca o non è un oggetto con «percorsi» ed «escludi»",
      "chiave sconosciuta «codice.altro»",
      "«codice.percorsi»: «/src» non è un percorso relativo dentro il progetto",
    ],
  });
});

test("RF-18 senza la configurazione lo indica, rimanda a come crearla e non legge altri file", async () => {
  const letti: string[] = [];
  const esito = await leggiConfigurazione("/progetto", async (file) => {
    letti.push(file);
    throw Object.assign(new Error("non esiste"), { code: "ENOENT" });
  });
  assert.deepEqual(esito, { stato: "mancante", messaggio: MESSAGGIO_CONFIGURAZIONE_MANCANTE });
  assert.match(MESSAGGIO_CONFIGURAZIONE_MANCANTE, /speccheck\.json/);
  assert.match(MESSAGGIO_CONFIGURAZIONE_MANCANTE, /«Configurazione della verifica» del README/);
  assert.deepEqual(letti, [path.join("/progetto", FILE_CONFIGURAZIONE)]);
});

test("RF-18 un progetto vero senza speccheck.json risulta senza configurazione", async () => {
  await conProgetto(["casi-d-uso/UC1.md"], async (radice) => {
    assert.equal((await leggiConfigurazione(radice)).stato, "mancante");
  });
});

test("RF-17 una configurazione che non si legge per altri motivi è un errore, non una configurazione mancante", async () => {
  const esito = await leggiConfigurazione("/progetto", async () => {
    throw Object.assign(new Error("è una cartella"), { code: "EISDIR" });
  });
  assert.deepEqual(esito, {
    stato: "non valida",
    errori: [`${FILE_CONFIGURAZIONE} non si legge: è una cartella (EISDIR)`],
  });
});

test("RF-17 il motivo di una configurazione che non si legge è in italiano, con il codice e senza il percorso", async () => {
  const motivo = async (errore: Error): Promise<string | undefined> => {
    const esito = await leggiConfigurazione("/progetto", async () => {
      throw errore;
    });
    return esito.stato === "non valida" ? esito.errori[0] : undefined;
  };
  const diNode = (codice: string, messaggio: string) => Object.assign(new Error(messaggio), { code: codice });
  const permesso = await motivo(diNode("EACCES", "EACCES: permission denied, open '/home/utente/progetto/speccheck.json'"));
  assert.equal(permesso, `${FILE_CONFIGURAZIONE} non si legge: permesso negato (EACCES)`);
  assert.equal(
    await motivo(diNode("EBUSY", "EBUSY: resource busy or locked, open 'D:/progetto/speccheck.json'")),
    `${FILE_CONFIGURAZIONE} non si legge: il file è in uso (EBUSY)`,
  );
  // un codice non previsto si riporta da solo; un errore senza codice con il suo messaggio
  assert.equal(await motivo(diNode("EIO", "EIO: i/o error, read")), `${FILE_CONFIGURAZIONE} non si legge: EIO`);
  assert.equal(await motivo(new Error("lettura interrotta")), `${FILE_CONFIGURAZIONE} non si legge: lettura interrotta`);
});

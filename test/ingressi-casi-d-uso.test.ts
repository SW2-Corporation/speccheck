import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { leggiCasiDUsoUniti } from "../src/casi-d-uso.ts";
import { leggiIngressi, lettoreCasiDUso } from "../src/ingressi.ts";
import { leggiTesti } from "../src/testo-casi-d-uso.ts";

// Lettura degli ingressi con la vera Lettura dei casi d'uso (decisione 04): diagrammi e testo uniti per identificativo.
const ESEMPIO = readFileSync(
  path.join(import.meta.dirname, "..", "modello-casi-d-uso", "esempio", "UC1-prenotare-un-posto.md"),
  "utf8",
);
const CONFIGURAZIONE = JSON.stringify({
  casiDUso: { percorsi: ["casi-d-uso"] },
  openspec: { percorsi: ["openspec"] },
  codice: { percorsi: ["src"] },
});

/** Crea un progetto temporaneo con i file dati e lo cancella dopo la prova. */
async function conProgetto(file: Record<string, string>, prova: (radice: string) => Promise<void>): Promise<void> {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-ingressi-casi-"));
  try {
    for (const [relativo, testo] of Object.entries({ "speccheck.json": CONFIGURAZIONE, ...file })) {
      mkdirSync(path.join(radice, path.dirname(relativo)), { recursive: true });
      writeFileSync(path.join(radice, relativo), testo);
    }
    await prova(radice);
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
}

async function letti(radice: string) {
  const esito = await leggiIngressi(radice);
  return esito.stato === "letti" ? esito.ingressi : assert.fail(`lettura non riuscita: ${esito.stato}`);
}

test("@req RF-23 senza un lettore indicato la Lettura degli ingressi usa la Lettura dei casi d'uso", async () => {
  await conProgetto({ "casi-d-uso/UC1-prenotare-un-posto.md": ESEMPIO }, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(
      ingressi.casiDUso.casiNeiDiagrammi.map((c) => [c.id, c.file]),
      [
        ["UC1", "casi-d-uso/UC1-prenotare-un-posto.md"],
        ["UC2", "casi-d-uso/UC1-prenotare-un-posto.md"],
        ["UC3", "casi-d-uso/UC1-prenotare-un-posto.md"],
      ],
    );
    assert.deepEqual(ingressi.casiDUso.sezioniDiTesto, [
      { id: "UC1", nome: "Prenotare un posto", file: "casi-d-uso/UC1-prenotare-un-posto.md", riga: 1 },
    ]);
    assert.deepEqual(ingressi.errori, []);
  });
});

test("@req RF-32 i casi d'uso del diagramma senza testo sono discrepanze degli ingressi", async () => {
  await conProgetto({ "casi-d-uso/UC1-prenotare-un-posto.md": ESEMPIO }, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(
      ingressi.discrepanze.map((d) => [d.tipo, ...d.identificativi]),
      [
        ["caso d'uso senza testo", "UC2"],
        ["caso d'uso senza testo", "UC3"],
      ],
    );
  });
});

test("@req RF-23 lo stesso caso d'uso in due diagrammi non è un identificativo duplicato", async () => {
  const secondo = ESEMPIO.replace("# UC1 Prenotare un posto", "# UC2 Autenticarsi");
  await conProgetto(
    { "casi-d-uso/UC1-prenotare-un-posto.md": ESEMPIO, "casi-d-uso/UC2-autenticarsi.md": secondo },
    async (radice) => {
      const ingressi = await letti(radice);
      assert.equal(ingressi.casiDUso.casiNeiDiagrammi.filter((c) => c.id === "UC1").length, 2);
      assert.deepEqual(
        ingressi.discrepanze.map((d) => [d.tipo, ...d.identificativi]),
        [["caso d'uso senza testo", "UC3"]],
      );
    },
  );
});

test("@req RF-30 un diagramma che non si legge è un errore di lettura con file e riga", async () => {
  const rotto = ESEMPIO.replace("Studente -- UC1", "Studente -- -- UC1 ((");
  await conProgetto({ "casi-d-uso/UC1-prenotare-un-posto.md": rotto }, async (radice) => {
    const ingressi = await letti(radice);
    assert.equal(ingressi.errori.length > 0, true);
    for (const errore of ingressi.errori) {
      assert.equal(errore.file, "casi-d-uso/UC1-prenotare-un-posto.md");
      assert.equal(errore.riga > 0, true);
    }
  });
});

test("@req RF-30 il lettore degli ingressi passa gli errori della Lettura dei casi d'uso così come sono", async () => {
  const documenti = [{ file: "casi-d-uso/vuoto.md", testo: "nessun titolo" }];
  const letti = await lettoreCasiDUso(documenti);
  assert.deepEqual(letti.casiNeiDiagrammi, []);
  assert.deepEqual(letti.sezioniDiTesto, []);
  assert.notDeepEqual(letti.errori, []);
  assert.deepEqual(letti.errori, (await leggiCasiDUsoUniti(documenti)).errori);
});

test("@req RF-24 @req RF-25 le richieste di giudizio usano il testo letto una volta sola, con i passi numerati", async () => {
  const testo = ["# UC7 Annullare un ordine", "", "## Scenario principale", "", "1. L'utente annulla l'ordine.", ""].join("\n");
  const documenti = [{ file: "casi-d-uso/UC7.md", testo }];
  const letti = await lettoreCasiDUso(documenti);
  // un solo lettore del testo (docs#215, «Lettore predefinito», punto 2): niente seconda analisi dello stesso file
  assert.deepEqual(letti.testi, leggiTesti(documenti).testi);
  assert.deepEqual(letti.testi?.[0]?.passi, [{ numero: 1, testo: "L'utente annulla l'ordine." }]);
});

test("@req RF-31 le occorrenze dei diagrammi e del testo portano il nome del caso d'uso", async () => {
  const letti = await lettoreCasiDUso([{ file: "casi-d-uso/UC1-prenotare-un-posto.md", testo: ESEMPIO }]);
  assert.deepEqual(
    letti.casiNeiDiagrammi.map((c) => [c.id, c.nome]),
    [
      ["UC1", "Prenotare un posto"],
      ["UC2", "Autenticarsi"],
      ["UC3", "Iscriversi alla lista d'attesa"],
    ],
  );
  assert.deepEqual(letti.sezioniDiTesto.map((s) => [s.id, s.nome]), [["UC1", "Prenotare un posto"]]);
});

test("@req RF-31 un nome nel diagramma diverso dal titolo del testo è un identificativo duplicato", async () => {
  const diverso = ESEMPIO.replace('UC1("UC1 Prenotare un posto")', 'UC1("UC1 Prenotare un tavolo")');
  await conProgetto({ "casi-d-uso/UC1-prenotare-un-posto.md": diverso }, async (radice) => {
    const duplicati = (await letti(radice)).discrepanze.filter((d) => d.tipo === "identificativo duplicato");
    assert.deepEqual(duplicati.map((d) => d.identificativi), [["UC1"]]);
    assert.deepEqual(
      duplicati[0]?.posizioni.map((p) => p.file),
      ["casi-d-uso/UC1-prenotare-un-posto.md", "casi-d-uso/UC1-prenotare-un-posto.md"],
    );
  });
});

test("@req RF-31 nomi uguali a meno degli spazi non sono un identificativo duplicato", async () => {
  const spazi = ESEMPIO.replace('UC1("UC1 Prenotare un posto")', 'UC1("UC1 Prenotare  un posto")');
  await conProgetto({ "casi-d-uso/UC1-prenotare-un-posto.md": spazi }, async (radice) => {
    const duplicati = (await letti(radice)).discrepanze.filter((d) => d.tipo === "identificativo duplicato");
    assert.deepEqual(duplicati, []);
  });
});

test("RQ-1 i testi per le richieste di giudizio sono in ordine di identificativo, non di percorso del file", async () => {
  const { testi } = await lettoreCasiDUso([
    { file: "casi-d-uso/a.md", testo: "# UC10 Restituire un libro\n" },
    { file: "casi-d-uso/b.md", testo: "# UC2 Prendere in prestito\n" },
  ]);
  assert.deepEqual(testi?.map((t) => `${t.id} ${t.file}`), ["UC2 casi-d-uso/b.md", "UC10 casi-d-uso/a.md"]);
});

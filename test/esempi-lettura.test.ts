// I progetti di prova di esempi/ servono alle misure e alle dimostrazioni (RV-20): devono leggersi senza errori di
// lettura (RF-30) e senza ingressi mancanti (RF-29), altrimenti un file fuori dai formati passerebbe inosservato.

import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { leggiIngressi } from "../src/ingressi.ts";

const ESEMPI = path.resolve(import.meta.dirname, "..", "esempi");

const progetti = readdirSync(ESEMPI, { withFileTypes: true })
  .filter((voce) => voce.isDirectory() && existsSync(path.join(ESEMPI, voce.name, "speccheck.json")))
  .map((voce) => voce.name);

/** Problemi della lettura degli ingressi di un progetto, uno per riga; nessuno se si legge per intero. */
async function problemiDiLettura(radice: string): Promise<string[]> {
  const esito = await leggiIngressi(radice);
  if (esito.stato !== "letti") return [`configurazione ${esito.stato}`];
  const { ingressi } = esito;
  return [
    ...ingressi.errori.map((e) => `errore di lettura: ${e.file}:${e.riga} ${e.motivo}`),
    ...ingressi.mancanti.map((m) => `ingresso mancante: ${m.tipo}${m.file ? ` ${m.file}` : ""}`),
    ...(ingressi.casiDUso.casiNeiDiagrammi.length ? [] : ["nessun caso d'uso nei diagrammi"]),
    ...(ingressi.requisiti.length ? [] : ["nessun requisito"]),
    ...(ingressi.change.length ? [] : ["nessun change"]),
  ];
}

/** Copia del progetto in una cartella temporanea, modificata da `guasta`, poi tolta. */
async function conCopiaGuasta(progetto: string, guasta: (copia: string) => void): Promise<string[]> {
  const copia = mkdtempSync(path.join(os.tmpdir(), "speccheck-esempi-"));
  try {
    cpSync(path.join(ESEMPI, progetto), copia, { recursive: true });
    guasta(copia);
    return await problemiDiLettura(copia);
  } finally {
    rmSync(copia, { recursive: true, force: true });
  }
}

test("RV-20 esempi/ ha almeno un progetto di prova con speccheck.json", () => {
  assert.ok(progetti.length > 0, "nessun speccheck.json in esempi/");
});

for (const progetto of progetti) {
  test(`RF-29 RF-30 esempi/${progetto} si legge senza errori di lettura né ingressi mancanti`, async () => {
    assert.deepEqual(await problemiDiLettura(path.join(ESEMPI, progetto)), []);
  });
}

test("RF-29 RF-30 un caso d'uso senza titolo o un ingresso tolto in una copia del progetto sono problemi di lettura", async () => {
  const progetto = "progetto-cinema";
  const senzaTitolo = await conCopiaGuasta(progetto, (copia) =>
    writeFileSync(path.join(copia, "casi-d-uso", "senza-titolo.md"), "Testo senza il titolo del caso d'uso.\n"),
  );
  assert.ok(
    senzaTitolo.some((p) => p.startsWith("errore di lettura: casi-d-uso/senza-titolo.md")),
    senzaTitolo.join("\n"),
  );

  const senzaCodice = await conCopiaGuasta(progetto, (copia) => rmSync(path.join(copia, "codice"), { recursive: true }));
  assert.ok(senzaCodice.includes("ingresso mancante: codice"), senzaCodice.join("\n"));
});

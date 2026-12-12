import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  MESSAGGIO_CONFIGURAZIONE_MANCANTE,
  TIPI_DI_INGRESSO,
  analizzaConfigurazione,
} from "../src/configurazione.ts";
import { cercaIngressi } from "../src/ricerca-ingressi.ts";

// Il README è la guida a cui rimanda il messaggio di RF-18: questi test lo tengono allineato al codice.
const README = await readFile(new URL("../README.md", import.meta.url), "utf8");

/** Testo della sezione di secondo livello con il titolo dato, fino alla sezione successiva. */
function sezione(titolo: string): string | undefined {
  const parti = README.split(/^## /m);
  const trovata = parti.find((parte) => parte.split(/\r?\n/, 1)[0]?.trim() === titolo);
  return trovata?.slice(titolo.length);
}

const titolo = MESSAGGIO_CONFIGURAZIONE_MANCANTE.match(/sezione «([^»]+)» del README/)?.[1];

test("RF-18 il README ha la sezione a cui rimanda il messaggio della configurazione mancante", () => {
  assert.ok(titolo, "il messaggio deve nominare una sezione del README");
  assert.ok(sezione(titolo), `nel README manca la sezione «${titolo}»`);
});

test("RF-17 l'esempio di speccheck.json del README è una configurazione valida", () => {
  const esempio = sezione(titolo!)?.match(/```json\r?\n([\s\S]*?)```/)?.[1];
  assert.ok(esempio, "la sezione deve contenere l'esempio in un blocco json");
  assert.equal(analizzaConfigurazione(esempio).stato, "letta");
});

test("RF-17 le chiavi dei tipi di ingresso elencate nel README sono quelle che SpecCheck accetta", () => {
  const elencate = [...sezione(titolo!)!.matchAll(/^- `([^`]+)`:/gm)].map((voce) => voce[1] ?? "");
  const tipi = elencate.filter((chiave) => !["percorsi", "escludi"].includes(chiave));
  assert.deepEqual(tipi, [...TIPI_DI_INGRESSO]);
});

test("RF-17 i file letti in ogni ingresso, come li descrive il README, sono quelli che cerca SpecCheck", async () => {
  const testo = sezione(titolo!)!;
  for (const frase of ["solo i file `.md`", "solo i file `.ts`", "`changes/archive/`", "cominciano con «.»"]) {
    assert.ok(testo.includes(frase), `il README deve dire: ${frase}`);
  }
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-readme-"));
  try {
    const file = [
      "casi-d-uso/UC1.md",
      "casi-d-uso/note.txt",
      "openspec/specs/prestiti/spec.md",
      "openspec/changes/attivo/proposal.md",
      "openspec/changes/archive/vecchio/proposal.md",
      "openspec/changes/.bozza/proposal.md",
      "src/a.ts",
      "src/b.js",
    ];
    for (const f of file) {
      mkdirSync(path.join(radice, path.dirname(f)), { recursive: true });
      writeFileSync(path.join(radice, f), "x");
    }
    const vuoto = { escludi: [] };
    const trovati = await cercaIngressi(radice, {
      casiDUso: { percorsi: ["casi-d-uso"], ...vuoto },
      openspec: { percorsi: ["openspec"], ...vuoto },
      codice: { percorsi: ["src"], ...vuoto },
    });
    assert.deepEqual(trovati.casiDUso, ["casi-d-uso/UC1.md"]);
    assert.deepEqual(trovati.specifiche, ["openspec/specs/prestiti/spec.md"]);
    assert.deepEqual(trovati.change.map((c) => c.nome), ["attivo"]);
    assert.deepEqual(trovati.codice, ["src/a.ts"]);
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
});

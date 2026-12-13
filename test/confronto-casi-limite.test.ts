import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { concludiConfronto, leggiPerConfronto, preparaConfronto, type LetturaPronta } from "../src/confronto.ts";

// Casi limite della Verifica di un change (decisione 04) su una copia del progetto cinema: un caso d'uso della
// proposta senza testo nei file dei casi d'uso, un requisito collegato senza scenari.
const CINEMA = fileURLToPath(new URL("../esempi/progetto-cinema", import.meta.url));
const CHANGE = "gestione-biglietteria";
const SPEC = path.join("openspec", "changes", CHANGE, "specs", "biglietteria", "spec.md");

async function copiaCinema(modifica: (cartella: string) => Promise<void>): Promise<{ cartella: string; lettura: LetturaPronta }> {
  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-"));
  await cp(CINEMA, cartella, { recursive: true });
  await modifica(cartella);
  const lettura = await leggiPerConfronto(cartella, CHANGE);
  assert.equal(lettura.stato, "pronta");
  return { cartella, lettura };
}

// Citazione presa da proposal.md, che ogni richiesta del progetto cinema contiene (docs#215, punto 11).
const CITAZIONE = "riducendo le code alle casse fisiche del cinema";

const giudizio = (casoDUso: string, elementi: readonly string[]) => ({
  casoDUso,
  elementi: elementi.map((elemento) => ({ elemento, esito: "coerente", motivazione: "motivazione", citazioni: [CITAZIONE] })),
  nonRiportati: [],
});

test("RF-42, RF-151: un caso d'uso della proposta senza testo nei file dei casi d'uso non si giudica e nel rapporto ha il solo identificativo", async () => {
  const { cartella, lettura } = await copiaCinema(async (c) => {
    const file = (await readdir(path.join(c, "casi-d-uso"))).find((f) => f.startsWith("UC3"));
    assert.ok(file, "il progetto cinema ha il file di UC3");
    await rm(path.join(c, "casi-d-uso", file));
  });
  try {
    const uc3 = lettura.richieste.find((r) => r.casoDUso === "UC3");
    assert.ok(uc3, "UC3 resta tra i casi d'uso cercati dalla proposta");
    assert.equal(uc3.testo, undefined);
    assert.deepEqual(
      lettura.richieste.filter((r) => r.testo !== undefined).map((r) => r.casoDUso),
      ["UC1", "UC2"],
    );

    const materiale = preparaConfronto(lettura);
    assert.match(materiale, /Per ognuno dei 2 casi d'uso da giudicare/);
    assert.match(materiale, /^## UC3\n\nNessun file dei casi d'uso ha il testo di questo caso d'uso: non si giudica\.$/m);

    const risposta = lettura.richieste
      .filter((r) => r.testo !== undefined)
      .map((r) => giudizio(r.casoDUso, r.elementi.map((e) => e.nome)));
    const { rapporto, nonTrovati } = concludiConfronto(lettura, risposta);
    assert.deepEqual(nonTrovati, []);
    assert.match(rapporto, /^### UC3: [^\n]+\n\nNessun file dei casi d'uso ha il testo di questo caso d'uso: non è stato giudicato\.$/m);
    assert.match(rapporto, /Non procedere con l'implementazione\.\n$/);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
});

test("RF-51: un requisito collegato senza scenari dà un elemento con nome e testo, senza la riga degli scenari", async () => {
  const { cartella, lettura } = await copiaCinema(async (c) => {
    const spec = path.join(c, SPEC);
    const testo = await readFile(spec, "utf8");
    // toglie gli scenari di RF-2, fino al requisito successivo
    const senzaScenari = testo.replace(/(### Requirement: RF-2 [^\n]*\n[\s\S]*?)\n#### Scenario:[\s\S]*?(?=\n### Requirement:)/, "$1");
    assert.notEqual(senzaScenari, testo, "la spec del progetto cinema ha gli scenari di RF-2");
    await writeFile(spec, senzaScenari);
  });
  try {
    const elementi = lettura.richieste.flatMap((r) => r.elementi);
    const rf2 = elementi.find((e) => e.nome === "RF-2");
    assert.ok(rf2, "RF-2 resta collegato al suo caso d'uso");
    assert.match(rf2.testo, /^RF-2 Consultazione di proiezioni e poltrone\n\n\S/);
    assert.doesNotMatch(rf2.testo, /Scenari:/);
    const rf3 = elementi.find((e) => e.nome === "RF-3");
    assert.match(rf3?.testo ?? "", /\n\nScenari: /, "gli altri requisiti tengono gli scenari");
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
});

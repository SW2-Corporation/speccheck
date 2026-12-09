import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { changeInesistente } from "../src/change-inesistente.ts";
import { leggiIngressi, type LettoreCasiDUso } from "../src/ingressi.ts";

const CONFIGURAZIONE = JSON.stringify({
  casiDUso: { percorsi: ["casi-d-uso"] },
  openspec: { percorsi: ["openspec"] },
  codice: { percorsi: ["src"] },
});

/** Lettore dei casi d'uso vuoto: qui contano solo i change letti. */
const nessunCasoDUso: LettoreCasiDUso = () => ({ casiNeiDiagrammi: [], sezioniDiTesto: [], errori: [] });

/** Change completo, con `proposal.md` e `design.md`. */
const change = (nome: string, cartella = `openspec/changes/${nome}`): Record<string, string> => ({
  [`${cartella}/proposal.md`]: `# ${nome}\n`,
  [`${cartella}/design.md`]: "# Progettazione\n",
});

/** Change letti dalla Lettura degli ingressi in un progetto temporaneo con i file dati. */
async function changeLetti(file: Record<string, string>) {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-change-inesistente-"));
  try {
    const tutti = { "speccheck.json": CONFIGURAZIONE, ...file };
    for (const [relativo, testo] of Object.entries(tutti)) {
      mkdirSync(path.join(radice, path.dirname(relativo)), { recursive: true });
      writeFileSync(path.join(radice, relativo), testo);
    }
    const esito = await leggiIngressi(radice, nessunCasoDUso);
    assert.equal(esito.stato, "letti");
    return esito.stato === "letti" ? esito.ingressi.change : assert.fail("lettura non riuscita");
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
}

test("RF-148: con i change letti dal disco l'elenco ha l'ordine della lettura, non della creazione", async () => {
  const letti = await changeLetti({ ...change("zeta"), ...change("alfa") });
  assert.equal(changeInesistente("alfa", letti), undefined);
  assert.equal(changeInesistente("zeta", letti), undefined);
  assert.equal(
    changeInesistente("gestione-cassa", letti),
    "Il change gestione-cassa non esiste tra quelli letti. Change letti: alfa, zeta.",
  );
});

test("RF-148: un change archiviato non è tra quelli letti, quindi si indica come inesistente", async () => {
  const letti = await changeLetti({
    ...change("attivo"),
    ...change("2026-01-01-vecchio", "openspec/changes/archive/2026-01-01-vecchio"),
  });
  assert.equal(
    changeInesistente("2026-01-01-vecchio", letti),
    "Il change 2026-01-01-vecchio non esiste tra quelli letti. Change letti: attivo.",
  );
});

test("RF-148: senza la cartella openspec nessun change è letto e l'elenco dice nessuno", async () => {
  const letti = await changeLetti({});
  assert.equal(
    changeInesistente("attivo", letti),
    "Il change attivo non esiste tra quelli letti. Change letti: nessuno.",
  );
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { controllaScrittura, rispostaScrittura } from "../src/blocco-scritture.ts";
import { registraVerifica, type Verifica } from "../src/verifiche.ts";

// Casi limite del blocco delle scritture (RV-36), decisione 04 «Comando e blocco»: solo test, il codice non cambia.

const CODICE = { percorsi: ["src", "test"], escludi: ["src/generato"] };
const RADICE = join(tmpdir(), "progetto-blocco-casi-limite");
const BLOCCATI = ["svuota-lista"];

function scrittura(...risorse: string[]) {
  return { azione: "edit", risorse };
}

function verificaAlta(change: string, data: string): Verifica {
  return {
    data,
    tipo: "change",
    ambito: change,
    esiti: [{ id: "UC1", esito: "non coperto", motivazione: "giudizio di prova" }],
    discrepanze: [{ tipo: "caso d'uso non trovato nella proposta", gravita: "alta", descrizione: "UC1" }],
    avvisi: [],
  };
}

test("RV-36 il messaggio elenca solo i file del codice di una richiesta con più file", () => {
  const richiesta = scrittura("openspec/changes/svuota-lista/design.md", "src/lista.ts", "test/lista.test.ts");
  const messaggio = rispostaScrittura(richiesta, BLOCCATI, CODICE, RADICE)?.message ?? "";
  assert.match(messaggio, /la scrittura di src\/lista\.ts, test\/lista\.test\.ts: /);
  assert.doesNotMatch(messaggio, /openspec\/changes/);
});

test("RV-36 una richiesta senza file non è toccata", () => {
  assert.equal(rispostaScrittura(scrittura(), BLOCCATI, CODICE, RADICE), undefined);
});

test("RV-36 i percorsi relativi scritti in altro modo valgono come il percorso normale", () => {
  for (const risorsa of ["./src/lista.ts", "src/../src/lista.ts", "src\\lista.ts"]) {
    const messaggio = rispostaScrittura(scrittura(risorsa), BLOCCATI, CODICE, RADICE)?.message ?? "";
    assert.match(messaggio, /la scrittura di src\/lista\.ts: /, risorsa);
  }
});

test("RV-36 i percorsi relativi che escono dalla radice e la radice stessa non sono bloccati", () => {
  for (const risorsa of ["..", "src/../..", "src/../../altro/src/lista.ts", RADICE]) {
    assert.equal(rispostaScrittura(scrittura(risorsa), BLOCCATI, CODICE, RADICE), undefined, risorsa);
  }
});

/** Progetto su disco con un change aperto verificato con una discrepanza alta. */
async function progettoBloccato(configurazione: string): Promise<string> {
  const radice = await mkdtemp(join(tmpdir(), "speccheck-blocco-limiti-"));
  await writeFile(join(radice, "speccheck.json"), configurazione);
  for (const cartella of ["casi-d-uso", "src", "openspec/changes/svuota-lista"]) {
    await mkdir(join(radice, cartella), { recursive: true });
  }
  await writeFile(join(radice, "openspec/changes/svuota-lista/proposal.md"), "# Proposta\n");
  await writeFile(join(radice, "src/lista.ts"), "export {};\n");
  await registraVerifica(radice, verificaAlta("svuota-lista", "2026-12-10T08:00:00Z"));
  return radice;
}

const CONFIGURAZIONE_VALIDA = JSON.stringify({
  casiDUso: { percorsi: ["casi-d-uso"] },
  openspec: { percorsi: ["openspec"] },
  codice: { percorsi: ["src"] },
});

test("RV-36 sul progetto un'azione diversa da edit non è bloccata anche con un change bloccato", async () => {
  const radice = await progettoBloccato(CONFIGURAZIONE_VALIDA);
  try {
    assert.equal((await controllaScrittura(radice, scrittura("src/lista.ts")))?.effect, "deny", "con edit il blocco c'è");
    for (const azione of ["read", "bash"]) {
      assert.equal(await controllaScrittura(radice, { azione, risorse: ["src/lista.ts"] }), undefined, azione);
    }
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
});

test("RV-36 con speccheck.json non valido non si blocca niente", async () => {
  const radice = await progettoBloccato("{ non è JSON");
  try {
    assert.equal(await controllaScrittura(radice, scrittura("src/lista.ts")), undefined);
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
});

// Con il codice uguale a tutto il progetto `appartiene` accetta ogni percorso: restano solo i controlli della radice.
const TUTTO = { percorsi: ["."], escludi: [] };

test("RV-36 con il codice uguale a tutto il progetto i percorsi relativi che escono dalla radice non sono bloccati", () => {
  for (const risorsa of ["..", "../altro/src/lista.ts", "src/../../altro/lista.ts"]) {
    assert.equal(rispostaScrittura(scrittura(risorsa), BLOCCATI, TUTTO, RADICE), undefined, risorsa);
  }
  assert.match(rispostaScrittura(scrittura("lista.ts"), BLOCCATI, TUTTO, RADICE)?.message ?? "", /la scrittura di lista\.ts: /);
});

test("RV-36 con il codice uguale a tutto il progetto vale solo un percorso assoluto dentro la radice", () => {
  const fuori = join(tmpdir(), "altro-progetto", "lista.ts");
  assert.equal(rispostaScrittura(scrittura(fuori), BLOCCATI, TUTTO, RADICE), undefined);
  const dentro = join(RADICE, "src", "lista.ts");
  assert.match(rispostaScrittura(scrittura(dentro), BLOCCATI, TUTTO, RADICE)?.message ?? "", /la scrittura di src\/lista\.ts: /);
});

test("RV-36 su Windows un percorso su un'altra unità non è bloccato", { skip: process.platform !== "win32" }, () => {
  const unita = RADICE.slice(0, 1).toUpperCase() === "Z" ? "Y" : "Z";
  assert.equal(rispostaScrittura(scrittura(join(`${unita}:/`, "altro", "lista.ts")), BLOCCATI, TUTTO, RADICE), undefined);
});

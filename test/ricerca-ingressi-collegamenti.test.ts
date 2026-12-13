// Collegamenti simbolici negli ingressi, come chiede la decisione 04: un file collegato si legge solo se il file vero
// sta dentro il progetto, una cartella collegata non si segue; quelli che non si leggono sono errori di lettura (RF-30).

import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Configurazione } from "../src/configurazione.ts";
import { leggiIngressi } from "../src/ingressi.ts";
import { cercaIngressi } from "../src/ricerca-ingressi.ts";

const CONFIGURAZIONE: Configurazione = {
  casiDUso: { percorsi: ["casi-d-uso"], escludi: [] },
  openspec: { percorsi: ["openspec"], escludi: [] },
  codice: { percorsi: ["src"], escludi: [] },
};

const SPECIFICA = [
  "## Requirements",
  "",
  "### Requirement: REQ-1 Prestito di un libro",
  "Il sistema SHALL registrare il prestito di un libro disponibile.",
  "Casi d'uso: UC1",
  "",
  "#### Scenario: Libro disponibile",
  "- **WHEN** lo studente chiede un libro disponibile",
  "- **THEN** il prestito è registrato",
  "",
].join("\n");

const CARTELLA = "collegamento simbolico a una cartella: non si segue, come in OpenSpec 2.1.1";
const FUORI = "collegamento simbolico a un file fuori dal progetto: non si legge";
const ROTTO = "collegamento simbolico che non porta a un file: non si legge";

interface Prova {
  readonly radice: string;
  readonly fuori: string;
  /** Crea `percorso` (relativo alla radice) collegato a `bersaglio`, assoluto; `false` se il sistema non lo permette. */
  readonly collega: (bersaglio: string, percorso: string) => boolean;
}

/** Progetto temporaneo con i file dati, più una cartella fuori dal progetto; cancella tutto dopo la prova. */
async function conProgetto(
  t: TestContext,
  file: Readonly<Record<string, string>>,
  prova: (p: Prova) => Promise<void>,
): Promise<void> {
  const base = mkdtempSync(path.join(tmpdir(), "speccheck-collegamenti-"));
  const radice = path.join(base, "progetto");
  const fuori = path.join(base, "fuori");
  mkdirSync(fuori, { recursive: true });
  writeFileSync(path.join(fuori, "spec.md"), SPECIFICA);
  try {
    for (const [f, testo] of Object.entries(file)) {
      mkdirSync(path.join(radice, path.dirname(f)), { recursive: true });
      writeFileSync(path.join(radice, f), testo);
    }
    let permesso = true;
    const collega = (bersaglio: string, percorso: string): boolean => {
      const pieno = path.join(radice, percorso);
      mkdirSync(path.dirname(pieno), { recursive: true });
      const cartella = bersaglio.endsWith(path.sep) || !path.extname(bersaglio);
      try {
        // su Windows le cartelle si collegano con una giunzione, che non chiede permessi speciali
        symlinkSync(bersaglio, pieno, cartella ? (process.platform === "win32" ? "junction" : "dir") : "file");
      } catch (errore) {
        if ((errore as NodeJS.ErrnoException).code !== "EPERM") throw errore;
        permesso = false;
      }
      return permesso;
    };
    await prova({ radice, fuori, collega });
    if (!permesso) t.skip("il sistema non permette di creare collegamenti simbolici");
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

test("decisione 04: un file collegato dentro il progetto si legge come gli altri", async (t) => {
  await conProgetto(t, { "altrove/catalogo.md": SPECIFICA }, async ({ radice, collega }) => {
    if (!collega(path.join(radice, "altrove", "catalogo.md"), "openspec/specs/catalogo/spec.md")) return;
    const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(trovati.specifiche, ["openspec/specs/catalogo/spec.md"]);
    assert.deepEqual(trovati.errori, []);
  });
});

test("decisione 04: un file collegato fuori dal progetto non si legge ed è un errore di lettura", async (t) => {
  await conProgetto(t, {}, async ({ radice, fuori, collega }) => {
    if (!collega(path.join(fuori, "spec.md"), "openspec/specs/catalogo/spec.md")) return;
    if (!collega(path.join(fuori, "spec.md"), "casi-d-uso/UC1-prestito.md")) return;
    const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(trovati.specifiche, []);
    assert.deepEqual(trovati.casiDUso, []);
    assert.deepEqual(trovati.errori, [
      { file: "casi-d-uso/UC1-prestito.md", riga: 1, motivo: FUORI },
      { file: "openspec/specs/catalogo/spec.md", riga: 1, motivo: FUORI },
    ]);
  });
});

test("decisione 04: una cartella collegata non si segue, anche se forma un ciclo, ed è un errore di lettura", async (t) => {
  const file = { "copie/prestiti/spec.md": SPECIFICA, "casi-d-uso/UC1-prestito.md": "# UC1 Prestito" };
  await conProgetto(t, file, async ({ radice, collega }) => {
    if (!collega(path.join(radice, "copie", "prestiti"), "openspec/specs/prestiti")) return;
    if (!collega(path.join(radice, "casi-d-uso"), "casi-d-uso/ciclo")) return;
    const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(trovati.specifiche, []);
    assert.deepEqual(trovati.casiDUso, ["casi-d-uso/UC1-prestito.md"]);
    assert.deepEqual(trovati.errori, [
      { file: "casi-d-uso/ciclo", riga: 1, motivo: CARTELLA },
      { file: "openspec/specs/prestiti", riga: 1, motivo: CARTELLA },
    ]);
  });
});

test("decisione 04: un collegamento rotto è un errore di lettura", async (t) => {
  await conProgetto(t, {}, async ({ radice, collega }) => {
    if (!collega(path.join(radice, "non-esiste.ts"), "src/prestiti.ts")) return;
    const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(trovati.codice, []);
    assert.deepEqual(trovati.errori, [{ file: "src/prestiti.ts", riga: 1, motivo: ROTTO }]);
  });
});

test("decisione 04: i collegamenti a file che la ricerca non leggerebbe comunque non danno errori", async (t) => {
  await conProgetto(t, { "copie/vecchio/proposal.md": "# Vecchio" }, async ({ radice, fuori, collega }) => {
    const collegati = [
      collega(path.join(fuori, "spec.md"), "casi-d-uso/diagramma.png"),
      collega(path.join(fuori, "spec.md"), "src/note.md"),
      collega(path.join(radice, "copie", "vecchio"), "openspec/changes/archive/2026-11-30-vecchio"),
      collega(path.join(radice, "copie", "vecchio"), "openspec/changes/.bozza"),
      collega(path.join(fuori, "spec.md"), "openspec/changes/prestiti/tasks.md"),
      collega(path.join(radice, "copie", "vecchio"), "openspec/altro"),
    ];
    if (collegati.includes(false)) return;
    assert.deepEqual((await cercaIngressi(radice, CONFIGURAZIONE)).errori, []);
  });
});

// `changes/archive` è una cartella che OpenSpec 2.1.1 non legge (decisione 01): anche come collegamento, o con un
// collegamento rotto sciolto dentro, non dà errori; un file sciolto in `archive/` ha la forma di un file di un change
test("decisione 04: la cartella archive collegata e un collegamento rotto dentro archive non danno errori", async (t) => {
  await conProgetto(t, { "copie/vecchio/proposal.md": "# Vecchio" }, async ({ radice, collega }) => {
    if (!collega(path.join(radice, "copie", "vecchio"), "openspec/changes/archive")) return;
    assert.deepEqual((await cercaIngressi(radice, CONFIGURAZIONE)).errori, []);
  });
  await conProgetto(t, {}, async ({ radice, collega }) => {
    const rotti = [
      collega(path.join(radice, "non-esiste.md"), "openspec/changes/archive/proposal.md"),
      collega(path.join(radice, "non-esiste.md"), "openspec/changes/prestiti/proposal.md"),
    ];
    if (rotti.includes(false)) return;
    // controllo: lo stesso collegamento rotto in un change non archiviato resta un errore
    const errori = (await cercaIngressi(radice, CONFIGURAZIONE)).errori;
    assert.deepEqual(errori, [{ file: "openspec/changes/prestiti/proposal.md", riga: 1, motivo: ROTTO }]);
  });
});

test("decisione 04: la lettura degli ingressi riporta il collegamento che non si legge tra gli errori (RF-30)", async (t) => {
  const configurazione = JSON.stringify({
    casiDUso: { percorsi: ["casi-d-uso"] },
    openspec: { percorsi: ["openspec"] },
    codice: { percorsi: ["src"] },
  });
  const file = { "speccheck.json": configurazione, "casi-d-uso/UC1-prestito.md": "# UC1 Prestito", "src/a.ts": "" };
  await conProgetto(t, file, async ({ radice, fuori, collega }) => {
    if (!collega(path.join(fuori, "spec.md"), "openspec/specs/catalogo/spec.md")) return;
    const esito = await leggiIngressi(radice, () => ({ casiNeiDiagrammi: [], sezioniDiTesto: [], errori: [] }));
    assert.equal(esito.stato, "letti");
    if (esito.stato !== "letti") return;
    assert.deepEqual(esito.ingressi.requisiti, []);
    assert.deepEqual(esito.ingressi.errori, [{ file: "openspec/specs/catalogo/spec.md", riga: 1, motivo: FUORI }]);
  });
});

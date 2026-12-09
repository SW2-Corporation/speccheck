import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Configurazione } from "../src/configurazione.ts";
import { cercaIngressi } from "../src/ricerca-ingressi.ts";

const CONFIGURAZIONE: Configurazione = {
  casiDUso: { percorsi: ["casi-d-uso"], escludi: [] },
  openspec: { percorsi: ["openspec"], escludi: [] },
  codice: { percorsi: ["src", "test"], escludi: ["src/generato"] },
};

/** Crea un progetto temporaneo con i file dati (contenuto irrilevante) e lo cancella dopo la prova. */
async function conProgetto(file: readonly string[], prova: (radice: string) => Promise<void>): Promise<void> {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-ricerca-"));
  try {
    for (const f of file) {
      mkdirSync(path.join(radice, path.dirname(f)), { recursive: true });
      writeFileSync(path.join(radice, f), "x");
    }
    await prova(radice);
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
}

const COMPLETO = [
  "casi-d-uso/UC1-prestito.md",
  "casi-d-uso/area/UC2-restituzione.md",
  "casi-d-uso/diagramma.png",
  "openspec/config.yaml",
  "openspec/project.md",
  "openspec/specs/prestiti/spec.md",
  "openspec/specs/utenti/spec.md",
  "openspec/specs/utenti/note.md",
  "openspec/changes/aggiungi-restituzione/proposal.md",
  "openspec/changes/aggiungi-restituzione/design.md",
  "openspec/changes/aggiungi-restituzione/tasks.md",
  "openspec/changes/aggiungi-restituzione/specs/prestiti/spec.md",
  "openspec/changes/archive/2026-11-30-vecchio/proposal.md",
  "openspec/changes/archive/2026-11-30-vecchio/design.md",
  "src/prestiti.ts",
  "src/generato/tipi.ts",
  "src/leggimi.md",
  "test/prestiti.test.ts",
];

test("RF-17 cerca i .md dei casi d'uso, le specifiche e i change di OpenSpec tranne archive, i .ts del codice senza gli esclusi", async () => {
  await conProgetto(COMPLETO, async (radice) => {
    assert.deepEqual(await cercaIngressi(radice, CONFIGURAZIONE), {
      casiDUso: ["casi-d-uso/UC1-prestito.md", "casi-d-uso/area/UC2-restituzione.md"],
      specifiche: ["openspec/specs/prestiti/spec.md", "openspec/specs/utenti/spec.md"],
      change: [
        {
          nome: "aggiungi-restituzione",
          proposal: "openspec/changes/aggiungi-restituzione/proposal.md",
          design: "openspec/changes/aggiungi-restituzione/design.md",
          specifiche: ["openspec/changes/aggiungi-restituzione/specs/prestiti/spec.md"],
        },
      ],
      codice: ["src/prestiti.ts", "test/prestiti.test.ts"],
      mancanti: [],
    });
  });
});

test("RQ-1 percorsi relativi alla radice con / e in ordine di percorso, uguali a ogni ricerca", async () => {
  const disordinati = [
    "openspec/changes/zeta/proposal.md",
    "openspec/changes/zeta/design.md",
    "openspec/changes/alfa/specs/b/spec.md",
    "openspec/changes/alfa/specs/a/spec.md",
    "openspec/changes/alfa/proposal.md",
    "openspec/changes/alfa/design.md",
    "casi-d-uso/UC3.md",
    "casi-d-uso/UC1.md",
    "src/z.ts",
    "src/a.ts",
  ];
  await conProgetto(disordinati, async (radice) => {
    const prima = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(await cercaIngressi(radice, CONFIGURAZIONE), prima);
    assert.deepEqual(prima.casiDUso, ["casi-d-uso/UC1.md", "casi-d-uso/UC3.md"]);
    assert.deepEqual(prima.codice, ["src/a.ts", "src/z.ts"]);
    assert.deepEqual(
      prima.change.map((c) => c.nome),
      ["alfa", "zeta"],
    );
    assert.deepEqual(prima.change[0]?.specifiche, [
      "openspec/changes/alfa/specs/a/spec.md",
      "openspec/changes/alfa/specs/b/spec.md",
    ]);
    for (const f of [...prima.casiDUso, ...prima.codice]) assert.ok(!f.includes("\\"), f);
  });
});

test("RF-29 un tipo di ingresso senza file è un ingresso mancante e la ricerca prosegue con gli altri tipi", async () => {
  await conProgetto(["casi-d-uso/UC1.md", "src/leggimi.md"], async (radice) => {
    const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(trovati.casiDUso, ["casi-d-uso/UC1.md"]);
    assert.deepEqual(trovati.mancanti, [{ tipo: "openspec" }, { tipo: "codice" }]);
  });
  await conProgetto([], async (radice) => {
    assert.deepEqual((await cercaIngressi(radice, CONFIGURAZIONE)).mancanti, [
      { tipo: "casiDUso" },
      { tipo: "openspec" },
      { tipo: "codice" },
    ]);
  });
});

test("RF-29 un change senza proposal.md o senza design.md dà un ingresso mancante con il file", async () => {
  const file = [
    "casi-d-uso/UC1.md",
    "src/a.ts",
    "openspec/changes/solo-design/design.md",
    "openspec/changes/solo-specifiche/specs/prestiti/spec.md",
    "openspec/changes/solo-proposta/proposal.md",
  ];
  await conProgetto(file, async (radice) => {
    const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(trovati.change, [
      { nome: "solo-design", design: "openspec/changes/solo-design/design.md", specifiche: [] },
      { nome: "solo-proposta", proposal: "openspec/changes/solo-proposta/proposal.md", specifiche: [] },
      { nome: "solo-specifiche", specifiche: ["openspec/changes/solo-specifiche/specs/prestiti/spec.md"] },
    ]);
    assert.deepEqual(trovati.mancanti, [
      { tipo: "openspec", file: "openspec/changes/solo-design/proposal.md" },
      { tipo: "openspec", file: "openspec/changes/solo-proposta/design.md" },
      { tipo: "openspec", file: "openspec/changes/solo-specifiche/proposal.md" },
      { tipo: "openspec", file: "openspec/changes/solo-specifiche/design.md" },
    ]);
  });
});

test("RF-17 la cartella di OpenSpec può stare in una sottocartella o nella radice, e i suoi esclusi non si leggono", async () => {
  const file = ["docs/openspec/specs/prestiti/spec.md", "docs/openspec/specs/bozza/spec.md", "casi-d-uso/UC1.md", "src/a.ts"];
  await conProgetto(file, async (radice) => {
    const configurazione: Configurazione = {
      ...CONFIGURAZIONE,
      openspec: { percorsi: ["docs/openspec"], escludi: ["docs/openspec/specs/bozza"] },
    };
    const trovati = await cercaIngressi(radice, configurazione);
    assert.deepEqual(trovati.specifiche, ["docs/openspec/specs/prestiti/spec.md"]);
    assert.deepEqual(trovati.mancanti, []);
  });
  await conProgetto(["specs/prestiti/spec.md", "changes/nuovo/proposal.md", "changes/nuovo/design.md"], async (radice) => {
    const configurazione: Configurazione = {
      casiDUso: { percorsi: ["casi-d-uso"], escludi: [] },
      openspec: { percorsi: ["."], escludi: [] },
      codice: { percorsi: ["src"], escludi: [] },
    };
    const trovati = await cercaIngressi(radice, configurazione);
    assert.deepEqual(trovati.specifiche, ["specs/prestiti/spec.md"]);
    assert.deepEqual(trovati.change, [
      { nome: "nuovo", proposal: "changes/nuovo/proposal.md", design: "changes/nuovo/design.md", specifiche: [] },
    ]);
  });
});

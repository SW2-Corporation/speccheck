import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Configurazione } from "../src/configurazione.ts";
import { confronta } from "../src/casi-d-uso.ts";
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
      errori: [],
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

test("RF-17 un percorso che non esiste non dà file né errori, un percorso che è un file dà quel file", async () => {
  await conProgetto(["casi-d-uso/UC1.md", "casi-d-uso/UC2.md", "src/a.ts"], async (radice) => {
    const configurazione: Configurazione = {
      casiDUso: { percorsi: ["casi-d-uso/UC2.md", "non-esiste"], escludi: [] },
      openspec: { percorsi: ["openspec"], escludi: [] },
      codice: { percorsi: ["src/a.ts"], escludi: [] },
    };
    const trovati = await cercaIngressi(radice, configurazione);
    assert.deepEqual(trovati.casiDUso, ["casi-d-uso/UC2.md"]);
    assert.deepEqual(trovati.codice, ["src/a.ts"]);
    assert.deepEqual(trovati.mancanti, [{ tipo: "openspec" }]);
  });
});

test("RF-29 con una radice del progetto che non esiste ogni tipo di ingresso è mancante, senza file né errori", async () => {
  const radice = path.join(tmpdir(), `speccheck-ricerca-senza-radice-${process.pid}`);
  rmSync(radice, { recursive: true, force: true });
  const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
  assert.deepEqual(trovati.casiDUso, []);
  assert.deepEqual(trovati.codice, []);
  assert.deepEqual(trovati.errori, []);
  assert.deepEqual(trovati.mancanti, [{ tipo: "casiDUso" }, { tipo: "openspec" }, { tipo: "codice" }]);
});

test("RQ-1 un file raggiunto da due percorsi sovrapposti compare una volta sola", async () => {
  await conProgetto(["casi-d-uso/UC1.md", "src/a.ts", "src/interno/b.ts"], async (radice) => {
    const configurazione: Configurazione = {
      ...CONFIGURAZIONE,
      codice: { percorsi: ["src/interno", "src", "src/interno/b.ts"], escludi: [] },
    };
    assert.deepEqual((await cercaIngressi(radice, configurazione)).codice, ["src/a.ts", "src/interno/b.ts"]);
  });
});

test("RF-17 si esclude un singolo file, e un escluso non toglie le cartelle che cominciano con lo stesso nome", async () => {
  await conProgetto(["casi-d-uso/UC1.md", "src/a.ts", "src/b.ts", "src/gen/c.ts", "src/generato/d.ts"], async (radice) => {
    const configurazione: Configurazione = {
      ...CONFIGURAZIONE,
      codice: { percorsi: ["src"], escludi: ["src/b.ts", "src/gen"] },
    };
    assert.deepEqual((await cercaIngressi(radice, configurazione)).codice, ["src/a.ts", "src/generato/d.ts"]);
  });
});

test("RF-17 di OpenSpec si leggono solo spec.md, proposal.md e design.md al loro livello", async () => {
  const file = [
    "casi-d-uso/UC1.md",
    "src/a.ts",
    "openspec/specs/prestiti/spec.md",
    "openspec/specs/prestiti/interno/spec.md",
    "openspec/specs/spec.md",
    "openspec/changes/nuovo/proposal.md",
    "openspec/changes/nuovo/design.md",
    "openspec/changes/nuovo/tasks.md",
    "openspec/changes/nuovo/note.md",
    "openspec/changes/nuovo/specs/prestiti/spec.md",
    "openspec/changes/nuovo/specs/prestiti/interno/spec.md",
    "openspec/changes/nuovo/interno/proposal.md",
  ];
  await conProgetto(file, async (radice) => {
    const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(trovati.specifiche, ["openspec/specs/prestiti/spec.md"]);
    assert.deepEqual(trovati.change, [
      {
        nome: "nuovo",
        proposal: "openspec/changes/nuovo/proposal.md",
        design: "openspec/changes/nuovo/design.md",
        specifiche: ["openspec/changes/nuovo/specs/prestiti/spec.md"],
      },
    ]);
    assert.deepEqual(trovati.mancanti, []);
  });
});

test("RQ-1 due cartelle di OpenSpec con un change dello stesso nome danno due change, in ordine di cartella", async () => {
  const file = [
    "casi-d-uso/UC1.md",
    "src/a.ts",
    "b/openspec/changes/nuovo/proposal.md",
    "b/openspec/changes/nuovo/design.md",
    "a/openspec/changes/nuovo/proposal.md",
  ];
  await conProgetto(file, async (radice) => {
    const configurazione: Configurazione = {
      ...CONFIGURAZIONE,
      openspec: { percorsi: ["b/openspec", "a/openspec"], escludi: [] },
    };
    const trovati = await cercaIngressi(radice, configurazione);
    assert.deepEqual(trovati.change, [
      { nome: "nuovo", proposal: "a/openspec/changes/nuovo/proposal.md", specifiche: [] },
      {
        nome: "nuovo",
        proposal: "b/openspec/changes/nuovo/proposal.md",
        design: "b/openspec/changes/nuovo/design.md",
        specifiche: [],
      },
    ]);
    assert.deepEqual(trovati.mancanti, [{ tipo: "openspec", file: "a/openspec/changes/nuovo/design.md" }]);
  });
});

test("RF-17 come OpenSpec 2.1.1, change e capacità in cartelle che cominciano con «.» non si leggono", async () => {
  const file = [
    "casi-d-uso/UC1.md",
    "src/a.ts",
    "openspec/specs/prestiti/spec.md",
    "openspec/specs/.bozza/spec.md",
    "openspec/changes/nuovo/proposal.md",
    "openspec/changes/nuovo/design.md",
    "openspec/changes/nuovo/specs/prestiti/spec.md",
    "openspec/changes/nuovo/specs/.prova/spec.md",
    "openspec/changes/.nascosto/proposal.md",
    "openspec/changes/.nascosto/specs/prestiti/spec.md",
  ];
  await conProgetto(file, async (radice) => {
    const trovati = await cercaIngressi(radice, CONFIGURAZIONE);
    assert.deepEqual(trovati.specifiche, ["openspec/specs/prestiti/spec.md"]);
    assert.deepEqual(trovati.change, [
      {
        nome: "nuovo",
        proposal: "openspec/changes/nuovo/proposal.md",
        design: "openspec/changes/nuovo/design.md",
        specifiche: ["openspec/changes/nuovo/specs/prestiti/spec.md"],
      },
    ]);
    assert.deepEqual(trovati.mancanti, []);
  });
});

test("RQ-1: confronta ordina i testi per codice dei caratteri, come sort() e senza la lingua del sistema", () => {
  const testi = ["b", "UC10", "é", "a", "z", "B", "UC1", "UC2"];
  assert.deepEqual([...testi].sort(confronta), ["B", "UC1", "UC10", "UC2", "a", "b", "z", "é"]);
  assert.deepEqual([...testi].sort(confronta), [...testi].sort());
  assert.equal(confronta("UC1", "UC1"), 0);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { leggiIngressi, type CasiDUsoLetti, type LettoreCasiDUso } from "../src/ingressi.ts";
import type { Documento } from "../src/specifiche.ts";

// su Windows e per root i permessi dei file non impediscono di leggerli: i tre test sui file illeggibili si saltano
const SENZA_PERMESSI =
  process.platform === "win32" || process.getuid?.() === 0 ? "i permessi dei file non bloccano la lettura" : false;

const CONFIGURAZIONE = JSON.stringify({
  casiDUso: { percorsi: ["casi-d-uso"] },
  openspec: { percorsi: ["openspec"] },
  codice: { percorsi: ["src"] },
});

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

const DELTA = [
  "## ADDED Requirements",
  "",
  "### Requirement: REQ-2 Restituzione di un libro",
  "Il sistema SHALL registrare la restituzione di un libro.",
  "Casi d'uso: UC9",
  "",
  "#### Scenario: Restituzione",
  "- **WHEN** lo studente restituisce il libro",
  "- **THEN** il libro torna disponibile",
  "",
].join("\n");

const PROGETTO: Record<string, string> = {
  "speccheck.json": CONFIGURAZIONE,
  "casi-d-uso/UC1-prestito.md": "# UC1 Prestito\n",
  "casi-d-uso/altri/UC2-ricerca.md": "# UC2 Ricerca\n",
  "openspec/specs/prestiti/spec.md": SPECIFICA,
  "openspec/changes/restituzione/proposal.md": "# Restituzione\n\n## Casi d'uso\n\n### UC1 Prestito\n",
  "openspec/changes/restituzione/design.md": "# Progettazione\n",
  "openspec/changes/restituzione/specs/prestiti/spec.md": DELTA,
  "openspec/changes/archive/2026-01-01-vecchio/proposal.md": "# Vecchio\n",
  "src/prestiti.ts": "export {};\n",
};

/** Crea un progetto temporaneo con i file dati e lo cancella dopo la prova. */
async function conProgetto(file: Record<string, string>, prova: (radice: string) => Promise<void>): Promise<void> {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-ingressi-"));
  try {
    for (const [relativo, testo] of Object.entries(file)) {
      mkdirSync(path.join(radice, path.dirname(relativo)), { recursive: true });
      writeFileSync(path.join(radice, relativo), testo);
    }
    await prova(radice);
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
}

/** Lettore dei casi d'uso finto: ogni file dichiara il caso d'uso del suo nome, nel diagramma e nel testo. */
function lettore(ricevuti: Documento[][] = [], errori: CasiDUsoLetti["errori"] = []): LettoreCasiDUso {
  return (documenti) => {
    ricevuti.push([...documenti]);
    const occorrenze = documenti.map((d) => ({ id: path.posix.basename(d.file).split("-")[0]!, file: d.file, riga: 1 }));
    return { casiNeiDiagrammi: occorrenze, sezioniDiTesto: occorrenze, errori };
  };
}

async function letti(radice: string, leggi: LettoreCasiDUso = lettore()) {
  const esito = await leggiIngressi(radice, leggi);
  assert.equal(esito.stato, "letti");
  return esito.stato === "letti" ? esito.ingressi : assert.fail("lettura non riuscita");
}

test("RF-18 senza speccheck.json la lettura si ferma e non chiama i lettori", async () => {
  const ricevuti: Documento[][] = [];
  await conProgetto({ "casi-d-uso/UC1-prestito.md": "# UC1\n" }, async (radice) => {
    const esito = await leggiIngressi(radice, lettore(ricevuti));
    assert.equal(esito.stato, "mancante");
    assert.deepEqual(ricevuti, []);
  });
});

test("RF-17 con una configurazione non valida la lettura si ferma con gli errori", async () => {
  await conProgetto({ "speccheck.json": "{ non è JSON" }, async (radice) => {
    const esito = await leggiIngressi(radice, lettore());
    assert.equal(esito.stato, "non valida");
    assert.ok(esito.stato === "non valida" && esito.errori.length > 0);
  });
});

test("RF-17 legge speccheck.json e i documenti salvati in UTF-8 con BOM come quelli senza", async () => {
  const bom = String.fromCharCode(0xfeff);
  const conBom = Object.fromEntries(Object.entries(PROGETTO).map(([file, testo]) => [file, bom + testo]));
  const ricevuti: Documento[][] = [];
  await conProgetto(PROGETTO, async (radiceSenza) => {
    const attesi = await letti(radiceSenza);
    await conProgetto(conBom, async (radice) => {
      assert.deepEqual(await letti(radice, lettore(ricevuti)), attesi);
    });
  });
  assert.ok(ricevuti.flat().length > 0);
  assert.ok(ricevuti.flat().every((d) => !d.testo.startsWith(bom)));
});

test("RF-26 legge i requisiti delle specifiche principali e delle delta dei change, con file relativi alla radice", async () => {
  await conProgetto(PROGETTO, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(ingressi.configurazione.openspec.percorsi, ["openspec"]);
    assert.deepEqual(
      ingressi.requisiti.map((r) => [r.id, r.capacita, r.change ?? null, r.file, r.riga]),
      [
        ["REQ-1", "prestiti", null, "openspec/specs/prestiti/spec.md", 3],
        ["REQ-2", "prestiti", "restituzione", "openspec/changes/restituzione/specs/prestiti/spec.md", 3],
      ],
    );
  });
});

test("RF-129 legge proposal.md e design.md dei change non archiviati, con i casi d'uso della proposta", async () => {
  await conProgetto(PROGETTO, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(
      ingressi.change.map((c) => [c.change, c.proposal?.file, c.design?.file, c.casiUso]),
      [["restituzione", "openspec/changes/restituzione/proposal.md", "openspec/changes/restituzione/design.md", ["UC1"]]],
    );
    assert.equal(ingressi.change[0]!.design?.testo, "# Progettazione\n");
  });
});

test("RF-24 RQ-1 UC4.1 il lettore dei casi d'uso riceve testo e percorso di ogni file .md, in ordine di percorso", async () => {
  const ricevuti: Documento[][] = [];
  await conProgetto(PROGETTO, async (radice) => {
    const ingressi = await letti(radice, lettore(ricevuti));
    assert.deepEqual(ricevuti, [
      [
        { file: "casi-d-uso/UC1-prestito.md", testo: "# UC1 Prestito\n" },
        { file: "casi-d-uso/altri/UC2-ricerca.md", testo: "# UC2 Ricerca\n" },
      ],
    ]);
    assert.deepEqual(ingressi.casiDUso.casiNeiDiagrammi.map((c) => c.id), ["UC1", "UC2"]);
  });
});

test("RF-29 riporta gli ingressi mancanti e RF-146 legge un change senza design.md con il solo proposal.md", async () => {
  const progetto = { ...PROGETTO };
  delete progetto["openspec/changes/restituzione/design.md"];
  delete progetto["src/prestiti.ts"];
  await conProgetto(progetto, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(ingressi.mancanti, [
      { tipo: "openspec", file: "openspec/changes/restituzione/design.md" },
      { tipo: "codice" },
    ]);
    assert.deepEqual(
      ingressi.change.map((c) => [c.change, c.proposal?.file, "design" in c, c.casiUso]),
      [["restituzione", "openspec/changes/restituzione/proposal.md", false, ["UC1"]]],
    );
    assert.deepEqual(ingressi.requisiti.map((r) => r.id), ["REQ-1", "REQ-2"], "le specifiche delta del change si leggono");
  });
});

test("RF-146 un change senza proposal.md si legge con il solo design.md, senza casi d'uso né avviso RF-132", async () => {
  const progetto = { ...PROGETTO };
  delete progetto["openspec/changes/restituzione/proposal.md"];
  await conProgetto(progetto, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(ingressi.mancanti, [{ tipo: "openspec", file: "openspec/changes/restituzione/proposal.md" }]);
    assert.deepEqual(
      ingressi.change.map((c) => [c.change, "proposal" in c, c.design?.file, c.casiUso]),
      [["restituzione", false, "openspec/changes/restituzione/design.md", []]],
    );
    assert.deepEqual(ingressi.avvisi, []);
  });
});

test("RF-29 un change con le sole specifiche delta non si legge come change", async () => {
  const progetto = { ...PROGETTO };
  delete progetto["openspec/changes/restituzione/proposal.md"];
  delete progetto["openspec/changes/restituzione/design.md"];
  await conProgetto(progetto, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(ingressi.change, []);
    assert.deepEqual(ingressi.requisiti.map((r) => r.id), ["REQ-1", "REQ-2"], "le specifiche delta del change si leggono");
  });
});

test("RF-30 gli errori dei lettori sono errori di lettura in ordine di file e riga, e la lettura prosegue", async () => {
  const progetto = {
    ...PROGETTO,
    "openspec/specs/cataloghi/spec.md": "## Requirements\n\n### Requirement: senza identificativo\nTesto.\n",
  };
  const erroreCasi = { file: "casi-d-uso/UC1-prestito.md", riga: 4, motivo: "riga del diagramma non valida" };
  await conProgetto(progetto, async (radice) => {
    const ingressi = await letti(radice, lettore([], [erroreCasi]));
    assert.deepEqual(
      ingressi.errori.map((e) => [e.file, e.riga]),
      [
        ["casi-d-uso/UC1-prestito.md", 4],
        ["openspec/specs/cataloghi/spec.md", 3],
      ],
    );
    assert.deepEqual(ingressi.requisiti.map((r) => r.id), ["REQ-1", "REQ-2"]);
  });
});

test(
  "RF-30 un file che non si legge è un errore di lettura e la lettura prosegue",
  { skip: SENZA_PERMESSI },
  async () => {
    await conProgetto(PROGETTO, async (radice) => {
      chmodSync(path.join(radice, "openspec/specs/prestiti/spec.md"), 0o000);
      const ingressi = await letti(radice);
      assert.deepEqual(ingressi.errori.map((e) => e.file), ["openspec/specs/prestiti/spec.md"]);
      assert.equal(ingressi.errori[0]!.motivo, "il file non si legge: permesso negato (EACCES)");
      assert.deepEqual(ingressi.requisiti.map((r) => r.id), ["REQ-2"]);
    });
  },
);

test("RQ-1 gli errori dello stesso file seguono l'ordine di riga e poi di motivo", async () => {
  const file = "casi-d-uso/UC1-prestito.md";
  const errori = [
    { file, riga: 5, motivo: "riga del diagramma non valida" },
    { file, riga: 5, motivo: "attore senza nome" },
    { file, riga: 2, motivo: "titolo non valido" },
  ];
  await conProgetto(PROGETTO, async (radice) => {
    const ingressi = await letti(radice, lettore([], errori));
    assert.deepEqual(
      ingressi.errori.map((e) => [e.riga, e.motivo]),
      [
        [2, "titolo non valido"],
        [5, "attore senza nome"],
        [5, "riga del diagramma non valida"],
      ],
    );
  });
});

test(
  "RF-30 un proposal.md che non si legge è un errore di lettura e il change si legge con design.md, senza casi d'uso",
  { skip: SENZA_PERMESSI },
  async () => {
    await conProgetto(PROGETTO, async (radice) => {
      chmodSync(path.join(radice, "openspec/changes/restituzione/proposal.md"), 0o000);
      const ingressi = await letti(radice);
      assert.deepEqual(ingressi.errori.map((e) => e.file), ["openspec/changes/restituzione/proposal.md"]);
      assert.equal(ingressi.errori[0]!.motivo, "il file non si legge: permesso negato (EACCES)");
      const [change] = ingressi.change;
      assert.equal(ingressi.change.length, 1, "il change resta tra quelli letti (docs#215 punto 7)");
      assert.deepEqual(change!.nonLetti, ["proposal.md"]);
      assert.equal(change!.proposal, undefined);
      assert.equal(change!.design?.file, "openspec/changes/restituzione/design.md");
      assert.deepEqual(change!.casiUso, [], "senza proposal.md non ci sono casi d'uso da cercare");
      assert.deepEqual(ingressi.avvisi, [], "niente avviso «change senza casi d'uso» (RF-132)");
      assert.ok(!ingressi.mancanti.some((m) => m.file?.endsWith("proposal.md")), "non è un ingresso mancante");
      assert.deepEqual(ingressi.requisiti.map((r) => r.id), ["REQ-1", "REQ-2"], "le specifiche delta del change si leggono");
    });
  },
);

test(
  "RF-30 un design.md che non si legge è un errore di lettura e il change si legge con proposal.md",
  { skip: SENZA_PERMESSI },
  async () => {
    await conProgetto(PROGETTO, async (radice) => {
      chmodSync(path.join(radice, "openspec/changes/restituzione/design.md"), 0o000);
      const ingressi = await letti(radice);
      assert.deepEqual(ingressi.errori.map((e) => e.file), ["openspec/changes/restituzione/design.md"]);
      assert.equal(ingressi.errori[0]!.motivo, "il file non si legge: permesso negato (EACCES)");
      const [change] = ingressi.change;
      assert.equal(ingressi.change.length, 1, "il change resta tra quelli letti (docs#215 punto 7)");
      assert.deepEqual(change!.nonLetti, ["design.md"]);
      assert.equal(change!.design, undefined);
      assert.deepEqual(change!.casiUso, ["UC1"]);
      assert.ok(!ingressi.mancanti.some((m) => m.file?.endsWith("design.md")), "non è un ingresso mancante");
      assert.deepEqual(ingressi.requisiti.map((r) => r.id), ["REQ-1", "REQ-2"], "le specifiche delta del change si leggono");
    });
  },
);

test("RF-34 le discrepanze si calcolano dopo aver letto casi d'uso e specifiche", async () => {
  await conProgetto(PROGETTO, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(ingressi.discrepanze, [
      {
        tipo: "caso d'uso dichiarato inesistente",
        identificativi: ["REQ-2", "UC9"],
        posizioni: [{ file: "openspec/changes/restituzione/specs/prestiti/spec.md", riga: 3 }],
      },
    ]);
  });
});

test("RF-158 la lettura segnala un requisito modificato da due change non archiviati", async () => {
  const modifica = SPECIFICA.replace("## Requirements", "## MODIFIED Requirements");
  const progetto = {
    ...PROGETTO,
    "openspec/changes/restituzione/specs/prestiti/spec.md": [DELTA, modifica].join("\n"),
    "openspec/changes/prenotazione/proposal.md": PROGETTO["openspec/changes/restituzione/proposal.md"]!,
    "openspec/changes/prenotazione/design.md": PROGETTO["openspec/changes/restituzione/design.md"]!,
    "openspec/changes/prenotazione/specs/prestiti/spec.md": modifica,
  };
  await conProgetto(progetto, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(ingressi.errori, []);
    const [discrepanza, ...altre] = ingressi.discrepanze.filter((d) => d.tipo === "requisito in più change");
    assert.deepEqual(altre, []);
    assert.deepEqual(discrepanza!.identificativi, ["REQ-1", "prenotazione", "restituzione"]);
    assert.deepEqual(
      discrepanza!.posizioni.map((p) => p.file),
      ["openspec/changes/prenotazione/specs/prestiti/spec.md", "openspec/changes/restituzione/specs/prestiti/spec.md"],
    );
  });
});

test("RF-158 la lettura segnala un requisito rimosso da un change e modificato da un altro (decisione 05)", async () => {
  const rimozione = [
    "## REMOVED Requirements",
    "",
    "### Requirement: REQ-1 Prestito di un libro",
    "**Reason**: il prestito passa a un altro sistema",
    "**Migration**: nessuna",
    "",
  ].join("\n");
  const progetto = {
    ...PROGETTO,
    "openspec/changes/restituzione/specs/prestiti/spec.md": [DELTA, rimozione].join("\n"),
    "openspec/changes/prenotazione/proposal.md": PROGETTO["openspec/changes/restituzione/proposal.md"]!,
    "openspec/changes/prenotazione/design.md": PROGETTO["openspec/changes/restituzione/design.md"]!,
    "openspec/changes/prenotazione/specs/prestiti/spec.md": SPECIFICA.replace("## Requirements", "## MODIFIED Requirements"),
  };
  await conProgetto(progetto, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(ingressi.errori, []);
    const [discrepanza, ...altre] = ingressi.discrepanze.filter((d) => d.tipo === "requisito in più change");
    assert.deepEqual(altre, []);
    assert.deepEqual(discrepanza!.identificativi, ["REQ-1", "prenotazione", "restituzione"]);
    assert.deepEqual(
      discrepanza!.posizioni.map((p) => `${p.file}:${p.riga}`),
      ["openspec/changes/prenotazione/specs/prestiti/spec.md:3", "openspec/changes/restituzione/specs/prestiti/spec.md:13"],
    );
  });
});

test("RF-34 non si calcola se i casi d'uso sono un ingresso mancante: resta solo l'avviso", async () => {
  const progetto = { ...PROGETTO };
  delete progetto["casi-d-uso/UC1-prestito.md"];
  delete progetto["casi-d-uso/altri/UC2-ricerca.md"];
  await conProgetto(progetto, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(ingressi.mancanti, [{ tipo: "casiDUso" }]);
    assert.deepEqual(ingressi.discrepanze, []);
  });
});

test("RF-34 si calcola come sempre se solo alcuni file dei casi d'uso hanno errori di lettura", async () => {
  const errore = { file: "casi-d-uso/UC1-prestito.md", riga: 2, motivo: "riga del diagramma non valida" };
  await conProgetto(PROGETTO, async (radice) => {
    const ingressi = await letti(radice, lettore([], [errore]));
    assert.deepEqual(ingressi.mancanti, []);
    assert.deepEqual(ingressi.discrepanze.map((d) => [d.tipo, d.identificativi]), [
      ["caso d'uso dichiarato inesistente", ["REQ-2", "UC9"]],
    ]);
  });
});

test("RF-132 un change senza la sezione dei casi d'uso dà un avviso", async () => {
  const progetto = { ...PROGETTO, "openspec/changes/restituzione/proposal.md": "# Restituzione\n" };
  await conProgetto(progetto, async (radice) => {
    const ingressi = await letti(radice);
    assert.deepEqual(ingressi.avvisi, [{ change: "restituzione", motivo: "change senza casi d'uso" }]);
    assert.deepEqual(ingressi.change.map((c) => c.casiUso), [[]]);
  });
});

test("RQ-1 gli stessi file danno lo stesso risultato", async () => {
  await conProgetto(PROGETTO, async (radice) => {
    assert.deepEqual(await letti(radice), await letti(radice));
  });
});

test("decisione 04 (UC4.1): i lettori non usano il disco, solo la lettura degli ingressi lo legge", () => {
  for (const lettoreDiFile of ["specifiche.ts", "discrepanze.ts"]) {
    const sorgente = readFileSync(new URL(`../src/${lettoreDiFile}`, import.meta.url), "utf8");
    assert.doesNotMatch(sorgente, /from "node:fs/, `${lettoreDiFile} non importa node:fs`);
  }
});

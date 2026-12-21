import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { leggiIngressi } from "../src/ingressi.ts";
import { calcolaRequisitiInVigore } from "../src/requisiti-in-vigore.ts";
import type { Requisito, RequisitoRimossoORinominato } from "../src/specifiche.ts";

// Requisiti in vigore della decisione 05 (RF-130, RF-169): calcolo puro e lettura degli ingressi.

function requisito(id: string, testo: string, change?: string, operazione: "aggiunto" | "modificato" = "aggiunto"): Requisito {
  return {
    id,
    nome: `Requisito ${id}`,
    testo,
    scenari: [],
    tipo: "funzionale",
    casiUso: [],
    capacita: "lista",
    ...(change === undefined ? {} : { change, operazione }),
    file: change === undefined ? "openspec/specs/lista/spec.md" : `openspec/changes/${change}/specs/lista/spec.md`,
    riga: 1,
  };
}

function altro(id: string, change: string, operazione: "rimosso" | "rinominato", nome?: string): RequisitoRimossoORinominato {
  return {
    id,
    operazione,
    ...(nome === undefined ? {} : { nome }),
    capacita: "lista",
    change,
    file: `openspec/changes/${change}/specs/lista/spec.md`,
    riga: 1,
  };
}

const testi = (elenco: readonly Requisito[]) => elenco.map((r) => `${r.id}: ${r.testo}`);
const nelChange = (vigore: ReturnType<typeof calcolaRequisitiInVigore>, nome: string) =>
  testi(vigore.change.find((c) => c.change === nome)?.requisiti ?? []);

test("RF-130 nel change e nel progetto valgono l'aggiunto e il modificato, non il rimosso", () => {
  const vigore = calcolaRequisitiInVigore(
    [
      requisito("REQ-2", "testo principale 2"),
      requisito("REQ-3", "testo principale 3"),
      requisito("REQ-4", "testo principale 4"),
      requisito("REQ-1", "testo aggiunto 1", "aggiorna", "aggiunto"),
      requisito("REQ-2", "testo modificato 2", "aggiorna", "modificato"),
    ],
    [altro("REQ-3", "aggiorna", "rimosso")],
    ["aggiorna"],
  );
  const atteso = ["REQ-2: testo modificato 2", "REQ-4: testo principale 4", "REQ-1: testo aggiunto 1"];
  assert.deepEqual(nelChange(vigore, "aggiorna"), atteso);
  assert.deepEqual(testi(vigore.progetto), atteso);
});

test("RF-169 nel progetto un requisito toccato da più change vale come nelle specifiche principali", () => {
  const vigore = calcolaRequisitiInVigore(
    [
      requisito("REQ-1", "testo principale 1"),
      requisito("REQ-1", "versione di a", "a", "modificato"),
      requisito("REQ-1", "versione di b", "b", "modificato"),
      requisito("REQ-9", "aggiunto da a", "a", "aggiunto"),
      requisito("REQ-9", "aggiunto da b", "b", "aggiunto"),
    ],
    [],
    ["a", "b"],
  );
  assert.deepEqual(testi(vigore.progetto), ["REQ-1: testo principale 1"]);
  // nel change valgono le sole modifiche di quel change
  assert.deepEqual(nelChange(vigore, "a"), ["REQ-1: versione di a", "REQ-9: aggiunto da a"]);
  assert.deepEqual(nelChange(vigore, "b"), ["REQ-1: versione di b", "REQ-9: aggiunto da b"]);
});

test("RF-169 un requisito rimosso da un change e modificato da un altro vale come nelle specifiche principali", () => {
  const vigore = calcolaRequisitiInVigore(
    [requisito("REQ-1", "testo principale"), requisito("REQ-1", "modificato da b", "b", "modificato")],
    [altro("REQ-1", "a", "rimosso")],
    ["a", "b"],
  );
  assert.deepEqual(testi(vigore.progetto), ["REQ-1: testo principale"]);
  assert.deepEqual(nelChange(vigore, "a"), []);
  assert.deepEqual(nelChange(vigore, "b"), ["REQ-1: modificato da b"]);
});

test("RF-130 un rinominato vale come modificato, con il nome di TO e il testo che aveva", () => {
  const vigore = calcolaRequisitiInVigore(
    [
      requisito("REQ-1", "testo principale 1"),
      requisito("REQ-2", "testo principale 2"),
      requisito("REQ-2", "testo modificato 2", "rinomina", "modificato"),
    ],
    [altro("REQ-1", "rinomina", "rinominato", "Nome nuovo"), altro("REQ-2", "rinomina", "rinominato", "Altro nome")],
    ["rinomina"],
  );
  const inVigore = vigore.progetto.map((r) => [r.id, r.nome, r.testo]);
  // il MODIFIED dello stesso change sostituisce il rinominato, con il suo nome e il suo testo
  assert.deepEqual(inVigore, [
    ["REQ-1", "Nome nuovo", "testo principale 1"],
    ["REQ-2", "Requisito REQ-2", "testo modificato 2"],
  ]);
});

test("RF-130 un change senza specifiche delta e un rinominato senza requisito di partenza non cambiano niente", () => {
  const vigore = calcolaRequisitiInVigore(
    [requisito("REQ-1", "testo principale 1"), requisito("REQ-1", "doppione nelle principali")],
    [altro("REQ-7", "rinomina", "rinominato", "Nome nuovo")],
    ["solo-proposta", "rinomina"],
  );
  assert.deepEqual(nelChange(vigore, "solo-proposta"), ["REQ-1: testo principale 1"]);
  assert.deepEqual(nelChange(vigore, "rinomina"), ["REQ-1: testo principale 1"]);
  assert.deepEqual(testi(vigore.progetto), ["REQ-1: testo principale 1"]);
  assert.deepEqual(calcolaRequisitiInVigore([], [], []), { progetto: [], change: [] });
});

const CONFIGURAZIONE = JSON.stringify({
  casiDUso: { percorsi: ["casi-d-uso"] },
  openspec: { percorsi: ["openspec"] },
  codice: { percorsi: ["src"] },
});

const blocco = (id: string, nome: string, testo: string) =>
  [`### Requirement: ${id} ${nome}`, `Il sistema SHALL ${testo}.`, "", "#### Scenario: Prova", "- **WHEN** si prova", "- **THEN** funziona", ""];

const PROGETTO: Record<string, string> = {
  "speccheck.json": CONFIGURAZIONE,
  "casi-d-uso/UC1-lista.md": "# UC1 Lista\n",
  "openspec/specs/lista/spec.md": [
    "## Requirements",
    "",
    ...blocco("REQ-1", "Aggiunta", "aggiungere un prodotto"),
    ...blocco("REQ-2", "Spunta", "segnare un prodotto"),
    ...blocco("REQ-3", "Svuotamento", "svuotare la lista"),
  ].join("\n"),
  "openspec/changes/aggiorna/proposal.md": "# Aggiorna\n",
  "openspec/changes/aggiorna/specs/lista/spec.md": [
    "## ADDED Requirements",
    "",
    ...blocco("REQ-4", "Condivisione", "condividere la lista"),
    "## MODIFIED Requirements",
    "",
    ...blocco("REQ-2", "Spunta", "barrare un prodotto acquistato"),
    "## REMOVED Requirements",
    "",
    "### Requirement: REQ-3 Svuotamento",
    "",
    "## RENAMED Requirements",
    "",
    "- FROM: `### Requirement: REQ-1 Aggiunta`",
    "- TO: `### Requirement: REQ-1 Aggiunta di un prodotto`",
    "",
  ].join("\n"),
  "openspec/changes/rivedi/proposal.md": "# Rivedi\n",
  "openspec/changes/rivedi/specs/lista/spec.md": ["## MODIFIED Requirements", "", ...blocco("REQ-2", "Spunta", "nascondere un prodotto acquistato")].join("\n"),
  "src/lista.ts": "export {};\n",
};

test("RF-130, RF-169 la lettura degli ingressi dà i requisiti in vigore nel progetto e in ogni change", async () => {
  const radice = mkdtempSync(path.join(tmpdir(), "speccheck-in-vigore-"));
  try {
    for (const [file, testo] of Object.entries(PROGETTO)) {
      mkdirSync(path.dirname(path.join(radice, file)), { recursive: true });
      writeFileSync(path.join(radice, file), testo);
    }
    const esito = await leggiIngressi(radice);
    assert.equal(esito.stato, "letti");
    if (esito.stato !== "letti") return;
    const { requisitiInVigore, rimossiORinominati, errori } = esito.ingressi;
    // il caso d'uso minimo non segue il modello: contano solo gli errori delle specifiche
    assert.deepEqual(errori.filter((e) => e.file.startsWith("openspec/")), []);
    assert.deepEqual(
      rimossiORinominati.map((r) => `${r.change} ${r.operazione} ${r.id}`),
      ["aggiorna rimosso REQ-3", "aggiorna rinominato REQ-1"],
    );
    const vista = (elenco: readonly Requisito[]) => elenco.map((r) => `${r.id} ${r.nome}: ${r.testo}`);
    // REQ-2 è toccato da due change: nel progetto vale la versione delle specifiche principali (RF-169)
    assert.deepEqual(vista(requisitiInVigore.progetto), [
      "REQ-1 Aggiunta di un prodotto: Il sistema SHALL aggiungere un prodotto.",
      "REQ-2 Spunta: Il sistema SHALL segnare un prodotto.",
      "REQ-4 Condivisione: Il sistema SHALL condividere la lista.",
    ]);
    assert.deepEqual(
      requisitiInVigore.change.map(({ change, requisiti }) => [change, vista(requisiti)]),
      [
        [
          "aggiorna",
          [
            "REQ-1 Aggiunta di un prodotto: Il sistema SHALL aggiungere un prodotto.",
            "REQ-2 Spunta: Il sistema SHALL barrare un prodotto acquistato.",
            "REQ-4 Condivisione: Il sistema SHALL condividere la lista.",
          ],
        ],
        [
          "rivedi",
          [
            "REQ-1 Aggiunta: Il sistema SHALL aggiungere un prodotto.",
            "REQ-2 Spunta: Il sistema SHALL nascondere un prodotto acquistato.",
            "REQ-3 Svuotamento: Il sistema SHALL svuotare la lista.",
          ],
        ],
      ],
    );
  } finally {
    rmSync(radice, { recursive: true, force: true });
  }
});

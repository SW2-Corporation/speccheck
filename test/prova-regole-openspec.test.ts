// Prova di speccheck#231 (decisione 06, «Regole di OpenSpec»): la libreria yaml 2.9.1 scrive le regole di SpecCheck
// in openspec/config.yaml in modo che OpenSpec 2.1.1 le passi all'agente, e lascia uguali regole e commenti del
// progetto. Solo una prova della libreria: il modulo del prodotto (src/regole-openspec.ts) arriva con la 06 accettata.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { isMap, isScalar, isSeq, parseDocument } from "yaml";

const RADICE = path.resolve(import.meta.dirname, "..");
const CLI = path.join(RADICE, "node_modules", "@fission-ai", "openspec", "bin", "openspec.js");
const PREFISSO = "[SpecCheck] ";

// Dove OpenSpec legge ogni elenco: le regole dei quattro documenti e la guida dell'applicazione.
const ELENCHI = {
  proposal: ["rules", "proposal"],
  specs: ["rules", "specs"],
  design: ["rules", "design"],
  tasks: ["rules", "tasks"],
  apply: ["operations", "apply", "guidance"],
} as const;
type Elenco = keyof typeof ELENCHI;
type Regole = Partial<Record<Elenco, readonly string[]>>;

/**
 * Nuovo testo di config.yaml con le regole di SpecCheck date: toglie da ogni elenco le voci con il prefisso, aggiunge
 * in coda le nuove, toglie elenchi e chiavi rimasti vuoti. Gli errori si scoprono prima di scrivere.
 */
function conRegole(testo: string, regole: Regole): string {
  const documento = parseDocument(testo);
  const errore = documento.errors[0];
  if (errore) throw new Error(`YAML non valido: ${errore.message}`);
  for (const chiave of [["rules"], ["operations"], ["operations", "apply"]]) {
    const nodo = documento.getIn(chiave, true);
    if (nodo !== undefined && !isMap(nodo)) throw new Error(`${chiave.join(".")} non è una mappa`);
  }
  for (const percorso of Object.values(ELENCHI)) {
    const nodo = documento.getIn(percorso, true);
    if (nodo !== undefined && !isSeq(nodo)) throw new Error(`${percorso.join(".")} non è un elenco`);
  }
  for (const [elenco, percorso] of Object.entries(ELENCHI) as [Elenco, readonly string[]][]) {
    const nodo = documento.getIn(percorso, true);
    const nuove = (regole[elenco] ?? []).map((regola) => PREFISSO + regola);
    if (isSeq(nodo)) {
      nodo.items = nodo.items.filter((voce) => !(isScalar(voce) && String(voce.value).startsWith(PREFISSO)));
      for (const regola of nuove) nodo.add(regola);
      if (nodo.items.length === 0) documento.deleteIn(percorso);
    } else if (nuove.length > 0) {
      documento.setIn(percorso, documento.createNode(nuove));
    }
  }
  for (const chiave of [["operations", "apply"], ["operations"], ["rules"]]) {
    const nodo = documento.getIn(chiave, true);
    if (isMap(nodo) && nodo.items.length === 0) documento.deleteIn(chiave);
  }
  return documento.toString();
}

/** Scrive config.yaml solo se il nuovo testo si calcola: con un errore il file resta com'era. */
function scriviRegole(config: string, regole: Regole): void {
  writeFileSync(config, conRegole(readFileSync(config, "utf8"), regole));
}

function openspec(cartella: string, ...argomenti: string[]) {
  const esito = spawnSync(process.execPath, [CLI, ...argomenti], {
    cwd: cartella,
    encoding: "utf8",
    env: { ...process.env, DO_NOT_TRACK: "1", OPENSPEC_TELEMETRY: "0" },
  });
  assert.equal(esito.status, 0, `openspec ${argomenti.join(" ")}:\n${esito.stdout}\n${esito.stderr}`);
  return esito.stdout;
}

/** Progetto nuovo con `openspec init --tools none` e il change «prova», in una cartella temporanea. */
function conProgetto(prova: (cartella: string, config: string) => void): void {
  const cartella = mkdtempSync(path.join(os.tmpdir(), "speccheck-regole-"));
  try {
    openspec(cartella, "init", "--tools", "none");
    openspec(cartella, "new", "change", "prova");
    prova(cartella, path.join(cartella, "openspec", "config.yaml"));
  } finally {
    rmSync(cartella, { recursive: true, force: true });
  }
}

const REGOLE: Regole = {
  proposal: ["Scrivi la sezione \"## Casi d'uso\"."],
  specs: ["Il nome di ogni requisito comincia con il suo identificativo."],
  design: ["Per ogni decisione riporta alternative, motivazione e requisiti."],
  tasks: ["Ogni compito cita i requisiti che realizza."],
  apply: ["Prima di scrivere il codice verifica il change con la skill speccheck-confronto."],
};

test("prova di yaml 2.9.1: OpenSpec 2.1.1 passa le regole scritte nelle istruzioni dei documenti e dell'applicazione", () => {
  conProgetto((cartella, config) => {
    scriviRegole(config, REGOLE);
    for (const documento of ["proposal", "specs", "design", "tasks"] as const) {
      const istruzioni = JSON.parse(openspec(cartella, "instructions", documento, "--change", "prova", "--json"));
      assert.deepEqual(istruzioni.rules, REGOLE[documento]!.map((regola) => PREFISSO + regola), documento);
    }
    const applicazione = JSON.parse(openspec(cartella, "instructions", "apply", "--change", "prova", "--json"));
    assert.deepEqual(applicazione.operationGuidance, REGOLE.apply!.map((regola) => PREFISSO + regola));
  });
});

test("prova di yaml 2.9.1: regole e commenti del progetto restano dopo aggiunta, sostituzione e rimozione", () => {
  conProgetto((cartella, config) => {
    const delProgetto = [
      "# commento del progetto",
      "rules:",
      "  proposal:",
      "    - Regola del progetto # commento sulla regola",
      "operations:",
      "  archive:",
      "    guidance:",
      "      - Guida del progetto",
      "",
    ].join("\n");
    writeFileSync(config, readFileSync(config, "utf8") + delProgetto);
    const iniziale = readFileSync(config, "utf8");

    scriviRegole(config, REGOLE);
    const conAggiunte = readFileSync(config, "utf8");
    assert.match(conAggiunte, /# commento del progetto/);
    assert.match(conAggiunte, /Regola del progetto # commento sulla regola/);
    const proposta = JSON.parse(openspec(cartella, "instructions", "proposal", "--change", "prova", "--json"));
    assert.deepEqual(proposta.rules, ["Regola del progetto", PREFISSO + REGOLE.proposal![0]]);

    scriviRegole(config, { ...REGOLE, proposal: ["Regola nuova di SpecCheck."] });
    const sostituita = JSON.parse(openspec(cartella, "instructions", "proposal", "--change", "prova", "--json"));
    assert.deepEqual(sostituita.rules, ["Regola del progetto", `${PREFISSO}Regola nuova di SpecCheck.`]);

    scriviRegole(config, {});
    assert.equal(readFileSync(config, "utf8"), iniziale, "senza regole di SpecCheck il file torna com'era");
    const applicazione = JSON.parse(openspec(cartella, "instructions", "apply", "--change", "prova", "--json"));
    assert.ok(!JSON.stringify(applicazione.operationGuidance ?? []).includes(PREFISSO));
  });
});

test("prova di yaml 2.9.1: YAML non valido, rules come elenco e rules.proposal come testo danno un errore e lasciano il file com'era", () => {
  conProgetto((_cartella, config) => {
    const base = readFileSync(config, "utf8");
    const casi: [string, RegExp][] = [
      ["rules:\n  proposal: [aperta\n", /YAML non valido.*line \d+, column \d+/s],
      ["rules:\n  - una regola\n", /rules non è una mappa/],
      ["rules:\n  proposal: un testo\n", /rules\.proposal non è un elenco/],
      ["operations:\n  apply: un testo\n", /operations\.apply non è una mappa/],
    ];
    for (const [aggiunta, errore] of casi) {
      writeFileSync(config, base + aggiunta);
      assert.throws(() => scriviRegole(config, REGOLE), errore, aggiunta);
      assert.equal(readFileSync(config, "utf8"), base + aggiunta, aggiunta);
    }
  });
});

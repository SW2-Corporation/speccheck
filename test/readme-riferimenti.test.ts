import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

// Il testo del README cita file e funzioni del repository: questi test controllano che esistano ancora.
const radice = new URL("../", import.meta.url);
const readme = readFileSync(new URL("README.md", radice), "utf8").replaceAll("\r\n", "\n");

// Cartelle che esistono solo nel repository di SpecCheck: un percorso che comincia così non è del progetto verificato.
const PERCORSO = /`((?:src|test|esempi|decisioni|modello-casi-d-uso)\/[^`]*)`/g;
// «`funzione` di `src/file.ts`»: la funzione è esportata da quel file.
const FUNZIONE = /`([A-Za-z_]\w*)` di `(src\/[^`]+\.ts)`/g;

/** Percorsi del repository citati nel testo, senza segnaposto (`<…>`) né caratteri jolly (`*`). */
function percorsiCitati(testo: string): string[] {
  return [...new Set([...testo.matchAll(PERCORSO)].map((m) => m[1] ?? ""))].filter((p) => !/[<>*]/.test(p));
}

/** Riferimenti «`funzione` di `file`» del testo, come coppie [funzione, file]. */
function funzioniCitate(testo: string): [string, string][] {
  return [...testo.matchAll(FUNZIONE)].map((m) => [m[1] ?? "", m[2] ?? ""]);
}

/** Problemi dei riferimenti del testo: percorsi che non esistono e funzioni che il loro file non esporta. */
function problemiDeiRiferimenti(testo: string): string[] {
  const problemi = percorsiCitati(testo)
    .filter((percorso) => !existsSync(new URL(percorso, radice)))
    .map((percorso) => `${percorso}: non esiste nel repository`);
  for (const [funzione, file] of funzioniCitate(testo)) {
    const url = new URL(file, radice);
    const esportata = new RegExp(`^export (?:async )?(?:function|const|class) ${funzione}(?![A-Za-z0-9_$])`, "m");
    if (!existsSync(url) || !esportata.test(readFileSync(url, "utf8"))) problemi.push(`${funzione}: non esportata da ${file}`);
  }
  return problemi;
}

test("ogni percorso del repository citato nel README esiste", () => {
  assert.ok(percorsiCitati(readme).length > 0, "il README non cita percorsi del repository: l'estrazione non funziona");
  assert.deepEqual(problemiDeiRiferimenti(readme).filter((p) => p.endsWith("non esiste nel repository")), []);
});

test("ogni funzione o classe citata nel README con il suo file è esportata da quel file", () => {
  assert.ok(funzioniCitate(readme).length > 0, "il README non cita funzioni con il loro file: l'estrazione non funziona");
  assert.deepEqual(problemiDeiRiferimenti(readme).filter((p) => p.includes("non esportata da")), []);
});

test("un percorso inesistente e una funzione non esportata sono problemi, segnaposto e caratteri jolly no", () => {
  const testo =
    "Vedi `src/sparito.ts`, `esempi/*/codice`, `test/<nome>.test.ts` e `leggiDiagramma` di `src/diagrammi-casi-d-uso.ts`, " +
    "poi `analizzaCasoDUso` di `src/casi-d-uso.ts` e `nonEsiste` di `src/nessuno.ts`; `.speccheck/verifiche/` è del progetto verificato.";
  assert.deepEqual(problemiDeiRiferimenti(testo), [
    "src/sparito.ts: non esiste nel repository",
    "src/nessuno.ts: non esiste nel repository",
    "analizzaCasoDUso: non esportata da src/casi-d-uso.ts",
    "nonEsiste: non esportata da src/nessuno.ts",
  ]);
});

test("una classe esportata citata nel README con il suo file non è un problema", () => {
  assert.deepEqual(problemiDeiRiferimenti("La memoria è `VerificaChange` di `src/verifica-confronto.ts`."), []);
});

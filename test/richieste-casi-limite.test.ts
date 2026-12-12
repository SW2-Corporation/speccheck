import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiRichiestaConfronto, leggiRichiestaRapporto, risolviCartellaProgetto } from "../src/richieste.ts";

// Casi limite della lettura dell'input degli strumenti del confronto: OpenCode passa un valore non tipizzato.

const RADICE = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

test("decisione 04: l'input che non è un oggetto si rifiuta: elenco, testo, numero", () => {
  for (const input of [[], ["change"], "gestione-biglietteria", 3, undefined]) {
    assert.throws(() => leggiRichiestaConfronto(input), /L'input deve essere un oggetto/, JSON.stringify(input));
    assert.throws(() => leggiRichiestaRapporto(input), /L'input deve essere un oggetto/, JSON.stringify(input));
  }
});

test("decisione 04: progetto vuoto, di soli spazi o non testo si rifiuta, invece di usare la cartella aperta", () => {
  for (const progetto of ["", "   ", 5, null, ["esempi"]]) {
    assert.throws(
      () => leggiRichiestaConfronto({ progetto, change: "gestione-biglietteria" }),
      /Il campo "progetto" deve essere un testo non vuoto/,
      JSON.stringify(progetto),
    );
  }
});

test("decisione 04: change di soli spazi si rifiuta; gli spazi intorno al nome si tolgono, quelli interni restano", () => {
  assert.throws(() => leggiRichiestaConfronto({ change: "   " }), /Il campo "change" deve essere un testo non vuoto/);
  assert.equal(leggiRichiestaConfronto({ change: "\t gestione biglietteria \n" }).change, "gestione biglietteria");
});

test("decisione 04: i campi in più dell'input si ignorano", () => {
  assert.deepEqual(leggiRichiestaConfronto({ change: "c", modello: "grande", giudizi: [] }), { progetto: ".", change: "c" });
});

test("decisione 04: nel rapporto il campo change resta obbligatorio anche con i giudizi", () => {
  assert.throws(() => leggiRichiestaRapporto({ giudizi: [] }), /Manca il campo "change"/);
});

test("decisione 04: i giudizi in un testo JSON si leggono qualunque sia il valore; la loro forma la controlla validaGiudizi", () => {
  assert.deepEqual(leggiRichiestaRapporto({ change: "c", giudizi: '{"casoDUso":"UC1"}' }).giudizi, { casoDUso: "UC1" });
  assert.equal(leggiRichiestaRapporto({ change: "c", giudizi: '"testo"' }).giudizi, "testo");
  assert.equal(leggiRichiestaRapporto({ change: "c", giudizi: null }).giudizi, null);
});

test("decisione 04: i giudizi come testo vuoto o JSON troncato si rifiutano con un messaggio chiaro", () => {
  for (const giudizi of ["", "   ", '[{"casoDUso":"UC1"']) {
    assert.throws(
      () => leggiRichiestaRapporto({ change: "c", giudizi }),
      /Il campo "giudizi" non è un elenco né un testo JSON valido/,
      JSON.stringify(giudizi),
    );
  }
});

test("decisione 04: una cartella che esce e rientra nel progetto si accetta; una che esce e basta no", () => {
  assert.equal(risolviCartellaProgetto(RADICE, "esempi/../src"), path.join(RADICE, "src"));
  assert.throws(() => risolviCartellaProgetto(RADICE, "esempi/../../altro"), /La cartella esempi\/\.\.\/\.\.\/altro è fuori da/);
});

test("decisione 04: un percorso assoluto si accetta solo dentro la cartella aperta", () => {
  assert.equal(risolviCartellaProgetto(RADICE, path.join(RADICE, "esempi")), path.join(RADICE, "esempi"));
  const fuori = path.join(path.dirname(RADICE), "altro-progetto");
  assert.throws(() => risolviCartellaProgetto(RADICE, fuori), /è fuori da/);
  assert.throws(() => risolviCartellaProgetto(RADICE, path.parse(RADICE).root), /è fuori da/);
});

test("decisione 04: la cartella aperta si confronta risolta: separatore finale e percorso relativo non cambiano l'esito", () => {
  assert.equal(risolviCartellaProgetto(RADICE + path.sep, "esempi"), path.join(RADICE, "esempi"));
  assert.equal(risolviCartellaProgetto(path.relative(process.cwd(), RADICE) || ".", "esempi"), path.join(RADICE, "esempi"));
  assert.throws(() => risolviCartellaProgetto(RADICE + path.sep, ".."), /è fuori da/);
});

test("decisione 04: su Windows un percorso su un'altra unità è fuori dal progetto", { skip: process.platform !== "win32" }, () => {
  const unita = RADICE.slice(0, 1).toUpperCase() === "Z" ? "Y:\\x" : "Z:\\x";
  assert.throws(() => risolviCartellaProgetto(RADICE, unita), /è fuori da/);
});

test("decisione 04: la cartella fuori dal progetto si rifiuta con il percorso indicato e con cosa scrivere al suo posto", () => {
  const motivo = (() => {
    try {
      risolviCartellaProgetto(RADICE, "../altro");
    } catch (errore) {
      return (errore as Error).message;
    }
    return "";
  })();
  assert.ok(motivo.startsWith("La cartella ../altro è fuori da "), motivo);
  assert.ok(motivo.includes(`${RADICE}, la cartella aperta in OpenCode`), motivo);
  assert.match(motivo, /nel campo "progetto" indica una cartella al suo interno con un percorso relativo/);
  assert.match(motivo, /oppure omettilo per usare la cartella aperta\.$/);
});

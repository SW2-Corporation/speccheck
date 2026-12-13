// I messaggi della lettura dell'input arrivano all'agente, che deve correggere la richiesta: oltre a che cosa non va
// dicono che cosa indicare, con le parole delle descrizioni dei campi del plugin.

import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiRichiestaConfronto, leggiRichiestaRapporto } from "../src/richieste.ts";

function messaggio(lettura: () => unknown): string {
  try {
    lettura();
  } catch (errore) {
    return (errore as Error).message;
  }
  assert.fail("la lettura doveva rifiutare l'input");
}

test("decisione 04: l'input che non è un oggetto si rifiuta dicendo quali campi aspettarsi, con un esempio", () => {
  for (const leggi of [leggiRichiestaConfronto, leggiRichiestaRapporto]) {
    const testo = messaggio(() => leggi(["gestione-biglietteria"]));
    assert.match(testo, /^L'input deve essere un oggetto/);
    assert.match(testo, /con i campi dello strumento, per esempio \{ "change": "gestione-biglietteria" \}/);
  }
});

test("decisione 04: senza il campo change il messaggio dice di indicare il nome del change di OpenSpec", () => {
  for (const testo of [messaggio(() => leggiRichiestaConfronto({})), messaggio(() => leggiRichiestaRapporto({ giudizi: [] }))]) {
    assert.match(testo, /^Manca il campo "change": indica il nome del change di OpenSpec/);
    assert.match(testo, /cioè della sua cartella in openspec\/changes\/ \(per esempio "gestione-biglietteria"\)$/);
  }
});

test("decisione 04: senza il campo giudizi il messaggio dice di indicare un giudizio per ogni caso d'uso da giudicare", () => {
  const testo = messaggio(() => leggiRichiestaRapporto({ change: "gestione-biglietteria" }));
  assert.equal(
    testo,
    "Manca il campo \"giudizi\": indica un giudizio per ogni caso d'uso da giudicare, come chiede la richiesta di " +
      "speccheck_prepara_confronto",
  );
});

test("decisione 04: i giudizi illeggibili si rifiutano dicendo di passare l'elenco o il suo testo JSON completo", () => {
  for (const giudizi of ["", "[{\"casoDUso\": \"UC1\""]) {
    const testo = messaggio(() => leggiRichiestaRapporto({ change: "gestione-biglietteria", giudizi }));
    assert.equal(
      testo,
      "Il campo \"giudizi\" non è un elenco né un testo JSON valido: passa l'elenco dei giudizi, oppure lo stesso elenco " +
        "scritto per intero come testo JSON",
    );
  }
});

test("decisione 04: con i messaggi nuovi gli stessi input si accettano e si rifiutano di prima", () => {
  assert.deepEqual(leggiRichiestaConfronto({ change: "gestione-biglietteria" }), { progetto: ".", change: "gestione-biglietteria" });
  assert.deepEqual(leggiRichiestaRapporto({ change: "c", giudizi: "[]" }), { progetto: ".", change: "c", giudizi: [] });
  assert.throws(() => leggiRichiestaConfronto({ change: "   " }), /^Error: Il campo "change" deve essere un testo non vuoto: indica /);
  assert.throws(() => leggiRichiestaConfronto({ progetto: "", change: "c" }), /^Error: Il campo "progetto" deve essere un testo non vuoto: /);
});

test("decisione 04: change vuoto o non testo si rifiuta dicendo di indicare il nome del change, come quando manca", () => {
  for (const leggi of [leggiRichiestaConfronto, leggiRichiestaRapporto]) {
    for (const change of ["", "   ", 5, null]) {
      assert.equal(
        messaggio(() => leggi({ change, giudizi: [] })),
        "Il campo \"change\" deve essere un testo non vuoto: indica il nome del change di OpenSpec, cioè della sua " +
          "cartella in openspec/changes/ (per esempio \"gestione-biglietteria\")",
        JSON.stringify(change),
      );
    }
  }
});

test("decisione 04: progetto vuoto o non testo si rifiuta dicendo di indicare una cartella relativa o di ometterlo", () => {
  for (const progetto of ["", "   ", 5, null, ["esempi"]]) {
    assert.equal(
      messaggio(() => leggiRichiestaConfronto({ progetto, change: "gestione-biglietteria" })),
      "Il campo \"progetto\" deve essere un testo non vuoto: indica una cartella con un percorso relativo dentro quella " +
        "aperta in OpenCode (per esempio \"esempi/progetto-cinema\"), oppure omettilo per usare la cartella aperta",
      JSON.stringify(progetto),
    );
  }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { leggiPerConfronto, preparaConfronto, type LetturaPronta } from "../src/confronto.ts";

// Testo dei casi d'uso nelle richieste di giudizio: viene dal lettore del testo, l'unico (docs#215, risposta del
// Progettista del 2026-12-11, «Lettore predefinito», punto 2), con i passi numerati e gli scenari alternativi.
const CINEMA = fileURLToPath(new URL("../esempi/progetto-cinema", import.meta.url));

/** Parte del materiale con il testo del caso d'uso dato, fino agli elementi collegati. */
function testoInviato(materiale: string, casoDUso: string): string {
  const inizio = materiale.indexOf(`\n## ${casoDUso} `);
  assert.ok(inizio >= 0, `manca ${casoDUso} nel materiale`);
  const testo = materiale.indexOf("### Testo del caso d'uso", inizio);
  return materiale.slice(testo, materiale.indexOf("### Elementi collegati", testo));
}

test("@req RF-25 @req RF-53 la richiesta manda voci, passi numerati, scenari alternativi, relazioni e termini, senza il diagramma", async () => {
  const lettura = await leggiPerConfronto(CINEMA, "gestione-biglietteria");
  assert.equal(lettura.stato, "pronta");
  const uc3 = testoInviato(preparaConfronto(lettura), "UC3");
  for (const parte of [
    "##### Descrizione\n\n- Attore principale: Spettatore.",
    "##### Scenario principale\n\n1. Lo Spettatore chiede di inserire un codice sconto.",
    "6. Il sistema comunica allo Spettatore il nuovo importo totale.",
    "##### Scenari alternativi\n\n- 4a. Se il codice sconto non è valido o è scaduto,",
    "##### Relazioni\n\n- Estende UC1 Acquistare un biglietto,",
    "##### Termini\n\n- **Spettatore**: Utente che acquista biglietti",
  ]) {
    assert.ok(uc3.includes(parte), `manca «${parte}» in:\n${uc3}`);
  }
  // il diagramma non si manda come testo: attori e relazioni arrivano a parte (RF-51)
  assert.doesNotMatch(uc3, /mermaid|usecase-beta|Diagramma/);
});

test("@req RF-25 @req RF-51 @req RF-53 decisione 04: il testo inviato non ha le sezioni vuote e la richiesta prende il nome dal titolo del testo", () => {
  const lettura: LetturaPronta = {
    stato: "pronta",
    change: "prova",
    richieste: [
      {
        casoDUso: "UC9",
        testo: {
          id: "UC9",
          nome: "Restituire un libro",
          file: "casi-d-uso/UC9.md",
          riga: 1,
          voci: [{ nome: "Attore principale", testo: "Utente." }],
          passi: [{ numero: 1, testo: "L'utente restituisce il libro." }],
          scenariAlternativi: [],
          scenariDiErrore: [],
          relazioni: "",
          termini: "- **Libro**: volume del catalogo.",
        },
        elementi: [{ nome: "proposal.md", testo: "Restituzione dei libri." }],
      },
    ],
    segnalazioni: { discrepanze: [], avvisi: [] },
  };
  const materiale = preparaConfronto(lettura);
  assert.match(materiale, /\n## UC9 Restituire un libro\n/);
  assert.equal(
    testoInviato(materiale, "UC9"),
    [
      "### Testo del caso d'uso (casi-d-uso/UC9.md)",
      "",
      "##### Descrizione",
      "",
      "- Attore principale: Utente.",
      "",
      "##### Scenario principale",
      "",
      "1. L'utente restituisce il libro.",
      "",
      "##### Termini",
      "",
      "- **Libro**: volume del catalogo.",
      "",
      "",
    ].join("\n"),
  );
});

test("@req RF-53 @req RV-11 la richiesta manda gli scenari di errore in una sezione propria, dopo gli alternativi", () => {
  const lettura: LetturaPronta = {
    stato: "pronta",
    change: "prova",
    richieste: [
      {
        casoDUso: "UC9",
        testo: {
          id: "UC9",
          nome: "Restituire un libro",
          file: "casi-d-uso/UC9.md",
          riga: 1,
          voci: [],
          passi: [{ numero: 1, testo: "L'utente restituisce il libro." }],
          scenariAlternativi: [{ id: "1a", testo: "Se il libro è in ritardo, il sistema registra la mora. Il caso d'uso riprende dal passo 1." }],
          scenariDiErrore: [{ id: "1b", testo: "Se il libro non è del catalogo, il caso d'uso termina senza restituzione." }],
          relazioni: "",
          termini: "",
        },
        elementi: [{ nome: "proposal.md", testo: "Restituzione dei libri." }],
      },
    ],
    segnalazioni: { discrepanze: [], avvisi: [] },
  };
  const materiale = preparaConfronto(lettura);
  const alternativi = materiale.indexOf("##### Scenari alternativi\n\n- 1a. Se il libro è in ritardo");
  const errore = materiale.indexOf("##### Scenari di errore\n\n- 1b. Se il libro non è del catalogo");
  assert.ok(alternativi >= 0 && errore > alternativi, materiale);
  assert.match(materiale, /gli scenari di errore \(per esempio "3b"\)/);
});

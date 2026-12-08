import { test } from "node:test";
import assert from "node:assert/strict";
import { NON_APPLICARE, riepilogoVerificaChange } from "../src/riepilogo-change.ts";
import type { Verifica } from "../src/verifiche.ts";

const VERIFICA: Verifica = {
  data: "2026-12-01T10:00:00.000Z",
  tipo: "change",
  ambito: "gestione-lista",
  esiti: [
    { id: "UC1", esito: "coperto", motivazione: "«Il sistema aggiunge il prodotto» in proposal.md" },
    { id: "UC2", esito: "incoerente", motivazione: "design.md toglie\nil prodotto acquistato" },
    { id: "UC3", esito: "non coperto", motivazione: "lo svuotamento non compare" },
  ],
  discrepanze: [
    { tipo: "comportamento diverso", gravita: "media", descrizione: "UC2" },
    { tipo: "caso d'uso non trovato nella proposta", gravita: "alta", descrizione: "UC3" },
  ],
  avvisi: ["change senza casi d'uso: condivisione"],
};

test("RF-151: il riepilogo mostra esiti con motivazioni, casi d'uso non trovati, discrepanze per gravità e avvisi", () => {
  assert.equal(
    riepilogoVerificaChange(VERIFICA),
    [
      "Verifica di un change: gestione-lista (2026-12-01T10:00:00.000Z)",
      "Casi d'uso per esito: coperto 1, non coperto 1, incoerente 1",
      "Discrepanze per gravità: alta 1, media 1",
      "Avvisi: 1",
      "- change senza casi d'uso: condivisione",
      "Esiti dei casi d'uso:",
      "- UC1 coperto: «Il sistema aggiunge il prodotto» in proposal.md",
      "- UC2 incoerente: design.md toglie il prodotto acquistato",
      "- UC3 non coperto: lo svuotamento non compare",
      "Casi d'uso non trovati nella proposta: UC3",
      "Discrepanze:",
      "- alta: caso d'uso non trovato nella proposta: UC3",
      "- media: comportamento diverso: UC2",
      NON_APPLICARE,
    ].join("\n"),
  );
});

test("RF-151: senza casi d'uso non trovati, discrepanze ed esiti il riepilogo lo dice", () => {
  const riepilogo = riepilogoVerificaChange({ ...VERIFICA, esiti: [], discrepanze: [], avvisi: [] });
  assert.match(riepilogo, /\nEsiti dei casi d'uso:\n- nessuno\n/);
  assert.match(riepilogo, /\nCasi d'uso non trovati nella proposta: nessuno\n/);
  assert.match(riepilogo, /\nDiscrepanze:\n- nessuna$/);
});

test("RF-152: con almeno una discrepanza alta il riepilogo indica di non applicare il change", () => {
  assert.ok(riepilogoVerificaChange(VERIFICA).endsWith(`\n${NON_APPLICARE}`));
  assert.equal(NON_APPLICARE, "Non applicare il change finché le discrepanze alte non sono risolte.");
});

test("RF-152: con sole discrepanze medie il riepilogo non indica di non applicare il change", () => {
  const soloMedie = riepilogoVerificaChange({ ...VERIFICA, discrepanze: [VERIFICA.discrepanze[0]!] });
  assert.ok(!soloMedie.includes(NON_APPLICARE));
  assert.match(soloMedie, /Casi d'uso non trovati nella proposta: nessuno/);
});

test("RF-151: il riepilogo di un change non vale per gli altri tipi di verifica", () => {
  assert.throws(() => riepilogoVerificaChange({ ...VERIFICA, tipo: "requisito" }), /non è la verifica di un change: requisito/);
});

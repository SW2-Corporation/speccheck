import { test } from "node:test";
import assert from "node:assert/strict";
import { changeInesistente } from "../src/change-inesistente.ts";
import type { IngressiLettiCompleti } from "../src/ingressi.ts";

/** Change letti come li dà la Lettura degli ingressi: qui contano solo i nomi. */
const letti = (...nomi: string[]): IngressiLettiCompleti["change"] =>
  nomi.map((change) => ({
    change,
    proposal: { file: `openspec/changes/${change}/proposal.md`, testo: "" },
    design: { file: `openspec/changes/${change}/design.md`, testo: "" },
    casiUso: [],
  }));

test("RF-148: un change non letto è indicato come inesistente, con l'elenco dei change letti nell'ordine", () => {
  assert.equal(
    changeInesistente("gestione-cassa", letti("gestione-lista", "condivisione")),
    "Il change gestione-cassa non esiste tra quelli letti. Change letti: gestione-lista, condivisione.",
  );
});

test("RF-148: senza change letti l'elenco dice nessuno", () => {
  assert.equal(
    changeInesistente("gestione-lista", letti()),
    "Il change gestione-lista non esiste tra quelli letti. Change letti: nessuno.",
  );
});

test("RF-148: un change letto non dà indicazioni, così la verifica prosegue", () => {
  assert.equal(changeInesistente("condivisione", letti("gestione-lista", "condivisione")), undefined);
});

test("RF-148: il nome si confronta così com'è, senza ignorare maiuscole o spazi", () => {
  assert.notEqual(changeInesistente("Gestione-Lista", letti("gestione-lista")), undefined);
  assert.notEqual(changeInesistente(" gestione-lista", letti("gestione-lista")), undefined);
});

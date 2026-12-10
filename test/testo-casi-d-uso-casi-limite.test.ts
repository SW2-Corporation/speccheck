import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiTesto } from "../src/testo-casi-d-uso.ts";

// Casi limite della lettura del testo dei casi d'uso (RF-24, RF-25; modello di speccheck#1): spazi in fondo alle righe,
// a capo scritti solo con CR, righe che cominciano con # senza spazio e righe rientrate delle sezioni lette come testo.
const righe = (...r: string[]) => r.join("\n");
const COMPLETO = [
  "# UC2 Autenticarsi",
  "",
  "## Descrizione",
  "",
  "- Attore principale: Utente.",
  "",
  "## Scenario principale",
  "",
  "1. L'Utente chiede di autenticarsi.",
  "",
  "## Scenari alternativi",
  "",
  "- **1a.** Se l'Utente annulla, il caso d'uso termina.",
  "",
  "## Termini",
  "",
  "- **Utente**: persona registrata nel sistema.",
];

test("@req RF-24 @req RF-25 spazi e tabulazioni in fondo alle righe non entrano in nomi, voci, passi e scenari", () => {
  const conSpazi = COMPLETO.map((r) => (r === "" ? r : `${r} \t `)).join("\n");
  const { testi, errori } = leggiTesto({ file: "f.md", testo: conSpazi });
  assert.deepEqual(errori, []);
  const [uc] = testi;
  assert.ok(uc);
  assert.equal(uc.nome, "Autenticarsi");
  assert.deepEqual(uc.voci, [{ nome: "Attore principale", testo: "Utente." }]);
  assert.deepEqual(uc.passi, [{ numero: 1, testo: "L'Utente chiede di autenticarsi." }]);
  assert.deepEqual(uc.scenariAlternativi, [{ id: "1a", testo: "Se l'Utente annulla, il caso d'uso termina." }]);
});

test("@req RF-24 @req RF-25 a capo scritti solo con CR: il file si legge come con LF, righe degli errori comprese", () => {
  const conRigaFuoriForma = [...COMPLETO.slice(0, 5), "riga fuori forma", ...COMPLETO.slice(5)];
  const conLf = leggiTesto({ file: "f.md", testo: righe(...conRigaFuoriForma) });
  const conCr = leggiTesto({ file: "f.md", testo: conRigaFuoriForma.join("\r") });
  assert.deepEqual(conCr, conLf);
  assert.equal(conCr.testi[0]?.passi.length, 1);
  assert.deepEqual(
    conCr.errori.map((e) => e.riga),
    [6],
  );
});

test("@req RF-24 una riga che comincia con # senza spazio non è il titolo: il titolo è il primo «# UCn Titolo»", () => {
  const { testi, errori } = leggiTesto({ file: "f.md", testo: righe("#bozza", ...COMPLETO) });
  assert.deepEqual(errori, []);
  assert.deepEqual([testi[0]?.id, testi[0]?.nome, testi[0]?.riga], ["UC2", "Autenticarsi", 2]);
});

test("@req RF-25 le righe rientrate di Relazioni e Termini si leggono senza spazi agli estremi", () => {
  const testo = righe(...COMPLETO.slice(0, -1), "  - **Utente**: persona registrata nel sistema.  ", "", "## Relazioni", "", "\t- Include UC3 Registrarsi, al passo 1.");
  const [uc] = leggiTesto({ file: "f.md", testo }).testi;
  assert.equal(uc?.termini, "- **Utente**: persona registrata nel sistema.");
  assert.equal(uc?.relazioni, "- Include UC3 Registrarsi, al passo 1.");
});

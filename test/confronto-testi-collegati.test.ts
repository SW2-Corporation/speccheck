import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiPerConfronto } from "../src/confronto.ts";

// RQ-14 (decisione 04, «Verifica di un change»): ogni richiesta di giudizio porta al modello solo i testi del caso
// d'uso giudicato; la regola vale per ogni richiesta, non per l'intero contesto dell'agente.
const RADICE = fileURLToPath(new URL("..", import.meta.url));
const CINEMA = path.join(RADICE, "esempi", "progetto-cinema");

test("RQ-14 ogni richiesta ha solo il testo del suo caso d'uso, le relazioni che lo riguardano e i requisiti che lo dichiarano", async () => {
  const lettura = await leggiPerConfronto(CINEMA, "gestione-biglietteria");
  assert.equal(lettura.stato, "pronta");
  if (lettura.stato !== "pronta") return;
  // requisiti della spec del change con la riga «Casi d'uso:» di ogni caso d'uso
  const requisiti: Record<string, string[]> = { UC1: ["RF-2", "RF-3", "RF-4"], UC2: ["RF-1"], UC3: [] };
  assert.deepEqual(lettura.richieste.map((r) => r.casoDUso), Object.keys(requisiti));
  for (const richiesta of lettura.richieste) {
    const uc = richiesta.casoDUso;
    assert.equal(richiesta.testo?.id, uc, `${uc}: il testo è quello del caso d'uso giudicato`);
    const relazioni = (richiesta.attoriERelazioni ?? "").split("\n").filter((r) => / da \S+ a \S+$/.test(r));
    assert.ok(relazioni.length > 0, `${uc}: ha almeno una relazione`);
    for (const r of relazioni) assert.ok(r.split(" ").includes(uc), `${uc}: relazione di un altro caso d'uso: ${r}`);
    assert.deepEqual(
      richiesta.elementi.map((e) => e.nome).filter((n) => /^R[FQVP]-\d+$/.test(n)),
      requisiti[uc],
      `${uc}: solo i requisiti del change che lo dichiarano`,
    );
  }
});

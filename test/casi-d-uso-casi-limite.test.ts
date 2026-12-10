import { test } from "node:test";
import assert from "node:assert/strict";
import { analizzaCasoDUso, leggiCasiDUso, ordinaCasiDUso, type CasoDUso } from "../src/casi-d-uso.ts";

// Casi limite del lettore minimo dei casi d'uso (src/casi-d-uso.ts): solo test, nessun cambio di comportamento.

function caso(testo: string, file: string): CasoDUso {
  const letto = analizzaCasoDUso(testo, file);
  assert.ok(letto, `${file} senza titolo`);
  return letto;
}

test("analizzaCasoDUso toglie spazi e tabulazioni in fondo al titolo e normalizza gli a capo del vecchio Mac", () => {
  const letto = caso("\r# UC4 Annullare un acquisto \t\r\r## Descrizione\r\rTesto.\r", "UC4.md");
  assert.equal(letto.id, "UC4");
  assert.equal(letto.titolo, "Annullare un acquisto");
  assert.equal(letto.riga, 2);
  assert.equal(letto.testo, "# UC4 Annullare un acquisto \t\n\n## Descrizione\n\nTesto.");
  assert.equal(letto.sezioni.get("Descrizione"), "Testo.");
});

test("analizzaCasoDUso non dà un caso d'uso con il titolo fuori forma", () => {
  for (const testo of ["#UC1 Senza spazio dopo il cancelletto\n", "# UC1\n", "# uc1 Minuscolo\n", "# UC Senza numero\n", "# UC1. Punto finale\n"]) {
    assert.equal(analizzaCasoDUso(testo, "fuori-forma.md"), undefined, testo);
  }
});

test("analizzaCasoDUso usa il primo titolo del file e tiene nel testo quello che lo precede", () => {
  const letto = caso("Nota iniziale.\n\n# UC2 Primo\n\n# UC3 Secondo\n", "doppio.md");
  assert.equal(letto.id, "UC2");
  assert.equal(letto.riga, 3);
  assert.match(letto.testo, /^Nota iniziale\./);
});

test("analizzaCasoDUso: sezioni vuote, sottotitoli dentro la sezione, testo prima della prima sezione escluso", () => {
  const letto = caso("# UC5 Prova\n\nIntroduzione.\n\n## Vuota\n\n## Scenari alternativi  \n\n### 2a\n\nPasso.\n", "UC5.md");
  assert.deepEqual([...letto.sezioni.keys()], ["Vuota", "Scenari alternativi"]);
  assert.equal(letto.sezioni.get("Vuota"), "");
  assert.equal(letto.sezioni.get("Scenari alternativi"), "### 2a\n\nPasso.");
  assert.ok(![...letto.sezioni.values()].some((s) => s.includes("Introduzione")));
});

test("analizzaCasoDUso senza sezioni dà un elenco di sezioni vuoto", () => {
  assert.equal(caso("# UC6 Solo titolo\n\nTesto libero.\n", "UC6.md").sezioni.size, 0);
});

test("ordinaCasiDUso: sotto-casi dopo il caso padre, a parità di identificativo per file, e non cambia l'elenco ricevuto", () => {
  const voce = (id: string, file: string) => caso(`# ${id} Titolo\n`, file);
  const elenco = [voce("UC1.10", "e.md"), voce("UC1", "c.md"), voce("UC1.2", "d.md"), voce("UC1", "a.md"), voce("UC1", "b.md")];
  const copia = [...elenco];
  assert.deepEqual(
    ordinaCasiDUso(elenco).map((c) => `${c.id} ${c.file}`),
    ["UC1 a.md", "UC1 b.md", "UC1 c.md", "UC1.2 d.md", "UC1.10 e.md"],
  );
  assert.deepEqual(elenco, copia);
});

test("ordinaCasiDUso tiene nell'ordine ricevuto due voci con stesso identificativo e stesso file", () => {
  const prima = caso("# UC7 Prima\n", "UC7.md");
  const seconda = caso("# UC7 Seconda\n", "UC7.md");
  assert.deepEqual(ordinaCasiDUso([seconda, prima]).map((c) => c.titolo), ["Seconda", "Prima"]);
});

test("leggiCasiDUso senza file non dà casi d'uso né errori", async () => {
  assert.deepEqual(await leggiCasiDUso([]), { casiNeiDiagrammi: [], sezioniDiTesto: [], errori: [], testi: [] });
});

test("leggiCasiDUso: stesso identificativo in due file, testi ordinati per file e sezioni di testo nell'ordine ricevuto", async () => {
  const letti = await leggiCasiDUso([
    { file: "casi-d-uso/z.md", testo: "# UC8 Da z\n" },
    { file: "casi-d-uso/a.md", testo: "# UC8 Da a\n" },
  ]);
  // senza «## Diagramma» l'unico errore è del diagramma: il testo si legge lo stesso
  assert.ok(letti.errori.every((e) => /Diagramma/.test(e.motivo)), JSON.stringify(letti.errori));
  assert.deepEqual(letti.testi.map((c) => c.file), ["casi-d-uso/a.md", "casi-d-uso/z.md"]);
  assert.deepEqual(letti.sezioniDiTesto.map((o) => o.file), ["casi-d-uso/z.md", "casi-d-uso/a.md"]);
  assert.deepEqual(letti.casiNeiDiagrammi, []);
});

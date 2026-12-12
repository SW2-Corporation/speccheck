import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiDiagramma, leggiDiagrammi } from "../src/diagrammi-casi-d-uso.ts";

/** File dei casi d'uso secondo il modello di speccheck#1, con il diagramma dato. */
const fileCon = (diagramma: string, titolo = "# UC1 Prenotare un posto") =>
  [
    titolo,
    "",
    "## Diagramma",
    "",
    "```mermaid",
    ...diagramma.split("\n"),
    "```",
    "",
    "## Descrizione",
    "",
    "- **Attore principale**: Studente.",
  ].join("\n");

// prima riga del sorgente del diagramma nei file di fileCon
const R = 6;

const DIAGRAMMA = `usecase-beta
direction LR
actor Studente
actor Utente
actor ServizioPosta("Servizio di posta dell'ateneo")
systemBoundary "Aule studio"
  UC1("UC1 Prenotare un posto")
  UC1_1("UC1.1 Scegliere la fascia oraria")
  UC2("UC2 Autenticarsi")
  UC3("UC3 Iscriversi alla lista d'attesa")
  UC4("UC4 Gestire le prenotazioni")
end
Studente --|> Utente
Studente -- UC1
UC1 -- ServizioPosta
UC1 ..> : include UC2
UC3 ..> : extend UC1
UC1 --|> UC4
note for UC3 "Condizione: lo Studente chiede di entrare nella lista d'attesa"
note for UC1 "Punto di estensione: nessun posto libero (passo 5a)"`;

test("RF-19 legge gli attori e i casi d'uso con identificativo, nome, file e riga, anche i sotto-casi d'uso", async () => {
  const letti = await leggiDiagramma({ file: "casi-d-uso/UC1-prenotare-un-posto.md", testo: fileCon(DIAGRAMMA) });
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(letti.attori, [
    { id: "Studente", nome: "Studente" },
    { id: "Utente", nome: "Utente" },
    { id: "ServizioPosta", nome: "Servizio di posta dell'ateneo" },
  ]);
  const file = "casi-d-uso/UC1-prenotare-un-posto.md";
  assert.deepEqual(letti.casiDUso, [
    { id: "UC1", nome: "Prenotare un posto", file, riga: R + 6 },
    { id: "UC1.1", nome: "Scegliere la fascia oraria", file, riga: R + 7 },
    { id: "UC2", nome: "Autenticarsi", file, riga: R + 8 },
    { id: "UC3", nome: "Iscriversi alla lista d'attesa", file, riga: R + 9 },
    { id: "UC4", nome: "Gestire le prenotazioni", file, riga: R + 10 },
  ]);
});

test("RF-20 RF-21 RF-22 legge associazioni, inclusioni, estensioni e generalizzazioni tra attori e tra casi d'uso", async () => {
  const { relazioni } = await leggiDiagramma({ file: "c.md", testo: fileCon(DIAGRAMMA) });
  assert.deepEqual(
    relazioni.map(({ tipo, da, a }) => [tipo, da, a]),
    [
      ["generalizzazione", "Studente", "Utente"],
      ["associazione", "Studente", "UC1"],
      ["associazione", "UC1", "ServizioPosta"],
      ["inclusione", "UC1", "UC2"],
      ["estensione", "UC3", "UC1"],
      ["generalizzazione", "UC1", "UC4"],
    ],
  );
  assert.ok(relazioni.every((r) => r.file === "c.md"));
});

test("RF-21 gli estremi di una relazione con un sotto-caso d'uso hanno l'identificativo con il punto", async () => {
  const diagramma = 'usecase-beta\nUC1("UC1 Prenotare")\nUC1_1("UC1.1 Scegliere")\nUC1 ..> : include UC1_1';
  const { relazioni } = await leggiDiagramma({ file: "c.md", testo: fileCon(diagramma) });
  assert.deepEqual(relazioni, [{ tipo: "inclusione", da: "UC1", a: "UC1.1", file: "c.md" }]);
});

test("RF-19 accetta gli a capo di Windows", async () => {
  const letti = await leggiDiagramma({ file: "c.md", testo: fileCon(DIAGRAMMA).replace(/\n/g, "\r\n") });
  assert.deepEqual(letti.errori, []);
  assert.equal(letti.casiDUso.length, 5);
});

test("RV-10 RF-30 senza la sezione Diagramma il file è un errore di lettura e non dà elementi", async () => {
  const letti = await leggiDiagramma({ file: "c.md", testo: "# UC1 Prenotare un posto\n\n## Descrizione\n" });
  assert.deepEqual(letti, {
    attori: [],
    casiDUso: [],
    relazioni: [],
    errori: [{ file: "c.md", riga: 1, motivo: "manca la sezione «## Diagramma» del modello dei casi d'uso" }],
  });
});

test("RV-10 RF-30 una sezione Diagramma senza blocco mermaid, o con un altro blocco, è un errore alla sua riga", async () => {
  const senza = await leggiDiagramma({ file: "c.md", testo: "# UC1 Prenotare\n\n## Diagramma\n\nTesto.\n\n## Descrizione\n" });
  assert.deepEqual(senza.errori.map((e) => e.riga), [3]);
  const altro = await leggiDiagramma({ file: "c.md", testo: "# UC1 Prenotare\n\n## Diagramma\n\n```plantuml\n@startuml\n```\n" });
  assert.deepEqual(altro.errori, [
    { file: "c.md", riga: 5, motivo: "la sezione «## Diagramma» non comincia con un blocco di codice `mermaid`" },
  ]);
  assert.deepEqual(altro.casiDUso, []);
});

test("RV-10 RF-30 un blocco non chiuso è un errore alla riga di apertura", async () => {
  const letti = await leggiDiagramma({ file: "c.md", testo: "# UC1 Prenotare\n\n## Diagramma\n\n```mermaid\nusecase-beta\n" });
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: 5, motivo: "il blocco di codice della sezione «## Diagramma» non è chiuso" },
  ]);
});

test("RV-10 RF-30 un secondo blocco nella sezione è un errore; il primo si legge", async () => {
  const testo = fileCon('usecase-beta\nUC1("UC1 Prenotare")').replace("## Descrizione", "```mermaid\nusecase-beta\n```\n\n## Descrizione");
  const letti = await leggiDiagramma({ file: "c.md", testo });
  assert.deepEqual(letti.casiDUso.map((c) => c.id), ["UC1"]);
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: 10, motivo: "la sezione «## Diagramma» ha più di un blocco di codice" },
  ]);
});

test("RV-10 RF-30 un errore di sintassi di Mermaid ha la riga del file ed esclude il diagramma", async () => {
  const letti = await leggiDiagramma({ file: "c.md", testo: fileCon("usecase-beta\ndirection LR\nactor A\n  A -- -- UC1") });
  assert.equal(letti.errori.length, 1);
  assert.equal(letti.errori[0]?.riga, R + 3);
  assert.match(letti.errori[0]?.motivo ?? "", /^sintassi di Mermaid non valida alla colonna 8: /);
  assert.deepEqual([letti.attori, letti.casiDUso, letti.relazioni], [[], [], []]);
});

test("RV-10 RF-30 un blocco senza lingua non è un blocco mermaid: errore alla riga di apertura", async () => {
  const letti = await leggiDiagramma({ file: "c.md", testo: fileCon('usecase-beta\nUC1("UC1 Prenotare")').replace("```mermaid", "```") });
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: 5, motivo: "la sezione «## Diagramma» non comincia con un blocco di codice `mermaid`" },
  ]);
  assert.deepEqual(letti.casiDUso, []);
});

test("RV-10 RF-30 un testo che non è un diagramma di Mermaid è un errore alla prima riga del diagramma", async () => {
  const letti = await leggiDiagramma({ file: "c.md", testo: fileCon("casi d'uso\nStudente -- UC1") });
  assert.equal(letti.errori.length, 1);
  assert.equal(letti.errori[0]?.riga, R);
  assert.match(letti.errori[0]?.motivo ?? "", /^sintassi di Mermaid non valida: /);
  assert.deepEqual([letti.attori, letti.casiDUso, letti.relazioni], [[], [], []]);
});

test("RV-10 RF-30 un diagramma Mermaid che non è dei casi d'uso è un errore", async () => {
  const letti = await leggiDiagramma({ file: "c.md", testo: fileCon("flowchart LR\n  a --> b") });
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: R, motivo: "il diagramma non è un diagramma dei casi d'uso di Mermaid (`usecase-beta`)" },
  ]);
});

test("RV-10 RF-30 un caso d'uso con l'etichetta fuori dal modello è un errore ed è escluso con le sue relazioni", async () => {
  const diagramma = [
    "usecase-beta",
    "actor Studente",
    'UC1("UC1 Prenotare un posto")',
    'UC2("Autenticarsi")',
    'UC3("UC4 Iscriversi")',
    "Studente -- UC1",
    "Studente -- UC2",
    "UC1 ..> : include UC3",
    "Studente -- UC9",
  ].join("\n");
  const letti = await leggiDiagramma({ file: "c.md", testo: fileCon(diagramma) });
  assert.deepEqual(letti.casiDUso.map((c) => c.id), ["UC1"]);
  assert.deepEqual(letti.relazioni.map(({ tipo, da, a }) => [tipo, da, a]), [["associazione", "Studente", "UC1"]]);
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: R + 3, motivo: "l'etichetta «Autenticarsi» non è nella forma «UCn Titolo» del modello" },
    { file: "c.md", riga: R + 4, motivo: "l'identificativo UC3 non corrisponde a UC4 dell'etichetta «UC4 Iscriversi»" },
    { file: "c.md", riga: R + 8, motivo: "l'etichetta «UC9» non è nella forma «UCn Titolo» del modello" },
  ]);
});

test("RF-30 RF-19 la lettura di più file prosegue dopo un file con errori, nell'ordine dei file", async () => {
  const letti = await leggiDiagrammi([
    { file: "casi-d-uso/UC1-a.md", testo: "# UC1 A\n" },
    { file: "casi-d-uso/UC2-b.md", testo: fileCon('usecase-beta\nactor B\nUC2("UC2 Bere")\nB -- UC2', "# UC2 Bere") },
  ]);
  assert.deepEqual(letti.errori.map((e) => e.file), ["casi-d-uso/UC1-a.md"]);
  assert.deepEqual(letti.attori, [{ id: "B", nome: "B" }]);
  assert.deepEqual(letti.casiDUso, [{ id: "UC2", nome: "Bere", file: "casi-d-uso/UC2-b.md", riga: R + 2 }]);
  assert.deepEqual(letti.relazioni, [{ tipo: "associazione", da: "B", a: "UC2", file: "casi-d-uso/UC2-b.md" }]);
  assert.deepEqual(await leggiDiagrammi([]), { attori: [], casiDUso: [], relazioni: [], errori: [] });
});

test("RV-10 RF-30 un blocco mermaid in un'altra sezione non conta: la sezione Diagramma resta senza blocco", async () => {
  const testo = '# UC1 A\n\n## Diagramma\n\nTesto.\n\n## Descrizione\n\n```mermaid\nusecase-beta\nUC1("UC1 A")\n```\n';
  const letti = await leggiDiagramma({ file: "c.md", testo });
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: 3, motivo: "la sezione «## Diagramma» non comincia con un blocco di codice `mermaid`" },
  ]);
  assert.deepEqual(letti.casiDUso, []);
  const dopoTitolo1 = await leggiDiagramma({ file: "c.md", testo: "# UC1 A\n\n## Diagramma\n\nTesto.\n\n# Altro\n\n```mermaid\nusecase-beta\n```\n" });
  assert.deepEqual(dopoTitolo1.errori.map((e) => e.riga), [3]);
});

test("RV-10 RF-30 un blocco che si chiude solo dopo il titolo successivo non è chiuso", async () => {
  const testo = "# UC1 A\n\n## Diagramma\n\n```mermaid\nusecase-beta\n\n## Descrizione\n\n```\n";
  const letti = await leggiDiagramma({ file: "c.md", testo });
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: 5, motivo: "il blocco di codice della sezione «## Diagramma» non è chiuso" },
  ]);
});

test("RV-10 il titolo della sezione è fisso: spazi in fondo ammessi, «## Diagrammi» o un testo vuoto no", async () => {
  const conSpazi = await leggiDiagramma({ file: "c.md", testo: '# UC1 A\n\n## Diagramma  \n\n```mermaid\nusecase-beta\nUC1("UC1 A")\n```\n' });
  assert.deepEqual(conSpazi.errori, []);
  assert.deepEqual(conSpazi.casiDUso, [{ id: "UC1", nome: "A", file: "c.md", riga: 7 }]);
  const manca = { file: "c.md", riga: 1, motivo: "manca la sezione «## Diagramma» del modello dei casi d'uso" };
  const diagrammi = await leggiDiagramma({ file: "c.md", testo: '# UC1 A\n\n## Diagrammi\n\n```mermaid\nusecase-beta\nUC1("UC1 A")\n```\n' });
  assert.deepEqual(diagrammi.errori, [manca]);
  assert.deepEqual((await leggiDiagramma({ file: "c.md", testo: "" })).errori, [manca]);
});

test("RV-10 un titolo di livello 3 dentro la sezione Diagramma non la chiude", async () => {
  const testo = '# UC1 A\n\n## Diagramma\n\n### Vista d\'insieme\n\n```mermaid\nusecase-beta\nUC1("UC1 A")\n```\n';
  const letti = await leggiDiagramma({ file: "c.md", testo });
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(letti.casiDUso, [{ id: "UC1", nome: "A", file: "c.md", riga: 9 }]);
});

test("RF-19 la riga di un caso d'uso è quella della dichiarazione, anche se una relazione lo usa prima", async () => {
  const letti = await leggiDiagramma({ file: "c.md", testo: fileCon('usecase-beta\nactor S\nS -- UC1\nUC1("UC1 Prenotare")') });
  assert.deepEqual(letti.errori, []);
  assert.deepEqual(letti.casiDUso, [{ id: "UC1", nome: "Prenotare", file: "c.md", riga: R + 3 }]);
  assert.deepEqual(letti.relazioni.map(({ tipo, da, a }) => [tipo, da, a]), [["associazione", "S", "UC1"]]);
});

test("RV-10 RF-30 un identificativo con un terzo numero (UC1.1.1) è fuori dal modello ed è un errore", async () => {
  const letti = await leggiDiagramma({ file: "c.md", testo: fileCon('usecase-beta\nUC1_1_1("UC1.1.1 Sotto")') });
  assert.deepEqual(letti.casiDUso, []);
  assert.deepEqual(letti.errori, [
    { file: "c.md", riga: R + 1, motivo: "l'etichetta «UC1.1.1 Sotto» non è nella forma «UCn Titolo» del modello" },
  ]);
});

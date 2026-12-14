import { test } from "node:test";
import assert from "node:assert/strict";
import { chmod, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { controllaGiudizi, leggiPerConfronto } from "../src/confronto.ts";
import { leggiRichiestaConfronto, leggiRichiestaRapporto, risolviCartellaProgetto } from "../src/richieste.ts";
import { testoUltimaVerifica } from "../src/ultima-verifica.ts";
import { VerificaChange } from "../src/verifica-confronto.ts";

// La sezione «Problemi frequenti» del README cita i messaggi che fermano la verifica di un change (RV-23, base del
// Manuale Utente): questi test li ottengono dal codice e controllano che ogni messaggio abbia la sua riga.
const README = (await readFile(new URL("../README.md", import.meta.url), "utf8")).replaceAll("\r\n", "\n");
const CINEMA = fileURLToPath(new URL("../esempi/progetto-cinema", import.meta.url));
const SENZA_PERMESSI =
  process.platform === "win32" || process.getuid?.() === 0 ? "i permessi dei file non bloccano la lettura" : false;

/** Testo della sezione «## Problemi frequenti», fino alla sezione successiva. */
function sezioneProblemi(testo: string): string {
  const inizio = testo.indexOf("\n## Problemi frequenti\n");
  assert.notEqual(inizio, -1, "il README non ha la sezione «Problemi frequenti»");
  const fine = testo.indexOf("\n## ", inizio + 1);
  return testo.slice(inizio, fine < 0 ? undefined : fine);
}

/** Messaggi citati nella prima colonna della tabella, come blocchi di codice. */
function messaggiDellaTabella(sezione: string): string[] {
  return [...sezione.matchAll(/^\| `([^`]+)`/gm)].map((r) => r[1] ?? "");
}

const citati = messaggiDellaTabella(sezioneProblemi(README));

/** Il messaggio del codice, con il nome del change al posto di `<nome>`, comincia con uno dei messaggi citati. */
function haLaSuaRiga(messaggio: string, change: string): boolean {
  const generico = messaggio.replaceAll(change, "<nome>");
  return citati.some((citato) => generico.startsWith(citato));
}

/** Messaggio con cui `leggiPerConfronto` si ferma sul progetto preparato da `prepara`. */
async function messaggioDi(change: string, prepara: (radice: string) => Promise<void>): Promise<string> {
  const radice = await mkdtemp(path.join(tmpdir(), "speccheck-problemi-"));
  try {
    await prepara(radice);
    const lettura = await leggiPerConfronto(radice, change);
    assert.equal(lettura.stato, "ferma", "la verifica doveva fermarsi");
    return lettura.stato === "ferma" ? lettura.messaggio : "";
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
}

const copiaCinema = (radice: string) => cp(CINEMA, radice, { recursive: true });

test("RV-23 la tabella dei problemi frequenti cita almeno i cinque messaggi che fermano la verifica", () => {
  assert.ok(citati.length >= 5, `messaggi citati: ${citati.length}`);
  assert.ok(citati.every((c) => c.length >= 20), "un messaggio troppo corto riconoscerebbe qualsiasi testo");
});

test("RF-18 RV-23 il messaggio della configurazione mancante ha la sua riga nel README", async () => {
  const messaggio = await messaggioDi("change-di-prova", async () => {});
  assert.ok(haLaSuaRiga(messaggio, "change-di-prova"), messaggio);
});

test("RV-23 il messaggio della configurazione non valida ha la sua riga nel README", async () => {
  const messaggio = await messaggioDi("change-di-prova", (radice) => writeFile(path.join(radice, "speccheck.json"), "{"));
  assert.ok(haLaSuaRiga(messaggio, "change-di-prova"), messaggio);
});

test("RF-148 RV-23 il messaggio del change inesistente ha la sua riga nel README", async () => {
  const messaggio = await messaggioDi("sparito", copiaCinema);
  assert.ok(haLaSuaRiga(messaggio, "sparito"), messaggio);
});

test("RF-147 RV-23 il messaggio del change senza casi d'uso da cercare ha la sua riga nel README", async () => {
  const messaggio = await messaggioDi("senza-casi", async (radice) => {
    await copiaCinema(radice);
    const cartella = path.join(radice, "openspec", "changes", "senza-casi");
    await mkdir(cartella);
    await writeFile(path.join(cartella, "proposal.md"), "# Senza casi\n\n## Why\nMotivo.\n");
    await writeFile(path.join(cartella, "design.md"), "# Design\n\n## Decisions\nNessuna.\n");
  });
  assert.ok(haLaSuaRiga(messaggio, "senza-casi"), messaggio);
});

test("RF-30 RV-23 il messaggio di proposal.md che non si legge ha la sua riga nel README", { skip: SENZA_PERMESSI }, async () => {
  const messaggio = await messaggioDi("gestione-biglietteria", async (radice) => {
    await copiaCinema(radice);
    await chmod(path.join(radice, "openspec", "changes", "gestione-biglietteria", "proposal.md"), 0o000);
  });
  assert.ok(haLaSuaRiga(messaggio, "gestione-biglietteria"), messaggio);
});

test("decisione 04 RV-23 il messaggio della preparazione mancante ha la sua riga nel README", async () => {
  const conclusione = await new VerificaChange().concludiVerifica(CINEMA, "gestione-biglietteria", []);
  assert.equal(conclusione.stato, "non preparata");
  const messaggio = conclusione.stato === "non preparata" ? conclusione.testo : "";
  assert.ok(haLaSuaRiga(messaggio, "gestione-biglietteria"), messaggio);
});

test("decisione 04 RV-23 il messaggio della cartella fuori dal progetto ha la sua riga nel README", () => {
  const radice = path.join(tmpdir(), "progetto-aperto");
  let messaggio = "";
  assert.throws(() => {
    try {
      risolviCartellaProgetto(radice, "../altro");
    } catch (errore) {
      messaggio = (errore as Error).message;
      throw errore;
    }
  });
  const generico = messaggio.replace("../altro", "<cartella>").replace(radice, "<radice>");
  assert.ok(citati.some((citato) => generico.startsWith(citato)), messaggio);
});

/** Messaggio dell'errore con cui `azione` rifiuta l'input. */
function erroreDi(azione: () => unknown): string {
  try {
    azione();
  } catch (errore) {
    return (errore as Error).message;
  }
  return assert.fail("l'input doveva essere rifiutato");
}

/** Il messaggio, con il nome del campo al posto di `<campo>`, comincia con uno dei messaggi citati. */
function haLaSuaRigaDiCampo(messaggio: string, campo: string): boolean {
  const generico = messaggio.replace(`"${campo}"`, '"<campo>"');
  return citati.some((citato) => messaggio.startsWith(citato) || generico.startsWith(citato));
}

test("RV-23 il messaggio dell'input che non è un oggetto ha la sua riga nel README", () => {
  for (const input of ["gestione-biglietteria", null, ["gestione-biglietteria"]]) {
    const messaggio = erroreDi(() => leggiRichiestaConfronto(input));
    assert.ok(haLaSuaRigaDiCampo(messaggio, ""), messaggio);
  }
});

test("RV-23 i messaggi dei campi mancanti hanno la loro riga nel README", () => {
  const casi: [string, () => unknown][] = [
    ["change", () => leggiRichiestaConfronto({})],
    ["giudizi", () => leggiRichiestaRapporto({ change: "gestione-biglietteria" })],
  ];
  for (const [campo, azione] of casi) {
    const messaggio = erroreDi(azione);
    assert.ok(messaggio.startsWith(`Manca il campo "${campo}"`), messaggio);
    assert.ok(haLaSuaRigaDiCampo(messaggio, campo), messaggio);
  }
});

test("RV-23 i messaggi dei campi di testo vuoti hanno la loro riga nel README", () => {
  const casi: [string, () => unknown][] = [
    ["change", () => leggiRichiestaConfronto({ change: "  " })],
    ["progetto", () => leggiRichiestaConfronto({ change: "gestione-biglietteria", progetto: "" })],
  ];
  for (const [campo, azione] of casi) {
    const messaggio = erroreDi(azione);
    assert.ok(messaggio.startsWith(`Il campo "${campo}"`), messaggio);
    assert.ok(haLaSuaRigaDiCampo(messaggio, campo), messaggio);
  }
});

test("RV-23 il messaggio dei giudizi in un testo che non è JSON ha la sua riga nel README", () => {
  const messaggio = erroreDi(() => leggiRichiestaRapporto({ change: "gestione-biglietteria", giudizi: "UC1 coerente" }));
  assert.ok(haLaSuaRigaDiCampo(messaggio, "giudizi"), messaggio);
});

test("RF-55 RV-23 il messaggio dei giudizi che non sono un elenco ha la sua riga nel README", () => {
  const messaggio = erroreDi(() => controllaGiudizi([], { casoDUso: "UC1" }));
  assert.ok(haLaSuaRigaDiCampo(messaggio, ""), messaggio);
});

test("RV-35 RV-23 le risposte del comando senza verifiche registrate sono quelle del README", () => {
  const sezione = sezioneProblemi(README);
  assert.ok(sezione.includes(`\`${testoUltimaVerifica([])}\``));
  assert.ok(sezione.includes(`\`${testoUltimaVerifica([], "<nome>")}\``));
});

test("RV-23 un messaggio che non comincia come quelli citati non ha la sua riga", () => {
  assert.equal(haLaSuaRiga("Il change prova è sparito.", "prova"), false);
  assert.deepEqual(messaggiDellaTabella("| `Un messaggio di prova abbastanza lungo` | fai così |\n| testo | no |"), [
    "Un messaggio di prova abbastanza lungo",
  ]);
  assert.throws(() => sezioneProblemi("# Senza problemi\n"), /sezione «Problemi frequenti»/);
});

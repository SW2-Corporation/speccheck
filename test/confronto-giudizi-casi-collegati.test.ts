import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { calcolaEsiti, leggiPerConfronto, preparaConfronto, validaGiudizi } from "../src/confronto.ts";

// RF-41: si giudicano solo i casi d'uso con elementi delle specifiche collegati. Nel PoC i casi d'uso collegati sono
// quelli che proposal.md cerca (RF-155, decisione 04): un caso d'uso del progetto che la proposta non cita non ha
// elementi collegati e non ha un giudizio di rispondenza.
const RADICE = fileURLToPath(new URL("..", import.meta.url));
const CINEMA = path.join(RADICE, "esempi", "progetto-cinema");
const CHANGE = "gestione-biglietteria";

// la citazione sono le prime parole del testo inviato di ogni elemento, valida anche con il controllo di RF-55
const primeParole = (testo: string): string => testo.replace(/[*`]/g, "").split(/\s+/).filter(Boolean).slice(0, 5).join(" ");
const giudizio = (casoDUso: string, elementi: readonly { nome: string; testo: string }[]) => ({
  casoDUso,
  elementi: elementi.map((e) => ({ elemento: e.nome, esito: "coerente", motivazione: "motivazione", citazioni: [primeParole(e.testo)] })),
  nonRiportati: [],
});

/** Progetto cinema (UC1, UC2, UC3) con una proposta che cerca solo UC1 e UC2. */
async function cinemaSenzaUc3NellaProposta<T>(prova: (cartella: string) => Promise<T>): Promise<T> {
  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-"));
  try {
    await cp(CINEMA, cartella, { recursive: true });
    const proposal = path.join(cartella, "openspec", "changes", CHANGE, "proposal.md");
    const testo = await readFile(proposal, "utf8");
    assert.ok(testo.includes("### UC3 Applicare un codice sconto\n\n"), "il progetto cinema cerca UC3 nella proposta");
    await writeFile(proposal, testo.replace("### UC3 Applicare un codice sconto\n\n", ""));
    return await prova(cartella);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
}

test("RF-41 tre casi d'uso nel progetto e due con elementi collegati: due richieste di giudizio", async () => {
  await cinemaSenzaUc3NellaProposta(async (cartella) => {
    const file = await readFile(path.join(cartella, "casi-d-uso", "UC3-applicare-un-codice-sconto.md"), "utf8");
    assert.match(file, /UC3 Applicare un codice sconto/, "UC3 resta tra i casi d'uso del progetto");
    const lettura = await leggiPerConfronto(cartella, CHANGE);
    assert.equal(lettura.stato, "pronta");
    if (lettura.stato !== "pronta") return;
    assert.deepEqual(
      lettura.richieste.map((r) => r.casoDUso),
      ["UC1", "UC2"],
    );
    const testo = preparaConfronto(lettura);
    assert.match(testo, /Per ognuno dei 2 casi d'uso da giudicare/);
    assert.ok(!testo.includes("UC3-applicare-un-codice-sconto.md"), "il testo di UC3 non va al modello");
  });
});

test("RF-41 il giudizio si accetta per i due casi d'uso collegati e si rifiuta per quello senza elementi collegati", async () => {
  await cinemaSenzaUc3NellaProposta(async (cartella) => {
    const lettura = await leggiPerConfronto(cartella, CHANGE);
    assert.equal(lettura.stato, "pronta");
    if (lettura.stato !== "pronta") return;
    const [uc1, uc2] = lettura.richieste.map((r) => giudizio(r.casoDUso, r.elementi));
    const accettati = validaGiudizi(lettura.richieste, [uc1, uc2]);
    assert.deepEqual(accettati.map((g) => g.casoDUso), ["UC1", "UC2"]);
    assert.deepEqual(
      calcolaEsiti(lettura.richieste, accettati).map((e) => e.casoDUso),
      ["UC1", "UC2"],
    );
    assert.throws(
      () => validaGiudizi(lettura.richieste, [uc1, uc2, giudizio("UC3", lettura.richieste[0]!.elementi.slice(0, 2))]),
      /il caso d'uso UC3 non è tra quelli da giudicare/,
    );
  });
});

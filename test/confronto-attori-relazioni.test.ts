import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leggiPerConfronto, preparaConfronto, testoAttoriERelazioni, type LetturaPronta } from "../src/confronto.ts";
import type { Relazione } from "../src/diagrammi-casi-d-uso.ts";
import { LIMITE_CARATTERI_RICHIESTA } from "../src/limite-richiesta.ts";

// RF-51: il giudizio di rispondenza si basa su attori, relazioni e testo del caso d'uso e sugli elementi collegati.
// Attori e relazioni sono quelli dei diagrammi che hanno il caso d'uso come estremo (docs#215, punti 1 e 12).
const RADICE = fileURLToPath(new URL("..", import.meta.url));
const CINEMA = path.join(RADICE, "esempi", "progetto-cinema");

async function lettura(radice: string): Promise<LetturaPronta> {
  const letta = await leggiPerConfronto(radice, "gestione-biglietteria");
  assert.equal(letta.stato, "pronta");
  return letta;
}

const relazione = (tipo: Relazione["tipo"], da: string, a: string, file = "casi-d-uso/UC1.md"): Relazione => ({ tipo, da, a, file });

test("RF-51: la richiesta di giudizio di ogni caso d'uso porta attori e relazioni dei diagrammi che lo riguardano", async () => {
  const { richieste } = await lettura(CINEMA);
  assert.deepEqual(
    richieste.map((r) => [r.casoDUso, r.attoriERelazioni]),
    [
      [
        "UC1",
        [
          "Attori:",
          "",
          "- Spettatore",
          "- GatewayPagamento: Gateway di pagamento",
          "- ServizioPosta: Servizio di posta del cinema",
          "",
          "Relazioni:",
          "",
          "- associazione da Spettatore a UC1",
          "- associazione da UC1 a GatewayPagamento",
          "- associazione da UC1 a ServizioPosta",
          "- inclusione da UC1 a UC2",
          "- estensione da UC3 a UC1",
        ].join("\n"),
      ],
      ["UC2", "Attori:\n\n- Utente\n\nRelazioni:\n\n- associazione da Utente a UC2\n- inclusione da UC1 a UC2"],
      ["UC3", "Attori:\n\n- Spettatore\n\nRelazioni:\n\n- estensione da UC3 a UC1\n- associazione da Spettatore a UC3"],
    ],
  );
});

test("RF-51: il materiale per il modello riporta attori e relazioni di ogni caso d'uso prima del suo testo", async () => {
  const materiale = preparaConfronto(await lettura(CINEMA));
  const uc2 = materiale.slice(materiale.indexOf("## UC2 Autenticarsi"), materiale.indexOf("## UC3"));
  const sezione = "### Attori e relazioni dai diagrammi\n\nAttori:\n\n- Utente\n\nRelazioni:\n\n- associazione da Utente a UC2\n- inclusione da UC1 a UC2\n";
  assert.ok(uc2.includes(sezione), uc2.slice(0, 400));
  assert.ok(uc2.indexOf(sezione) < uc2.indexOf("### Testo del caso d'uso"));
});

test("RF-51: contano solo le relazioni con il caso d'uso come estremo, una volta anche se ripetute in più file", () => {
  const attori = [
    { id: "Spettatore", nome: "Spettatore" },
    { id: "Utente", nome: "Utente" },
    { id: "Gestore", nome: "Gestore del cinema" },
  ];
  const relazioni = [
    relazione("generalizzazione", "Spettatore", "Utente"),
    relazione("associazione", "Spettatore", "UC1"),
    relazione("associazione", "Spettatore", "UC1", "casi-d-uso/UC3.md"),
    relazione("associazione", "Gestore", "UC4"),
    relazione("estensione", "UC3", "UC1"),
  ];
  assert.equal(
    testoAttoriERelazioni("UC1", attori, relazioni),
    "Attori:\n\n- Spettatore\n\nRelazioni:\n\n- associazione da Spettatore a UC1\n- estensione da UC3 a UC1",
  );
});

test("RF-51: senza attori tra gli estremi o senza relazioni nei diagrammi la richiesta lo dice", () => {
  assert.equal(
    testoAttoriERelazioni("UC1", [], [relazione("inclusione", "UC1", "UC2")]),
    "Attori:\n\n- nessuno\n\nRelazioni:\n\n- inclusione da UC1 a UC2",
  );
  assert.equal(testoAttoriERelazioni("UC9", [{ id: "Utente", nome: "Utente" }], [relazione("associazione", "Utente", "UC1")]), "Nessuna relazione nei diagrammi.");
});

test("RF-58, RF-51: attori e relazioni contano per il limite di dimensione della richiesta", async () => {
  const cartella = await mkdtemp(path.join(tmpdir(), "speccheck-"));
  try {
    await cp(CINEMA, cartella, { recursive: true });
    // il nome lungo dell'attore Utente arriva nella richiesta di UC2 solo come attore: il file di UC2 non lo contiene
    const file = path.join(cartella, "casi-d-uso", "UC1-acquistare-un-biglietto.md");
    const testo = await readFile(file, "utf8");
    await writeFile(file, testo.replace("actor Utente\n", `actor Utente("${"x".repeat(LIMITE_CARATTERI_RICHIESTA)}")\n`));
    const uc2 = (await lettura(cartella)).richieste.find((r) => r.casoDUso === "UC2");
    assert.ok(uc2?.testo !== undefined);
    // il testo di UC2 mandato al modello viene dal suo file e non è più lungo del file
    const fileUC2 = path.join(cartella, "casi-d-uso", "UC2-autenticarsi.md");
    const senzaAttori = (await readFile(fileUC2, "utf8")).length + uc2.elementi.reduce((n, e) => n + e.testo.length, 0);
    assert.ok(senzaAttori < LIMITE_CARATTERI_RICHIESTA, "testo ed elementi di UC2 stanno nel limite");
    assert.ok(uc2.attoriERelazioni?.includes("x".repeat(LIMITE_CARATTERI_RICHIESTA)));
    assert.notEqual(uc2.nonOttenuto, undefined);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
});

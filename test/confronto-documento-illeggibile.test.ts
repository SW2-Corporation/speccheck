import { test } from "node:test";
import assert from "node:assert/strict";
import { chmod, cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { concludiConfronto, leggiPerConfronto, preparaConfronto } from "../src/confronto.ts";

// Documento del change che c'è ma non si legge (docs#215 punto 7, decisione 04): il change si legge con l'altro
// documento e i casi d'uso da cercare sono «non giudicato» (RF-66, A9), non «non trovato nella proposta» (RF-146).
const CINEMA = fileURLToPath(new URL("../esempi/progetto-cinema", import.meta.url));
const CHANGE = "gestione-biglietteria";
const SENZA_PERMESSI =
  process.platform === "win32" || process.getuid?.() === 0 ? "i permessi dei file non bloccano la lettura" : false;

/** Copia il progetto cinema, toglie i permessi di lettura a un documento del change e cancella la copia dopo la prova. */
async function conDocumentoIlleggibile(documento: string, prova: (radice: string) => Promise<void>): Promise<void> {
  const radice = await mkdtemp(path.join(tmpdir(), "speccheck-illeggibile-"));
  try {
    await cp(CINEMA, radice, { recursive: true });
    await chmod(path.join(radice, "openspec", "changes", CHANGE, documento), 0o000);
    await prova(radice);
  } finally {
    await rm(radice, { recursive: true, force: true });
  }
}

test("RF-66 con design.md che non si legge i casi d'uso da cercare sono «non giudicato» con il motivo", { skip: SENZA_PERMESSI }, async () => {
  await conDocumentoIlleggibile("design.md", async (radice) => {
    const lettura = await leggiPerConfronto(radice, CHANGE);
    assert.equal(lettura.stato, "pronta", "il change non sembra inesistente");
    if (lettura.stato !== "pronta") return;
    const motivo = "design.md del change non si legge (errore di lettura)";
    assert.deepEqual(
      lettura.richieste.map((r) => [r.casoDUso, r.nonOttenuto]),
      [
        ["UC1", motivo],
        ["UC2", motivo],
        ["UC3", motivo],
      ],
    );
    assert.ok(lettura.richieste.every((r) => !r.elementi.some((e) => e.nome === "design.md")));
    assert.ok(lettura.segnalazioni.avvisi.some((a) => a.startsWith(`errore di lettura: openspec/changes/${CHANGE}/design.md:1:`)));
    assert.ok(!lettura.segnalazioni.avvisi.some((a) => a.startsWith("ingresso mancante")));

    const materiale = preparaConfronto(lettura);
    assert.match(materiale, /"giudizi":\[\]/, "nessun caso d'uso va al modello");
    assert.ok(materiale.includes(`Giudizio non ottenuto: ${motivo}. Non si giudica.`));

    const { rapporto, nonTrovati } = concludiConfronto(lettura, []);
    assert.deepEqual(nonTrovati, [], "un guasto tecnico non dà RF-146 né il blocco delle scritture");
    assert.ok(rapporto.includes(`Giudizio non ottenuto: ${motivo}. Il caso d'uso non è stato giudicato.`));
  });
});

test("RF-30 con proposal.md che non si legge la verifica si ferma: non ci sono casi d'uso da cercare", { skip: SENZA_PERMESSI }, async () => {
  await conDocumentoIlleggibile("proposal.md", async (radice) => {
    const lettura = await leggiPerConfronto(radice, CHANGE);
    assert.deepEqual(lettura, {
      stato: "ferma",
      messaggio: `Il change ${CHANGE} non ha casi d'uso da cercare: proposal.md non si legge (errore di lettura). Il confronto non si fa.`,
    });
  });
});

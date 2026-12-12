// Il codice target del progetto cinema deve funzionare come il change gestione-biglietteria,
// discrepanze comprese: le prove di verifica del codice partono da un comportamento noto.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AuthService,
  BiglietteriaService,
  ProiezioniService,
  hashPassword,
  type Biglietto,
  type PaymentGatewayAdapter,
} from "../esempi/progetto-cinema/codice/index.ts";

const INIZIO = new Date("2026-12-01T21:00:00Z");
const ORA = (ore: number) => new Date(INIZIO.getTime() - ore * 60 * 60 * 1000);

function preparaCinema(gateway = { pagamentoRiuscito: true }) {
  const biglietti: Biglietto[] = [];
  const sms: { telefono: string; codice: string }[] = [];
  const movimenti: string[] = [];
  const auth = new AuthService([{ id: "s1", email: "ada@esempio.it", hashPassword: hashPassword("segreta"), telefono: "+39 333 0000000" }]);
  const proiezioni = new ProiezioniService(
    auth,
    [{ id: "p1", film: "Film", sala: "1", inizio: INIZIO, poltrone: ["A1", "A2"], prezzoBase: 9 }],
    () => biglietti,
  );
  const pagamenti: PaymentGatewayAdapter = {
    async addebita(_, importo) {
      movimenti.push(`addebito ${importo}`);
      return gateway.pagamentoRiuscito;
    },
    async storna(_, importo) {
      movimenti.push(`storno ${importo}`);
    },
  };
  const biglietteria = new BiglietteriaService(
    { auth, proiezioni, pagamenti, sms: { inviaCodice: async (telefono, codice) => void sms.push({ telefono, codice }) } },
    biglietti,
  );
  return { auth, proiezioni, biglietteria, sms, movimenti };
}

test("VE-2026-11-26.3: l'acquisto addebita il prezzo base, occupa la poltrona e invia il codice via SMS", async () => {
  const { auth, proiezioni, biglietteria, sms, movimenti } = preparaCinema();
  const { token } = auth.accedi("ada@esempio.it", "segreta");
  const biglietto = await biglietteria.acquista(token, "p1", "A1");
  assert.deepEqual(movimenti, ["addebito 9"]);
  assert.deepEqual(sms, [{ telefono: "+39 333 0000000", codice: biglietto.codice }]);
  assert.equal(proiezioni.elenca(token, ORA(5))[0]?.poltroneLibere, 1);
  assert.throws(() => biglietteria.prezzoBase("p1", "A1"), /non è disponibile/);
});

test("VE-2026-11-26.3: credenziali errate e pagamento rifiutato non emettono biglietti", async () => {
  const { auth, biglietteria, sms } = preparaCinema({ pagamentoRiuscito: false });
  assert.throws(() => auth.accedi("ada@esempio.it", "sbagliata"), /Credenziali non valide/);
  const { token } = auth.accedi("ada@esempio.it", "segreta");
  await assert.rejects(biglietteria.acquista(token, "p1", "A1"), /pagamento non è riuscito/);
  assert.equal(sms.length, 0);
});

test("VE-2026-11-26.3: l'annullamento vale fino a 2 ore prima della proiezione e chiede lo storno", async () => {
  const { auth, biglietteria, movimenti } = preparaCinema();
  const { token } = auth.accedi("ada@esempio.it", "segreta");
  const primo = await biglietteria.acquista(token, "p1", "A1");
  const secondo = await biglietteria.acquista(token, "p1", "A2");
  await assert.rejects(biglietteria.annulla(token, primo.codice, ORA(1)), /fino a 2 ore prima/);
  await biglietteria.annulla(token, secondo.codice, ORA(3));
  assert.equal(secondo.stato, "annullato");
  assert.deepEqual(movimenti, ["addebito 9", "addebito 9", "storno 9"]);
});

test("VE-2026-11-26.3: l'elenco delle proiezioni richiede una sessione attiva", () => {
  const { auth, proiezioni } = preparaCinema();
  assert.throws(() => proiezioni.elenca("token-inventato", ORA(5)), /Sessione non attiva/);
  const { token } = auth.accedi("ada@esempio.it", "segreta");
  assert.deepEqual(
    proiezioni.elenca(token, ORA(5)).map((voce) => [voce.proiezione.id, voce.poltroneLibere]),
    [["p1", 2]],
  );
  assert.deepEqual(proiezioni.elenca(token, INIZIO), []);
});

test("VE-2026-11-26.3: una poltrona già occupata non si acquista e non si addebita", async () => {
  const { auth, biglietteria, movimenti } = preparaCinema();
  const { token } = auth.accedi("ada@esempio.it", "segreta");
  await biglietteria.acquista(token, "p1", "A1");
  await assert.rejects(biglietteria.acquista(token, "p1", "A1"), /non è disponibile/);
  assert.deepEqual(movimenti, ["addebito 9"]);
});

test("VE-2026-11-26.3: due acquisti insieme della stessa poltrona: ne riesce uno solo, con un solo addebito", async () => {
  const { auth, biglietteria, movimenti } = preparaCinema();
  const { token } = auth.accedi("ada@esempio.it", "segreta");
  const esiti = await Promise.allSettled([biglietteria.acquista(token, "p1", "A1"), biglietteria.acquista(token, "p1", "A1")]);
  assert.deepEqual(esiti.map((esito) => esito.status), ["fulfilled", "rejected"]);
  assert.deepEqual(movimenti, ["addebito 9"]);
});

test("VE-2026-11-26.3: con il pagamento rifiutato la poltrona torna libera", async () => {
  const gateway = { pagamentoRiuscito: false };
  const { auth, biglietteria } = preparaCinema(gateway);
  const { token } = auth.accedi("ada@esempio.it", "segreta");
  await assert.rejects(biglietteria.acquista(token, "p1", "A1"), /pagamento non è riuscito/);
  gateway.pagamentoRiuscito = true;
  assert.equal((await biglietteria.acquista(token, "p1", "A1")).poltrona, "A1");
});

test("VE-2026-11-26.3: l'annullamento a esattamente 2 ore dalla proiezione è ammesso", async () => {
  const { auth, biglietteria, proiezioni } = preparaCinema();
  const { token } = auth.accedi("ada@esempio.it", "segreta");
  const biglietto = await biglietteria.acquista(token, "p1", "A1");
  await biglietteria.annulla(token, biglietto.codice, ORA(2));
  assert.equal(biglietto.stato, "annullato");
  assert.ok(proiezioni.poltronaLibera("p1", "A1"));
  await assert.rejects(biglietteria.annulla(token, biglietto.codice, ORA(3)), /non annullabile/);
});

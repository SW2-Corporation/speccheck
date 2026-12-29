// Plugin di SpecCheck per OpenCode 2.
// Registra gli strumenti usati dalla skill speccheck-confronto, lo strumento speccheck_stato, che conferma
// il caricamento, i comandi /speccheck-ultima-verifica (RV-35) e /speccheck-controllo-ingressi (RF-15, decisione 05) e
// il gancio che blocca le scritture del codice (RV-36).
// È l'unico file che usa l'interfaccia dei plugin di OpenCode.

import { Plugin } from "@opencode/plugin";
import { VERSIONE, descriviStato } from "./stato.ts";
import { relative } from "node:path";
import { controllaScrittura } from "./blocco-scritture.ts";
import { ESITI_ELEMENTO } from "./esito-caso-d-uso.ts";
import { leggiRichiestaConfronto, leggiRichiestaRapporto, risolviCartellaProgetto } from "./richieste.ts";
import { COMANDO_CONTROLLO_INGRESSI, controllaIngressi } from "./controllo-ingressi.ts";
import { COMANDO_ULTIMA_VERIFICA, changeDelComando, testoUltimaVerifica } from "./ultima-verifica.ts";
import { VerificaChange } from "./verifica-confronto.ts";
import { leggiVerifiche } from "./verifiche.ts";

const PROGETTO = {
  type: "string",
  description: "Cartella del progetto, relativa a quella aperta in OpenCode: contiene speccheck.json. Predefinita: \".\".",
} as const;

const CHANGE = {
  type: "string",
  description: "Nome del change di OpenSpec, cioè della cartella in openspec/changes/.",
} as const;

export default Plugin.define({
  id: "speccheck",
  async setup(ctx) {
    // decisione 04: una sola Verifica di un change, che tiene la memoria tra i due tool
    const verifica = new VerificaChange();
    await ctx.tool.transform((editor) => {
      editor.add({
        name: "speccheck_stato",
        description: "Riporta la versione di SpecCheck e la cartella del progetto. Serve a controllare che il plugin sia caricato.",
        input: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
        async execute() {
          return {
            content: descriviStato({ versione: VERSIONE, cartella: ctx.location.directory }),
          };
        },
      });

      editor.add({
        name: "speccheck_prepara_confronto",
        description:
          "Primo passo della skill speccheck-confronto. Legge gli ingressi del progetto secondo speccheck.json e, per ogni caso d'uso della sezione «Casi d'uso» di proposal.md del change, restituisce il testo del caso d'uso e gli elementi collegati da giudicare.",
        input: {
          type: "object",
          properties: { progetto: PROGETTO, change: CHANGE },
          required: ["change"],
          additionalProperties: false,
        },
        async execute(input) {
          const richiesta = leggiRichiestaConfronto(input);
          return { content: await verifica.preparaVerifica(risolviCartellaProgetto(ctx.location.directory, richiesta.progetto), richiesta.change) };
        },
      });

      editor.add({
        name: "speccheck_rapporto_confronto",
        description:
          "Ultimo passo della skill speccheck-confronto. Riceve il giudizio di ogni elemento collegato a ogni caso d'uso e lo controlla sui testi mandati dal primo strumento. Tiene i giudizi accettati e dice quali casi d'uso rimandare, una volta sola. Quando ogni caso d'uso ha un giudizio accettato o non ottenuto, calcola gli esiti, registra la verifica del change nella cartella dei risultati del progetto e restituisce il rapporto e il riepilogo della verifica, con i casi d'uso non trovati nella proposta.",
        input: {
          type: "object",
          properties: {
            progetto: PROGETTO,
            change: CHANGE,
            giudizi: {
              type: "array",
              description: "Un giudizio per ogni caso d'uso da giudicare.",
              items: {
                type: "object",
                properties: {
                  casoDUso: { type: "string", description: "Identificativo del caso d'uso, per esempio UC3." },
                  elementi: {
                    type: "array",
                    description: "Un giudizio per ogni elemento collegato: proposal.md, design.md e i requisiti della richiesta.",
                    items: {
                      type: "object",
                      properties: {
                        elemento: {
                          type: "string",
                          description: "Nome dell'elemento collegato come nel materiale del primo strumento: proposal.md, design.md o l'identificativo del requisito.",
                        },
                        esito: { type: "string", enum: [...ESITI_ELEMENTO], description: "Esito del confronto dell'elemento con il caso d'uso." },
                        motivazione: { type: "string", description: "Perché l'elemento ha questo esito, in poche frasi." },
                        citazioni: { type: "array", items: { type: "string" }, description: "Frasi copiate parola per parola dai testi." },
                      },
                      required: ["elemento", "esito", "motivazione", "citazioni"],
                      additionalProperties: false,
                    },
                  },
                  nonRiportati: {
                    type: "array",
                    items: { type: "string" },
                    description: "Passi (\"9\"), scenari alternativi (\"4a\") e scenari di errore (\"3b\") del caso d'uso che nessun elemento riporta.",
                  },
                },
                required: ["casoDUso", "elementi", "nonRiportati"],
                additionalProperties: false,
              },
            },
          },
          required: ["change", "giudizi"],
          additionalProperties: false,
        },
        async execute(input) {
          const richiesta = leggiRichiestaRapporto(input);
          const radice = risolviCartellaProgetto(ctx.location.directory, richiesta.progetto);
          const conclusa = await verifica.concludiVerifica(radice, richiesta.change, richiesta.giudizi);
          if (conclusa.stato !== "registrata") return { content: conclusa.testo };
          const { rapporto, riepilogo, file, nonTrovati } = conclusa;
          const registrata = relative(radice, file);
          return {
            content: [rapporto, "## Verifica registrata", "", `File: ${registrata}`, "", riepilogo, ""].join("\n"),
            metadata: { casiNonTrovati: nonTrovati, verifica: registrata },
          };
        },
      });
    });
    // decisione 04: il riepilogo entra nella sessione con session.synthetic e resume false, senza risvegliare il modello
    await ctx.command.transform((editor) => {
      editor.add({
        name: COMANDO_ULTIMA_VERIFICA,
        description: "Mostra il riepilogo dell'ultima verifica registrata, o dell'ultima verifica del change indicato, senza passare dal modello.",
        async execute({ sessionID, prompt }) {
          const testo = testoUltimaVerifica(await leggiVerifiche(ctx.location.directory), changeDelComando(prompt.text));
          await ctx.session.synthetic({ sessionID, text: testo, resume: false });
        },
      });
      // decisione 05: il controllo degli ingressi a richiesta, con lo stesso meccanismo e senza il Registro (RF-15)
      editor.add({
        name: COMANDO_CONTROLLO_INGRESSI,
        description: "Legge gli ingressi del progetto e mostra il riepilogo, senza avviare una verifica e senza passare dal modello.",
        async execute({ sessionID }) {
          const testo = await controllaIngressi(ctx.location.directory);
          await ctx.session.synthetic({ sessionID, text: testo, resume: false });
        },
      });
    });
    // decisione 04: il gancio dei permessi rifiuta con il motivo le scritture del codice finché un change è bloccato
    await ctx.permission.hook("evaluate", async (valutazione) => {
      const rifiuto = await controllaScrittura(ctx.location.directory, { azione: valutazione.action, risorse: valutazione.resources });
      if (rifiuto === undefined) return;
      valutazione.effect = rifiuto.effect;
      valutazione.message = rifiuto.message;
    });
  },
});

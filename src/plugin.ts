// Plugin di SpecCheck per OpenCode 2.
// Registra gli strumenti usati dalla skill speccheck-confronto e lo strumento speccheck_stato,
// che conferma il caricamento. È l'unico file che usa l'interfaccia dei plugin di OpenCode.

import { Plugin } from "@opencode/plugin";
import { VERSIONE, descriviStato } from "./stato.ts";
import { componiRapporto, casiNonTrovati, preparaConfronto, validaEsiti, ESITI } from "./confronto.ts";
import { leggiProgetto, risolviCartellaProgetto, scriviRapporto } from "./file-progetto.ts";
import { leggiRichiestaConfronto, leggiRichiestaRapporto } from "./richieste.ts";

const PROGETTO = {
  type: "string",
  description: "Cartella del progetto, relativa a quella aperta in OpenCode: contiene casi-d-uso/ e openspec/. Predefinita: \".\".",
} as const;

const CHANGE = {
  type: "string",
  description: "Nome del change di OpenSpec, cioè della cartella in openspec/changes/.",
} as const;

export default Plugin.define({
  id: "speccheck",
  async setup(ctx) {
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
          "Primo passo della skill speccheck-confronto. Legge i casi d'uso di casi-d-uso/ e proposal.md e design.md del change di OpenSpec, e restituisce le istruzioni e i testi per giudicare ogni caso d'uso.",
        input: {
          type: "object",
          properties: { progetto: PROGETTO, change: CHANGE },
          required: ["change"],
          additionalProperties: false,
        },
        async execute(input) {
          const richiesta = leggiRichiestaConfronto(input);
          const cartella = risolviCartellaProgetto(ctx.location.directory, richiesta.progetto);
          const { casi, change } = await leggiProgetto(cartella, richiesta.change);
          return { content: preparaConfronto(casi, change) };
        },
      });

      editor.add({
        name: "speccheck_rapporto_confronto",
        description:
          "Ultimo passo della skill speccheck-confronto. Riceve un esito per ogni caso d'uso, lo controlla, scrive il rapporto speccheck.md nella cartella del change e lo restituisce, con l'elenco dei casi d'uso non trovati.",
        input: {
          type: "object",
          properties: {
            progetto: PROGETTO,
            change: CHANGE,
            esiti: {
              type: "array",
              description: "Un esito per ogni caso d'uso.",
              items: {
                type: "object",
                properties: {
                  id: { type: "string", description: "Identificativo del caso d'uso, per esempio UC3." },
                  esito: { type: "string", enum: [...ESITI] },
                  motivazione: { type: "string", description: "Frase citata da proposal.md o design.md, oppure che cosa manca." },
                },
                required: ["id", "esito", "motivazione"],
                additionalProperties: false,
              },
            },
          },
          required: ["change", "esiti"],
          additionalProperties: false,
        },
        async execute(input) {
          const richiesta = leggiRichiestaRapporto(input);
          const cartella = risolviCartellaProgetto(ctx.location.directory, richiesta.progetto);
          const { casi, change } = await leggiProgetto(cartella, richiesta.change);
          const esiti = validaEsiti(casi, richiesta.esiti);
          const rapporto = componiRapporto(change, casi, esiti);
          const file = await scriviRapporto(cartella, richiesta.change, rapporto);
          return {
            content: `${rapporto}\nRapporto scritto in ${file}.`,
            metadata: { casiNonTrovati: casiNonTrovati(casi, esiti).map((caso) => caso.id) },
          };
        },
      });
    });
  },
});

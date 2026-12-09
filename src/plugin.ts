// Plugin di SpecCheck per OpenCode 2.
// Registra lo strumento speccheck_stato, che conferma il caricamento, e il comando /speccheck-ultima-verifica (RV-35).

import { Plugin } from "@opencode/plugin";
import { VERSIONE, descriviStato } from "./stato.ts";
import { COMANDO_ULTIMA_VERIFICA, changeDelComando, testoUltimaVerifica } from "./ultima-verifica.ts";
import { leggiVerifiche } from "./verifiche.ts";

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
    });
  },
});

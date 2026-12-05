// Plugin di SpecCheck per OpenCode 2.
// Per ora registra solo lo strumento speccheck_stato, che conferma il caricamento.

import { Plugin } from "@opencode/plugin";
import { VERSIONE, descriviStato } from "./stato.ts";
import { leggiDiagramma } from "./diagramma.ts";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export default Plugin.define({
  id: "speccheck",
  async setup(ctx) {
    // Prova della decisione 03: legge prova-mermaid.mmd del progetto e scrive l'esito in .speccheck/.
    const cartella = ctx.location.directory;
    let esito: object;
    try {
      const testo = await readFile(path.join(cartella, "prova-mermaid.mmd"), "utf8");
      esito = { esito: "letto", lettura: await leggiDiagramma(testo) };
    } catch (errore) {
      esito = { esito: "errore", messaggio: String(errore) };
    }
    await mkdir(path.join(cartella, ".speccheck"), { recursive: true });
    await writeFile(path.join(cartella, ".speccheck", "prova-mermaid.json"), JSON.stringify(esito, null, 2) + "\n");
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
  },
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Plugin } from "@opencode/plugin";
import plugin from "../src/plugin.ts";
import { esitoComplessivo } from "../src/confronto.ts";
import { ESITI_ELEMENTO } from "../src/esito-caso-d-uso.ts";

// La skill speccheck-confronto guida il modello con frasi che dipendono dal codice: quanti sono gli esiti di un
// elemento, i nomi dei due strumenti e la frase dell'esito complessivo che ferma l'implementazione. Se il codice
// cambia e la skill no, il modello sceglie esiti che il secondo strumento rifiuta, chiama strumenti che non esistono
// o non riconosce il rapporto che gli dice di fermarsi. Questi test tengono la skill uguale al codice.
const skill = readFileSync(new URL("../.opencode/skills/speccheck-confronto/SKILL.md", import.meta.url), "utf8")
  .replaceAll("\r\n", "\n");
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");

const NUMERI = ["zero", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci"];

/** Nomi degli strumenti che il plugin registra, con un contesto minimo come in `plugin-schemi.test.ts`. */
async function strumentiRegistrati(): Promise<string[]> {
  const nomi: string[] = [];
  const contesto = {
    location: { directory: "/progetti/prova" },
    command: { transform: async () => {} },
    permission: { hook: async () => {} },
    tool: {
      transform: async (modifica: (editor: { add(strumento: { name: string }): void }) => void) => {
        modifica({ add: (strumento) => nomi.push(strumento.name) });
      },
    },
  };
  await plugin.setup(contesto as unknown as Plugin.Context);
  return nomi;
}

test("RF-52: la skill dice quanti sono gli esiti ammessi di un elemento collegato", () => {
  const parola = NUMERI[ESITI_ELEMENTO.length];
  assert.ok(parola, `nessuna parola per ${ESITI_ELEMENTO.length} esiti`);
  assert.match(skill, new RegExp(`uno solo dei ${parola} esiti ammessi`));
});

test("RV-2 decisione 04: gli strumenti che la skill fa chiamare sono registrati dal plugin", async () => {
  const citati = [...new Set(skill.match(/speccheck_[a-z_]+/g) ?? [])];
  assert.deepEqual(citati, ["speccheck_prepara_confronto", "speccheck_rapporto_confronto"]);
  const registrati = await strumentiRegistrati();
  for (const nome of citati) assert.ok(registrati.includes(nome), `la skill cita ${nome}, che il plugin non registra`);
});

test("RV-2: la skill e il README riconoscono le frasi dell'esito complessivo del rapporto", () => {
  // esitoComplessivo chiude ogni rapporto: senza casi d'uso confrontati non si può procedere
  const ferma = esitoComplessivo([]).replace(/^.*\. /, "").replace(/\.$/, "");
  assert.equal(ferma, "Non procedere con l'implementazione");
  assert.ok(skill.includes(`«${ferma}»`), "la skill non cita la frase che ferma l'implementazione");
  assert.ok(readme.includes(`«${ferma}»`), "la guidance del README non cita la frase che ferma l'implementazione");
  const procede = esitoComplessivo([{ esito: "coperto", nonTrovato: false }]);
  assert.match(procede, /tutti i casi d'uso sono coperti/);
  assert.match(skill, /tutti i casi d'uso sono coperti/);
});

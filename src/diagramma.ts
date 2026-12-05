// Prova della decisione 03: il plugin installato importa mermaid da .opencode/speccheck/node_modules/
// e legge un diagramma dei casi d'uso, come modello-casi-d-uso/prova-formati/leggi-diagramma-mermaid.mjs (speccheck#1).
import mermaid from "mermaid";

export interface Lettura {
  attori: string[];
  casi: string[];
  relazioni: string[];
}

// Alcuni elenchi del parser sono Map, altri array.
const elenco = (valore: any): any[] => (valore instanceof Map ? [...valore.values()] : valore);

export async function leggiDiagramma(testo: string): Promise<Lettura> {
  await mermaid.parse(testo); // registra i tipi di diagramma e controlla la sintassi
  const { db } = (await mermaid.mermaidAPI.getDiagramFromText(testo)) as any;
  const attori = elenco(db.getActors());
  const casi = elenco(db.getUseCases());
  const nomi = new Map<string, string>([...attori, ...casi].map((e: any) => [e.id, e.label]));
  const nome = (id: string) => nomi.get(id) ?? id;
  return {
    attori: attori.map((a: any) => a.label),
    casi: casi.map((c: any) => c.label),
    relazioni: elenco(db.getRelationships()).map((r: any) => `${nome(r.source)} -> ${nome(r.target)}: ${r.type}`),
  };
}

// Verifica di un change per la skill speccheck-confronto (decisioni VE-2026-11-17.4 e 04). Il primo strumento prepara
// una richiesta di giudizio per ogni caso d'uso da cercare, con attori, relazioni e testo del caso d'uso e gli elementi
// collegati (RF-51, RQ-14, RF-145).
// Il modello giudica ogni elemento (RF-52-RF-54); il secondo strumento controlla il giudizio e calcola senza il modello
// l'esito del caso d'uso (RF-42, CV-3) e i casi d'uso non trovati nella proposta (RF-146).
// Una richiesta i cui testi superano il limite di dimensione non parte e il giudizio non è ottenuto (RF-58, decisione 04).
// Il controllo testuale delle citazioni (docs#215, punto 11) e il calcolo del limite (punto 12) stanno in moduli propri.

import { changeInesistente } from "./change-inesistente.ts";
import { PAROLE_MINIME_CITAZIONE, problemiCitazioni } from "./citazioni.ts";
import { elementiCollegati } from "./elementi-change.ts";
import { ESITI_ELEMENTO, esitoCasoDUso, type EsitoCasoDUso, type EsitoElementoCollegato } from "./esito-caso-d-uso.ts";
import { leggiIngressi, type IngressiLettiCompleti } from "./ingressi.ts";
import { controllaLimite } from "./limite-richiesta.ts";
import { NON_TROVATO_NELLA_PROPOSTA, unaRiga } from "./riepilogo-change.ts";
import { segnalazioniLettura, type SegnalazioniLettura } from "./segnalazioni-lettura.ts";

type TestoCasoDUso = NonNullable<IngressiLettiCompleti["casiDUso"]["testi"]>[number];
type Attore = NonNullable<IngressiLettiCompleti["casiDUso"]["attori"]>[number];
type Relazione = NonNullable<IngressiLettiCompleti["casiDUso"]["relazioni"]>[number];

/** Elemento delle specifiche collegato a un caso d'uso: `proposal.md`, `design.md` o l'identificativo di un requisito. */
export interface Elemento {
  readonly nome: string;
  readonly testo: string;
}

/** Richiesta di giudizio di un caso d'uso: il suo testo e i soli elementi collegati (RQ-14). */
export interface Richiesta {
  readonly casoDUso: string;
  /** Manca se nessun file dei casi d'uso ha il testo del caso d'uso: allora non si giudica. */
  readonly testo?: TestoCasoDUso;
  /** Attori e relazioni dei diagrammi che riguardano il caso d'uso, come li riceve il modello (RF-51). */
  readonly attoriERelazioni?: string;
  readonly elementi: readonly Elemento[];
  /**
   * Motivo per cui la richiesta non parte: i suoi testi superano il limite di dimensione (RF-58), oppure un documento
   * del change non si legge e un errore di lettura ha escluso dati (RF-66, A9; docs#215 punto 7).
   */
  readonly nonOttenuto?: string;
}

/**
 * Testi che la richiesta manda al modello, senza le istruzioni della skill: attori e relazioni, testo del caso d'uso ed
 * elementi collegati. Li contano il limite (docs#215, punto 12) e il controllo delle citazioni (punto 11).
 */
function testiDellaRichiesta(
  richiesta: Pick<Richiesta, "attoriERelazioni" | "elementi"> & { readonly testo: TestoCasoDUso },
): string[] {
  return [richiesta.attoriERelazioni ?? "", testoDelCasoDUso(richiesta.testo), ...richiesta.elementi.map((e) => e.testo)];
}

/** Una richiesta va al modello se il caso d'uso ha un testo, i documenti del change si leggono e i testi stanno nel limite. */
export function daGiudicare(richiesta: Richiesta): richiesta is Richiesta & { readonly testo: TestoCasoDUso } {
  return richiesta.testo !== undefined && richiesta.nonOttenuto === undefined;
}

export type LetturaPronta = {
  readonly stato: "pronta";
  readonly change: string;
  readonly richieste: readonly Richiesta[];
  readonly segnalazioni: SegnalazioniLettura;
};

export type LetturaConfronto = LetturaPronta | { readonly stato: "ferma"; readonly messaggio: string };

/** Giudizio del modello su un elemento collegato (RF-52, RF-54). */
export interface GiudizioElemento {
  readonly elemento: string;
  readonly esito: EsitoElementoCollegato;
  readonly motivazione: string;
  readonly citazioni: readonly string[];
}

/** Giudizio del modello su un caso d'uso: un giudizio per elemento e i passi o scenari non riportati (RF-53). */
export interface Giudizio {
  readonly casoDUso: string;
  readonly elementi: readonly GiudizioElemento[];
  readonly nonRiportati: readonly string[];
}

const DEFINIZIONI: Readonly<Record<EsitoElementoCollegato, string>> = {
  "coerente": "l'elemento tratta il caso d'uso e descrive lo stesso comportamento, con gli stessi attori, dati ed esiti.",
  "incoerente":
    "l'elemento tratta il caso d'uso ma descrive un comportamento diverso, per esempio un altro attore, un altro dato o un altro esito.",
  "non pertinente": "l'elemento non tratta il caso d'uso.",
  "non determinabile": "i testi non bastano per scegliere uno degli altri esiti.",
};

/**
 * Legge gli ingressi del progetto e prepara le richieste del change. Si ferma, con il messaggio da mostrare, se manca
 * la configurazione, se non è valida, se il change non è tra quelli letti o se non ha casi d'uso da cercare (RF-18,
 * RF-147, RF-148).
 */
export async function leggiPerConfronto(radice: string, change: string): Promise<LetturaConfronto> {
  const esito = await leggiIngressi(radice);
  if (esito.stato === "mancante") return { stato: "ferma", messaggio: esito.messaggio };
  if (esito.stato === "non valida") {
    return { stato: "ferma", messaggio: `La configurazione della verifica non è valida:\n- ${esito.errori.join("\n- ")}` };
  }
  const { ingressi } = esito;
  const letto = ingressi.change.find((c) => c.change === change);
  if (letto === undefined) return { stato: "ferma", messaggio: changeInesistente(change, ingressi.change) ?? "" };
  if (letto.casiUso.length === 0 && letto.nonLetti?.includes("proposal.md")) {
    return {
      stato: "ferma",
      messaggio: `Il change ${change} non ha casi d'uso da cercare: proposal.md non si legge (errore di lettura). Il confronto non si fa.`,
    };
  }
  if (letto.casiUso.length === 0) {
    return {
      stato: "ferma",
      messaggio:
        `Il change ${change} non ha casi d'uso da cercare: serve in proposal.md la sezione «Casi d'uso», con un titolo ` +
        "«### UCn Titolo» per caso d'uso. Il confronto non si fa.",
    };
  }
  const testi = ingressi.casiDUso.testi ?? [];
  const richieste = elementiCollegati(letto, ingressi.requisiti).map((collegati): Richiesta => {
    const testo = testi.find((t) => t.id === collegati.casoUso);
    const elementi: Elemento[] = [
      { nome: "proposal.md", testo: collegati.proposal.testo },
      // senza design.md il caso d'uso si giudica con gli elementi presenti
      ...(collegati.design === undefined ? [] : [{ nome: "design.md", testo: collegati.design.testo }]),
      ...collegati.requisiti.map((r) => ({
        nome: r.id,
        testo: [`${r.id} ${r.nome}`, r.testo, ...(r.scenari.length ? [`Scenari: ${r.scenari.join("; ")}.`] : [])].join("\n\n"),
      })),
    ];
    if (testo === undefined) return { casoDUso: collegati.casoUso, elementi };
    const { attori = [], relazioni = [] } = ingressi.casiDUso;
    const attoriERelazioni = testoAttoriERelazioni(collegati.casoUso, attori, relazioni);
    // contano i testi che la richiesta manda, senza le istruzioni (docs#215, punto 12)
    const limite = controllaLimite(testiDellaRichiesta({ attoriERelazioni, testo, elementi }));
    // un documento del change che non si legge ha escluso dati: «non giudicato», non «non trovato» (A9, docs#215 punto 7)
    const nonLetti = letto.nonLetti ?? [];
    const nonOttenuto = nonLetti.length
      ? `${nonLetti.join(" e ")} del change non si legge (errore di lettura)`
      : limite.stato === "non ottenuto"
        ? limite.motivo
        : undefined;
    return {
      casoDUso: collegati.casoUso,
      testo,
      attoriERelazioni,
      elementi,
      ...(nonOttenuto === undefined ? {} : { nonOttenuto }),
    };
  });
  return { stato: "pronta", change, richieste, segnalazioni: segnalazioniLettura(ingressi) };
}

/**
 * Attori e relazioni dei diagrammi per la richiesta di un caso d'uso (RF-51, docs#215 punti 1 e 12): le relazioni che
 * hanno il caso d'uso come estremo, nel verso del sorgente e senza ripetizioni tra file, e gli attori estremi di quelle
 * relazioni, con il nome se diverso dall'identificativo.
 */
export function testoAttoriERelazioni(casoDUso: string, attori: readonly Attore[], relazioni: readonly Relazione[]): string {
  const sue = relazioni.filter((r) => r.da === casoDUso || r.a === casoDUso);
  if (sue.length === 0) return "Nessuna relazione nei diagrammi.";
  const estremi = new Set(sue.flatMap((r) => [r.da, r.a]));
  const righeAttori = attori.filter((a) => estremi.has(a.id)).map((a) => (a.nome === a.id ? `- ${a.id}` : `- ${a.id}: ${a.nome}`));
  const righeRelazioni = [...new Set(sue.map((r) => `- ${r.tipo} da ${r.da} a ${r.a}`))];
  return ["Attori:", "", ...(righeAttori.length > 0 ? righeAttori : ["- nessuno"]), "", "Relazioni:", "", ...righeRelazioni].join("\n");
}

/**
 * Testo di un caso d'uso come lo riceve il modello: le parti lette una volta sola dal lettore del testo (docs#215,
 * «Lettore predefinito», punto 2), con i passi numerati e gli scenari alternativi e di errore che servono a RF-53 e alle
 * citazioni (RF-55). Il diagramma resta fuori: attori e relazioni arrivano a parte (RF-51). Le sezioni vuote non ci sono.
 */
function testoDelCasoDUso(testo: TestoCasoDUso): string {
  const sezioni: [string, string[]][] = [
    ["Descrizione", testo.voci.map((v) => `- ${v.nome}: ${v.testo}`)],
    ["Scenario principale", testo.passi.map((p) => `${p.numero}. ${p.testo}`)],
    ["Scenari alternativi", testo.scenariAlternativi.map((s) => `- ${s.id}. ${s.testo}`)],
    ["Scenari di errore", testo.scenariDiErrore.map((s) => `- ${s.id}. ${s.testo}`)],
    ["Relazioni", testo.relazioni === "" ? [] : [testo.relazioni]],
    ["Termini", testo.termini === "" ? [] : [testo.termini]],
  ];
  return sezioni
    .filter(([, righe]) => righe.length > 0)
    .map(([nome, righe]) => [`## ${nome}`, "", ...righe].join("\n"))
    .join("\n\n");
}

/** Materiale in Markdown per il modello: istruzioni e, per ogni caso d'uso, attori, relazioni, testo ed elementi collegati. */
export function preparaConfronto(lettura: LetturaPronta): string {
  const richiesteDaGiudicare = lettura.richieste.filter(daGiudicare);
  const righe: string[] = [
    `# Confronto di SpecCheck: change ${lettura.change}`,
    "",
    "## Istruzioni",
    "",
    `Per ognuno dei ${richiesteDaGiudicare.length} casi d'uso da giudicare, confronta il testo del caso d'uso con ciascuno dei suoi elementi collegati, uno alla volta. Giudica solo dai testi qui sotto.`,
    "",
    "Esiti ammessi per ogni elemento:",
    "",
    ...ESITI_ELEMENTO.map((esito) => `- \`${esito}\`: ${DEFINIZIONI[esito]}`),
    "",
    `Per ogni elemento scrivi la motivazione e almeno una citazione: una frase di almeno ${PAROLE_MINIME_CITAZIONE} parole copiata parola per parola dal testo dell'elemento o del caso d'uso.`,
    "In `nonRiportati` elenca i passi dello scenario principale (per esempio \"9\"), gli scenari alternativi (per esempio \"4a\") e gli scenari di errore (per esempio \"3b\") del caso d'uso che nessun elemento riporta; se non ce ne sono, un elenco vuoto.",
    "",
    "Poi chiama lo strumento `speccheck_rapporto_confronto` con un giudizio per ogni caso d'uso da giudicare, in questa forma:",
    "",
    "```json",
    JSON.stringify({
      giudizi: richiesteDaGiudicare.map((r) => ({
        casoDUso: r.casoDUso,
        elementi: r.elementi.map((e) => ({ elemento: e.nome, esito: "…", motivazione: "…", citazioni: ["…"] })),
        nonRiportati: [],
      })),
    }),
    "```",
    "",
  ];
  for (const richiesta of lettura.richieste) {
    const { testo } = richiesta;
    if (testo === undefined) {
      righe.push(`## ${richiesta.casoDUso}`, "", "Nessun file dei casi d'uso ha il testo di questo caso d'uso: non si giudica.", "");
      continue;
    }
    if (richiesta.nonOttenuto !== undefined) {
      righe.push(`## ${testo.id} ${testo.nome}`, "", `Giudizio non ottenuto: ${richiesta.nonOttenuto}. Non si giudica.`, "");
      continue;
    }
    righe.push(`## ${testo.id} ${testo.nome}`, "");
    if (richiesta.attoriERelazioni !== undefined) righe.push("### Attori e relazioni dai diagrammi", "", richiesta.attoriERelazioni, "");
    righe.push(`### Testo del caso d'uso (${testo.file})`, "", abbassaTitoli(testoDelCasoDUso(testo), 3), "");
    righe.push("### Elementi collegati", "");
    for (const elemento of richiesta.elementi) righe.push(`#### ${elemento.nome}`, "", abbassaTitoli(elemento.testo, 4), "");
  }
  return righe.join("\n").trimEnd() + "\n";
}

// Recinti dei blocchi di codice come nella Lettura delle specifiche (decisione 01, OpenSpec 2.1.1).
const APERTURA_BLOCCO = /^\s*(`{3,}|~{3,})(.*)/;
const CHIUSURA_BLOCCO = /^\s*(`{3,}|~{3,})\s*$/;

/**
 * Abbassa di livello i titoli Markdown, così i file inclusi restano sotto la propria sezione. Le righe dei blocchi di
 * codice restano come sono: il blocco si chiude solo con lo stesso carattere e un recinto lungo almeno quanto
 * l'apertura, e una riga come ```` ```npm test``` ```` è codice in linea, non un'apertura. Le righe si dividono anche
 * su CRLF e sul solo ritorno carrello, come nella Lettura delle specifiche e nei lettori dei casi d'uso.
 */
function abbassaTitoli(testo: string, livelli: number): string {
  const prefisso = "#".repeat(livelli);
  let aperto: { carattere: string; lunghezza: number } | undefined;
  return testo
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((riga) => {
      if (aperto !== undefined) {
        const chiusura = CHIUSURA_BLOCCO.exec(riga);
        if (chiusura && chiusura[1]![0] === aperto.carattere && chiusura[1]!.length >= aperto.lunghezza) aperto = undefined;
        return riga;
      }
      const apertura = APERTURA_BLOCCO.exec(riga);
      if (apertura && !(apertura[1]![0] === "`" && apertura[2]!.includes("`"))) {
        aperto = { carattere: apertura[1]![0]!, lunghezza: apertura[1]!.length };
        return riga;
      }
      return /^#{1,6} /.test(riga) ? prefisso + riga : riga;
    })
    .join("\n");
}

function eOggetto(valore: unknown): valore is Record<string, unknown> {
  return typeof valore === "object" && valore !== null && !Array.isArray(valore);
}

/** Esito del controllo di una risposta, caso d'uso per caso d'uso (decisione 04, tentativi del giudizio). */
export interface ControlloGiudizi {
  /** Giudizi accettati, nell'ordine delle richieste. */
  readonly accettati: Giudizio[];
  /** Problemi dei casi d'uso da giudicare il cui giudizio non è accettato: contano come una risposta (RF-56). */
  readonly problemi: ReadonlyMap<string, readonly string[]>;
  /** Voci che non riguardano un caso d'uso da giudicare: non contano e non fermano le altre. */
  readonly nonAttribuibili: readonly string[];
}

/**
 * Controlla la risposta del modello caso d'uso per caso d'uso: per ogni caso d'uso da giudicare, ogni elemento della
 * richiesta una e una sola volta, un esito ammesso, una motivazione e almeno una citazione, e passi e scenari non
 * riportati che esistono nel testo del caso d'uso (RF-53, RF-55, docs#215 punto 10). Ogni citazione deve comparire nei
 * testi della richiesta di quel caso d'uso e avere almeno 3 parole (punto 11). Due giudizi dello stesso caso d'uso
 * sono un problema di quel caso d'uso; un caso d'uso senza giudizio nella risposta non compare. Le voci dei casi d'uso
 * in `chiusi` (già giudicati, con la descrizione) si ignorano. Una risposta che non è un elenco si rifiuta.
 */
export function controllaGiudizi(
  richieste: readonly Richiesta[],
  risposta: unknown,
  chiusi: ReadonlyMap<string, string> = new Map(),
): ControlloGiudizi {
  if (!Array.isArray(risposta)) {
    throw new Error("I giudizi devono essere un elenco di oggetti { casoDUso, elementi, nonRiportati }");
  }
  const richiesteDaGiudicare = richieste.filter(daGiudicare);
  const nonAttribuibili: string[] = [];
  const problemi = new Map<string, string[]>();
  const perCaso = new Map<string, Giudizio>();

  risposta.forEach((voce: unknown, i) => {
    const posizione = `giudizio ${i + 1}`;
    if (!eOggetto(voce)) {
      nonAttribuibili.push(`${posizione}: non è un oggetto`);
      return;
    }
    const chiuso = chiusi.get(String(voce["casoDUso"]));
    if (chiuso !== undefined) {
      nonAttribuibili.push(`${posizione}: ${String(voce["casoDUso"])} ${chiuso}: questo giudizio si ignora`);
      return;
    }
    const richiesta = richiesteDaGiudicare.find((r) => r.casoDUso === voce["casoDUso"]);
    if (richiesta === undefined) {
      nonAttribuibili.push(`${posizione}: il caso d'uso ${String(voce["casoDUso"])} non è tra quelli da giudicare`);
      return;
    }
    const id = richiesta.casoDUso;
    const delCaso = problemi.get(id) ?? [];
    problemi.set(id, delCaso);
    if (perCaso.has(id) || delCaso.length > 0) {
      perCaso.delete(id);
      delCaso.push(`${posizione}: ${id} ha già un giudizio`);
      return;
    }
    const elementi = validaElementi(id, richiesta, voce["elementi"], delCaso);
    const nonRiportati = voce["nonRiportati"];
    if (!Array.isArray(nonRiportati) || !nonRiportati.every((n) => typeof n === "string" && n.trim() !== "")) {
      delCaso.push(`${id}: «nonRiportati» deve essere un elenco di passi e scenari, anche vuoto`);
    } else {
      const ammessi = passiEScenari(richiesta.testo);
      for (const n of nonRiportati as string[]) {
        if (!ammessi.has(n.trim())) {
          delCaso.push(`${id}: «nonRiportati» cita «${n.trim()}», che non è un passo né uno scenario alternativo o di errore del caso d'uso`);
        }
      }
    }
    if (delCaso.length === 0) {
      perCaso.set(id, { casoDUso: id, elementi, nonRiportati: (nonRiportati as string[]).map((n) => n.trim()) });
    }
  });

  for (const [id, delCaso] of problemi) if (delCaso.length === 0) problemi.delete(id);
  const accettati = richiesteDaGiudicare.map((r) => perCaso.get(r.casoDUso)).filter((g) => g !== undefined);
  return { accettati, problemi, nonAttribuibili };
}

/**
 * Controlla la risposta del modello in una volta sola, come `controllaGiudizi`, e la rifiuta tutta se un caso d'uso da
 * giudicare manca o ha un problema, o se una voce non riguarda un caso d'uso da giudicare. Restituisce i giudizi
 * nell'ordine delle richieste.
 */
export function validaGiudizi(richieste: readonly Richiesta[], risposta: unknown): Giudizio[] {
  const { accettati, problemi, nonAttribuibili } = controllaGiudizi(richieste, risposta);
  const mancanti = richieste
    .filter(daGiudicare)
    .filter((r) => !problemi.has(r.casoDUso) && !accettati.some((g) => g.casoDUso === r.casoDUso))
    .map((r) => `manca il giudizio di ${r.casoDUso}`);
  const tutti = [...nonAttribuibili, ...[...problemi.values()].flat(), ...mancanti];
  if (tutti.length > 0) throw new Error(`Giudizi non validi:\n- ${tutti.join("\n- ")}`);
  return accettati;
}

/** Numeri dei passi dello scenario principale e identificativi degli scenari alternativi e di errore del testo inviato (RF-53). */
function passiEScenari(testo: TestoCasoDUso): Set<string> {
  return new Set([
    ...testo.passi.map((p) => String(p.numero)),
    ...testo.scenariAlternativi.map((s) => s.id),
    ...testo.scenariDiErrore.map((s) => s.id),
  ]);
}

/** Giudizi degli elementi di un caso d'uso, nell'ordine della richiesta; i problemi si aggiungono a `problemi`. */
function validaElementi(
  id: string,
  richiesta: Richiesta & { readonly testo: TestoCasoDUso },
  valore: unknown,
  problemi: string[],
): GiudizioElemento[] {
  if (!Array.isArray(valore)) {
    problemi.push(`${id}: «elementi» deve essere un elenco`);
    return [];
  }
  const nomi = richiesta.elementi.map((e) => e.nome);
  const perNome = new Map<string, GiudizioElemento>();
  const visti = new Set<string>();
  for (const voce of valore as unknown[]) {
    const nome = eOggetto(voce) ? voce["elemento"] : undefined;
    if (!eOggetto(voce) || typeof nome !== "string" || !nomi.includes(nome)) {
      problemi.push(`${id}: l'elemento ${String(nome)} non è tra quelli collegati (${nomi.join(", ")})`);
      continue;
    }
    if (visti.has(nome)) {
      problemi.push(`${id}: l'elemento ${nome} ha già un giudizio`);
      continue;
    }
    visti.add(nome);
    const { esito, motivazione, citazioni } = voce;
    const valide = Array.isArray(citazioni) ? citazioni.filter((c): c is string => typeof c === "string" && c.trim() !== "") : [];
    if (!(ESITI_ELEMENTO as readonly unknown[]).includes(esito)) {
      problemi.push(`${id}, ${nome}: "${String(esito)}" non è un esito ammesso (${ESITI_ELEMENTO.join(", ")})`);
    } else if (typeof motivazione !== "string" || motivazione.trim() === "") {
      problemi.push(`${id}, ${nome}: manca la motivazione`);
    } else if (valide.length === 0) {
      problemi.push(`${id}, ${nome}: serve almeno una citazione`);
    } else {
      const citazioniErrate = problemiCitazioni(valide, testiDellaRichiesta(richiesta));
      problemi.push(...citazioniErrate.map((problema) => `${id}, ${nome}: ${problema}`));
      const giudizio = { elemento: nome, esito: esito as EsitoElementoCollegato, motivazione: motivazione.trim() };
      if (citazioniErrate.length === 0) perNome.set(nome, { ...giudizio, citazioni: valide.map((c) => c.trim()) });
    }
  }
  for (const nome of nomi.filter((n) => !visti.has(n))) problemi.push(`${id}: manca il giudizio dell'elemento ${nome}`);
  return nomi.map((n) => perNome.get(n)).filter((g) => g !== undefined);
}

/** Esito di un caso d'uso nel rapporto, calcolato senza il modello. */
export interface EsitoConfronto {
  readonly casoDUso: string;
  readonly titolo: string;
  readonly esito: EsitoCasoDUso;
  /** Non trovato nella proposta: né `proposal.md` né `design.md` lo trattano (RF-146). */
  readonly nonTrovato: boolean;
  readonly giudizio?: Giudizio;
  /** Motivo del giudizio non ottenuto: testi oltre il limite di dimensione (RF-58) o documento che non si legge (RF-66). */
  readonly nonOttenuto?: string;
}

/** Esiti dei casi d'uso dai giudizi accettati: regola di A9 (RF-42) e casi d'uso non trovati nella proposta (RF-146). */
export function calcolaEsiti(richieste: readonly Richiesta[], giudizi: readonly Giudizio[]): EsitoConfronto[] {
  return richieste.map((richiesta) => {
    const giudizio = giudizi.find((g) => g.casoDUso === richiesta.casoDUso);
    const base = {
      casoDUso: richiesta.casoDUso,
      titolo: richiesta.testo?.nome ?? "",
      ...(richiesta.nonOttenuto === undefined ? {} : { nonOttenuto: richiesta.nonOttenuto }),
    };
    if (giudizio === undefined) return { ...base, esito: esitoCasoDUso(richiesta.elementi.length), nonTrovato: false };
    const esito = esitoCasoDUso(richiesta.elementi.length, {
      esitiElementi: giudizio.elementi.map((e) => e.esito),
      nonRiportati: giudizio.nonRiportati,
    });
    // solo i documenti del change: senza design.md basta proposal.md
    const nonTrovato = ["proposal.md", "design.md"]
      .filter((nome) => richiesta.elementi.some((e) => e.nome === nome))
      .every((nome) => giudizio.elementi.find((e) => e.elemento === nome)?.esito === "non pertinente");
    return { ...base, esito, nonTrovato, giudizio };
  });
}

/** Controlla i giudizi, calcola gli esiti e compone il rapporto; restituisce anche i casi d'uso non trovati. */
export function concludiConfronto(lettura: LetturaPronta, risposta: unknown): { rapporto: string; nonTrovati: string[] } {
  const esiti = calcolaEsiti(lettura.richieste, validaGiudizi(lettura.richieste, risposta));
  return { rapporto: componiRapporto(lettura, esiti), nonTrovati: esiti.filter((e) => e.nonTrovato).map((e) => e.casoDUso) };
}

/**
 * Rapporto in Markdown: casi d'uso non trovati nella proposta, esiti con i giudizi degli elementi, segnalazioni della
 * lettura ed esito complessivo.
 */
export function componiRapporto(lettura: LetturaPronta, esiti: readonly EsitoConfronto[]): string {
  const nonTrovati = esiti.filter((e) => e.nonTrovato);
  const righe: string[] = [
    `# Rapporto di SpecCheck: change ${lettura.change}`,
    "",
    `Casi d'uso cercati, dalla sezione «Casi d'uso» di proposal.md: ${esiti.length}.`,
    "",
    "## Casi d'uso non trovati nella proposta",
    "",
    ...(nonTrovati.length
      ? nonTrovati.map((e) => `- **${nomeCaso(e)}**: ${NON_TROVATO_NELLA_PROPOSTA}, né proposal.md né design.md lo trattano.`)
      : ["Nessuno."]),
    "",
    "## Esiti",
    "",
  ];
  for (const e of esiti) {
    righe.push(`### ${nomeCaso(e)}: ${e.esito}`, "");
    if (e.giudizio === undefined) {
      righe.push(
        e.nonOttenuto === undefined
          ? "Nessun file dei casi d'uso ha il testo di questo caso d'uso: non è stato giudicato."
          : `Giudizio non ottenuto: ${e.nonOttenuto}. Il caso d'uso non è stato giudicato.`,
        "",
      );
      continue;
    }
    for (const g of e.giudizio.elementi) {
      const citazioni = g.citazioni.map((c) => `«${unaRiga(c)}»`).join(", ");
      righe.push(`- ${g.elemento}: ${g.esito}. ${unaRiga(g.motivazione)} Citazioni: ${citazioni}.`);
    }
    if (e.giudizio.nonRiportati.length) righe.push(`- Passi e scenari non riportati: ${e.giudizio.nonRiportati.join(", ")}.`);
    righe.push("");
  }
  const { discrepanze, avvisi } = lettura.segnalazioni;
  righe.push("## Segnalazioni della lettura", "");
  if (discrepanze.length === 0 && avvisi.length === 0) righe.push("Nessuna.");
  for (const d of discrepanze) righe.push(`- ${d.gravita}: ${d.tipo}: ${d.descrizione}`);
  for (const a of avvisi) righe.push(`- avviso: ${a}`);
  righe.push("", esitoComplessivo(esiti, discrepanze.length));
  return righe.join("\n") + "\n";
}

function nomeCaso(e: EsitoConfronto): string {
  return e.titolo ? `${e.casoDUso} ${e.titolo}` : e.casoDUso;
}

/**
 * Si può procedere solo se c'è almeno un caso d'uso, tutti i casi d'uso sono coperti e la lettura non ha discrepanze.
 * Un caso d'uso non trovato nella proposta è mancante; ogni altro esito diverso da «coperto» è da controllare.
 */
export function esitoComplessivo(esiti: readonly Pick<EsitoConfronto, "esito" | "nonTrovato">[], discrepanze = 0): string {
  const mancanti = esiti.filter((e) => e.nonTrovato).length;
  const daControllare = esiti.filter((e) => !e.nonTrovato && e.esito !== "coperto").length;
  if (esiti.length > 0 && mancanti === 0 && daControllare === 0 && discrepanze === 0) {
    return "Esito: tutti i casi d'uso sono coperti. Si può procedere con l'implementazione.";
  }
  const parti: string[] = [];
  if (esiti.length === 0) parti.push("nessun caso d'uso confrontato");
  if (mancanti > 0) parti.push(mancanti === 1 ? "1 caso d'uso mancante" : `${mancanti} casi d'uso mancanti`);
  if (daControllare > 0) {
    parti.push(daControllare === 1 ? "1 caso d'uso da controllare" : `${daControllare} casi d'uso da controllare`);
  }
  if (discrepanze > 0) {
    parti.push(discrepanze === 1 ? "1 discrepanza della lettura" : `${discrepanze} discrepanze della lettura`);
  }
  return `Esito: ${parti.join(", ")}. Non procedere con l'implementazione.`;
}

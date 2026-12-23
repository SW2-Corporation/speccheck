// Lettura delle specifiche di OpenSpec (progettazione speccheck#12 e #139, decisione 01): requisiti delle specifiche principali
// e delta dei change non archiviati, `proposal.md` e `design.md` dei change. Il nome di un requisito comincia con il suo
// identificativo; la descrizione può dichiarare casi d'uso e tipo, solo in italiano.

export type TipoRequisito = "funzionale" | "qualità" | "prestazionale" | "vincolo";

/** Operazione di un requisito in una specifica delta (decisione 05): sezioni ADDED, MODIFIED, REMOVED e RENAMED. */
export type Operazione = "aggiunto" | "modificato" | "rimosso" | "rinominato";

/**
 * Requisito letto da un titolo `###`, come in OpenSpec 2.1.1 (decisione 01): nelle specifiche principali ogni titolo
 * della sezione `## Requirements`, con o senza `Requirement:`; nelle sezioni ADDED e MODIFIED delle delta solo
 * `### Requirement:`.
 */
export interface Requisito {
  readonly id: string;
  readonly nome: string;
  /**
   * Righe prima del primo titolo, come in OpenSpec 2.1.1: senza righe vuote, blocchi di codice, righe `**…**:` e righe
   * dei casi d'uso e del tipo.
   */
  readonly testo: string;
  /** Nomi degli scenari `#### Scenario:` che hanno un contenuto. */
  readonly scenari: readonly string[];
  /** `funzionale` se la descrizione non lo dichiara. */
  readonly tipo: TipoRequisito;
  readonly casiUso: readonly string[];
  readonly capacita: string;
  /** Nome del change, solo per le specifiche delta. */
  readonly change?: string;
  /** Solo per le specifiche delta: sezione ADDED o MODIFIED (decisione 05). */
  readonly operazione?: Extract<Operazione, "aggiunto" | "modificato">;
  /** Percorso relativo alla radice del progetto verificato, con la barra in avanti. */
  readonly file: string;
  readonly riga: number;
}

/**
 * Requisito rimosso o rinominato da una specifica delta (decisione 05). Un requisito rimosso ha solo identificativo,
 * change, file e riga; uno rinominato ha anche il nome di `TO:`. Il testo resta quello delle specifiche principali, o
 * quello del MODIFIED dello stesso change: lo ricava chi calcola i requisiti in vigore.
 */
export interface RequisitoRimossoORinominato {
  readonly id: string;
  readonly operazione: Extract<Operazione, "rimosso" | "rinominato">;
  /** Solo per un requisito rinominato: il nome di `TO:` senza l'identificativo. */
  readonly nome?: string;
  readonly capacita: string;
  readonly change: string;
  /** Percorso relativo alla radice del progetto verificato, con la barra in avanti. */
  readonly file: string;
  /** Riga del titolo `### Requirement:` in REMOVED, della riga `FROM:` in RENAMED. */
  readonly riga: number;
}

export interface ErroreLettura {
  readonly file: string;
  readonly riga: number;
  readonly motivo: string;
}

export interface SpecificheLette {
  readonly requisiti: readonly Requisito[];
  /** Requisiti delle sezioni REMOVED e RENAMED delle specifiche delta; vuoto per le specifiche principali. */
  readonly rimossiORinominati: readonly RequisitoRimossoORinominato[];
  readonly errori: readonly ErroreLettura[];
}

export interface Contesto {
  readonly file: string;
  readonly capacita: string;
  /** Presente per le specifiche delta di un change. */
  readonly change?: string;
}

const TIPI: readonly TipoRequisito[] = ["funzionale", "qualità", "prestazionale", "vincolo"];

const TITOLO = /^(#{1,6})\s+(.*?)\s*$/;
const REQUISITO = /^Requirement:\s*(.*)$/i;
const ID_REQUISITO = /^([A-Z]+-\d+)(?:\s+(.*))?$/;
const ID_CASO = /^[A-Z]+\d+(?:\.\d+)*$/;
const RIGA_CASI = /^casi d['’]uso\s*:\s*(.*)$/i;
const RIGA_TIPO = /^tipo\s*:\s*(.*)$/i;
const SEZIONE_DELTA = /^(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements$/i;
const SEZIONE_REQUISITI = /^Requirements$/i;
// righe `FROM:` e `TO:` della sezione RENAMED come in OpenSpec 2.1.1: elenco facoltativo, apici inversi facoltativi
const RIGA_RINOMINA = /^\s*[-*+]?\s*(FROM|TO):\s*`?###\s*Requirement:\s*(.+?)`?\s*$/;
const APERTURA = /^\s*(`{3,}|~{3,})(.*)/;
const CHIUSURA = /^\s*(`{3,}|~{3,})\s*$/;
const METADATO = /^\*\*[^*]+\*\*:/;
const SEZIONE_CASI = /^casi d['’]uso$/i;

interface Titolo {
  readonly livello: number;
  readonly testo: string;
  readonly indice: number;
}

/**
 * Righe dentro i blocchi di codice, righe del recinto comprese, con le regole di OpenSpec 2.1.1 (decisione 01): il
 * blocco si chiude solo con lo stesso carattere e un recinto almeno lungo quanto l'apertura, e una riga come
 * ```` ```npm test``` ```` è codice in linea, non un'apertura.
 */
function righeDiCodice(righe: readonly string[]): boolean[] {
  const maschera = righe.map(() => false);
  let aperto: { carattere: string; lunghezza: number } | undefined;
  righe.forEach((riga, indice) => {
    if (aperto === undefined) {
      const apertura = APERTURA.exec(riga);
      if (!apertura || (apertura[1]![0] === "`" && apertura[2]!.includes("`"))) return;
      aperto = { carattere: apertura[1]![0]!, lunghezza: apertura[1]!.length };
      maschera[indice] = true;
      return;
    }
    maschera[indice] = true;
    const chiusura = CHIUSURA.exec(riga);
    if (chiusura && chiusura[1]![0] === aperto.carattere && chiusura[1]!.length >= aperto.lunghezza) aperto = undefined;
  });
  return maschera;
}

/** Titoli Markdown del testo, esclusi quelli dentro i blocchi di codice. */
function titoli(righe: readonly string[], codice = righeDiCodice(righe)): Titolo[] {
  const trovati: Titolo[] = [];
  righe.forEach((riga, indice) => {
    const titolo = codice[indice] ? null : TITOLO.exec(riga);
    if (titolo) trovati.push({ livello: titolo[1]!.length, testo: titolo[2]!, indice });
  });
  return trovati;
}

/**
 * Titolo senza la chiusura `#` preceduta da uno spazio o da una tabulazione, come in OpenSpec 2.1.1 (decisione 01):
 * `### Requirement: REQ-1 Prestito ##` è il requisito «REQ-1 Prestito», mentre `C#` tiene il suo `#`.
 */
function senzaChiusura(titolo: string): string {
  return titolo.replace(/[ \t]+#+[ \t]*$/, "").trim();
}

/** Nome di uno scenario come in OpenSpec 2.1.1: titolo senza chiusura e senza il prefisso `Scenario:`, con qualunque maiuscola. */
function nomeScenario(titolo: string): string {
  return senzaChiusura(titolo).replace(/^Scenario:\s*/i, "").trim();
}

/**
 * Legge i requisiti di un file `spec.md`, principale o delta. In una delta legge anche i requisiti rimossi (titoli
 * `### Requirement:` della sezione REMOVED) e rinominati (coppie di righe `FROM:` e `TO:` della sezione RENAMED).
 */
export function leggiSpecifica(testo: string, contesto: Contesto): SpecificheLette {
  // Come OpenSpec 2.1.1: «\r\n» e il solo «\r» valgono come «\n».
  const righe = testo.replace(/\r\n?/g, "\n").split("\n");
  const codice = righeDiCodice(righe);
  const tutti = titoli(righe, codice);
  const requisiti: Requisito[] = [];
  const rimossiORinominati: RequisitoRimossoORinominato[] = [];
  const errori: ErroreLettura[] = [];
  const errore = (indice: number, motivo: string) => errori.push({ file: contesto.file, riga: indice + 1, motivo });

  let sezione = "";
  // OpenSpec 2.1.1 legge solo la prima sezione «Requirements» di una specifica principale
  let sezioniRequisiti = 0;
  tutti.forEach((titolo, posizione) => {
    if (titolo.livello === 2) {
      sezione = senzaChiusura(titolo.testo);
      if (SEZIONE_REQUISITI.test(sezione)) sezioniRequisiti++;
    }
    // in OpenSpec 2.1.1 un titolo di livello 1 chiude la sezione Requirements, non le sezioni delta
    if (titolo.livello === 1 && contesto.change === undefined) sezione = "";
    if (titolo.livello !== 3) return;
    const testoTitolo = senzaChiusura(titolo.testo);
    const intestazione = REQUISITO.exec(testoTitolo);
    let nomeRequisito: string;
    let operazione: string | undefined;
    if (contesto.change === undefined) {
      if (SEZIONE_REQUISITI.test(sezione) && sezioniRequisiti === 1) {
        nomeRequisito = intestazione ? intestazione[1]! : testoTitolo;
      } else {
        if (intestazione) errore(titolo.indice, "requisito fuori dalla sezione Requirements: OpenSpec 2.1.1 lo ignora");
        return;
      }
    } else {
      operazione = SEZIONE_DELTA.exec(sezione)?.[1]?.toUpperCase();
      // nella sezione RENAMED i requisiti stanno nelle righe FROM: e TO:, lette dopo i titoli
      if (operazione === "RENAMED") return;
      if (operazione === undefined) {
        if (intestazione) errore(titolo.indice, "requisito fuori dalle sezioni ADDED, MODIFIED, REMOVED o RENAMED");
        return;
      }
      if (!intestazione) {
        errore(titolo.indice, `titolo senza «Requirement:» nella sezione ${operazione}: OpenSpec 2.1.1 lo ignora: «${testoTitolo}»`);
        return;
      }
      nomeRequisito = intestazione[1]!;
    }
    const identificato = ID_REQUISITO.exec(nomeRequisito);
    if (!identificato) {
      errore(titolo.indice, `il nome del requisito non comincia con un identificativo: «${nomeRequisito}»`);
      return;
    }
    if (operazione === "REMOVED") {
      rimossiORinominati.push({ id: identificato[1]!, operazione: "rimosso", capacita: contesto.capacita,
        change: contesto.change!, file: contesto.file, riga: titolo.indice + 1 });
      return;
    }
    const successivo = tutti.slice(posizione + 1).find((t) => t.livello <= 3);
    const fine = successivo?.indice ?? righe.length;
    const fineTesto = tutti[posizione + 1]?.indice ?? righe.length;
    // uno scenario ha contenuto fino al titolo successivo di livello 1-4, come in OpenSpec 2.1.1
    const scenari = tutti.filter(
      (t, i) => t.indice > titolo.indice && t.indice < fine && t.livello === 4 &&
        righe.slice(t.indice + 1, tutti.slice(i + 1).find((s) => s.livello <= 4)?.indice ?? righe.length)
          .some((r) => r.trim() !== ""),
    );

    const descrizione: string[] = [];
    let casiUso: string[] = [];
    let tipo: TipoRequisito = "funzionale";
    let valido = true;
    for (let i = titolo.indice + 1; i < fineTesto; i++) {
      const riga = righe[i]!.trim();
      if (codice[i] || riga === "" || METADATO.test(riga)) continue;
      const casi = RIGA_CASI.exec(riga);
      const tipoRiga = RIGA_TIPO.exec(riga);
      if (casi) {
        casiUso = casi[1]!.split(",").map((id) => id.trim()).filter((id) => id !== "");
        for (const id of casiUso.filter((id) => !ID_CASO.test(id))) {
          errore(i, `identificativo di caso d'uso non valido: «${id}»`);
          valido = false;
        }
      } else if (tipoRiga) {
        const valore = tipoRiga[1]!.trim();
        const trovato = TIPI.find((nome) => nome === valore.toLowerCase());
        if (trovato === undefined) {
          errore(i, `tipo di requisito sconosciuto: «${valore}»`);
          valido = false;
        } else {
          tipo = trovato;
        }
      } else {
        descrizione.push(riga);
      }
    }
    // decisione 01: una dichiarazione non valida esclude il requisito; l'errore di lettura resta tra gli avvisi
    if (!valido) return;
    requisiti.push({
      id: identificato[1]!,
      nome: (identificato[2] ?? "").trim(),
      testo: descrizione.join("\n"),
      scenari: scenari.map((t) => nomeScenario(t.testo)),
      tipo,
      casiUso,
      capacita: contesto.capacita,
      ...(contesto.change === undefined
        ? {}
        : { change: contesto.change, operazione: operazione === "ADDED" ? ("aggiunto" as const) : ("modificato" as const) }),
      file: contesto.file,
      riga: titolo.indice + 1,
    });
  });
  if (contesto.change !== undefined) rimossiORinominati.push(...leggiRinominati(righe, codice, tutti, contesto, errore));
  return { requisiti, rimossiORinominati, errori };
}

/**
 * Requisiti rinominati di una specifica delta: in una sezione RENAMED ogni riga `FROM:` va seguita dalla sua riga `TO:`,
 * come in OpenSpec 2.1.1. Una riga senza la sua coppia, un nome senza identificativo o un `TO:` con un identificativo
 * diverso da quello di `FROM:` danno un errore di lettura (decisione 05). Un titolo di livello 1 non chiude la sezione.
 */
function leggiRinominati(
  righe: readonly string[],
  codice: readonly boolean[],
  tutti: readonly Titolo[],
  contesto: Contesto,
  errore: (indice: number, motivo: string) => void,
): RequisitoRimossoORinominato[] {
  const rinominati: RequisitoRimossoORinominato[] = [];
  const sezioni = new Map(tutti.filter((t) => t.livello === 2).map((t) => [t.indice, senzaChiusura(t.testo)]));
  let inRenamed = false;
  // riga FROM: in attesa della sua TO:; senza id se il nome di FROM: non ha un identificativo (errore già dato)
  let daRinominare: { readonly id?: string; readonly indice: number } | undefined;
  const fromSenzaTo = () => {
    if (daRinominare?.id !== undefined) errore(daRinominare.indice, "riga FROM: senza la sua riga TO: nella sezione RENAMED");
    daRinominare = undefined;
  };
  righe.forEach((riga, indice) => {
    const sezione = sezioni.get(indice);
    if (sezione !== undefined) {
      fromSenzaTo();
      inRenamed = SEZIONE_DELTA.exec(sezione)?.[1]?.toUpperCase() === "RENAMED";
      return;
    }
    const rinomina = inRenamed && !codice[indice] ? RIGA_RINOMINA.exec(riga) : null;
    if (!rinomina) return;
    const nome = senzaChiusura(rinomina[2]!);
    const identificato = ID_REQUISITO.exec(nome);
    if (!identificato) errore(indice, `il nome del requisito non comincia con un identificativo: «${nome}»`);
    if (rinomina[1] === "FROM") {
      fromSenzaTo();
      daRinominare = identificato ? { id: identificato[1]!, indice } : { indice };
      return;
    }
    if (daRinominare === undefined) {
      errore(indice, "riga TO: senza una riga FROM: prima, nella sezione RENAMED");
    } else if (identificato && daRinominare.id !== undefined) {
      if (identificato[1] !== daRinominare.id) {
        errore(indice, `il requisito rinominato cambia identificativo: da ${daRinominare.id} a ${identificato[1]}`);
      } else {
        rinominati.push({ id: daRinominare.id, operazione: "rinominato", nome: (identificato[2] ?? "").trim(),
          capacita: contesto.capacita, change: contesto.change!, file: contesto.file, riga: daRinominare.indice + 1 });
      }
    }
    daRinominare = undefined;
  });
  fromSenzaTo();
  return rinominati;
}

/** Testo e percorso di un file, relativo alla radice del progetto verificato e con la barra in avanti. */
export interface Documento {
  readonly file: string;
  readonly testo: string;
}

/** Avviso della lettura, che non è un errore: per esempio un change senza casi d'uso (RF-132). */
export interface Avviso {
  readonly change: string;
  readonly motivo: string;
}

export interface ChangeLetto {
  readonly change: string;
  /** Manca se il change non ha `proposal.md`, che resta un ingresso mancante (RF-29): il change non ha casi d'uso. */
  readonly proposal?: Documento;
  /** Manca se il change non ha `design.md`, che resta un ingresso mancante (RF-29). */
  readonly design?: Documento;
  /** Identificativi dei casi d'uso della sezione `## Casi d'uso` di `proposal.md`, nell'ordine e senza ripetizioni. */
  readonly casiUso: readonly string[];
  /**
   * Riga del primo titolo `###` di ogni caso d'uso di `casiUso`, nello stesso ordine: è la posizione della discrepanza
   * RF-131. C'è se il change ha `proposal.md`.
   */
  readonly righeCasiUso?: readonly number[];
  /**
   * `proposal.md` senza la sezione `## Casi d'uso`, dal suo titolo al titolo successivo di livello 1 o 2, con le righe
   * unite da a capo: è l'elemento collegato di RF-145. Senza la sezione è il testo intero; manca senza `proposal.md`.
   */
  readonly proposalSenzaCasiUso?: Documento;
  /** Documenti del change che ci sono ma non si leggono (errori di lettura, RF-30): il change si legge con gli altri. */
  readonly nonLetti?: readonly string[];
}

export interface LetturaChange {
  readonly change: ChangeLetto;
  readonly errori: readonly ErroreLettura[];
  readonly avvisi: readonly Avviso[];
}

/**
 * Legge `proposal.md` e `design.md` di un change, interi, e ricava i casi d'uso della sezione `## Casi d'uso` di
 * `proposal.md`: una sottosezione `###` per caso d'uso, con il titolo che comincia con l'identificativo (RF-129, RV-33).
 * Senza la sezione il risultato ha l'avviso «change senza casi d'uso» (RF-132). Di un documento che manca si legge
 * quello presente (RF-146): senza `proposal.md` il change non ha casi d'uso da cercare né l'avviso. Non legge il disco.
 */
export function leggiChange(change: string, proposal: Documento | undefined, design: Documento | undefined): LetturaChange {
  const conDesign = design === undefined ? {} : { design };
  if (proposal === undefined) return { change: { change, ...conDesign, casiUso: [] }, errori: [], avvisi: [] };
  const righe = proposal.testo.replace(/\r\n?/g, "\n").split("\n");
  const tutti = titoli(righe);
  const errori: ErroreLettura[] = [];
  const casiUso: string[] = [];
  const righeCasiUso: number[] = [];
  const inizio = tutti.findIndex((t) => t.livello === 2 && SEZIONE_CASI.test(t.testo));
  let fine = righe.length;
  if (inizio >= 0) {
    for (const titolo of tutti.slice(inizio + 1)) {
      if (titolo.livello <= 2) {
        fine = titolo.indice;
        break;
      }
      if (titolo.livello !== 3) continue;
      const id = titolo.testo.split(/\s+/)[0]!;
      if (!ID_CASO.test(id)) {
        errori.push({ file: proposal.file, riga: titolo.indice + 1, motivo: `il titolo non comincia con l'identificativo di un caso d'uso: «${titolo.testo}»` });
      } else if (!casiUso.includes(id)) {
        casiUso.push(id);
        righeCasiUso.push(titolo.indice + 1);
      }
    }
  }
  const senzaCasi = inizio >= 0 ? [...righe.slice(0, tutti[inizio]!.indice), ...righe.slice(fine)] : righe;
  return {
    change: {
      change,
      proposal,
      ...conDesign,
      casiUso,
      righeCasiUso,
      proposalSenzaCasiUso: { file: proposal.file, testo: senzaCasi.join("\n") },
    },
    errori,
    avvisi: inizio >= 0 ? [] : [{ change, motivo: "change senza casi d'uso" }],
  };
}

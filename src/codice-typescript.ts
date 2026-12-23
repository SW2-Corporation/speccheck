// Lettura del codice TypeScript (decisione 05): marcatori di tracciamento nei commenti e nei nomi dei test, con la
// parte di codice collegata (RF-27, RF-28, RV-14, A12), ed errori di lettura (RF-30, UC4.1 6b). Funzione pura: riceve
// testo e percorso di un file `.ts` e non legge il disco. Scorre il file una volta e distingue codice, commenti,
// stringhe, template ed espressioni regolari: le parentesi contano solo nel codice.

/** Parola chiave dei marcatori (A12): non è ancora concordata con Zucchetti, quindi sta in una costante sola. */
export const PAROLA_CHIAVE = "@req";

export interface ErroreLettura {
  readonly file: string;
  readonly riga: number;
  readonly motivo: string;
}

export type TipoMarcatore = "commento" | "test";

/** Marcatore con la parte di codice collegata, dalla prima all'ultima riga comprese (RF-28). */
export interface Marcatore {
  readonly requisito: string;
  readonly file: string;
  readonly riga: number;
  readonly tipo: TipoMarcatore;
  readonly primaRiga: number;
  readonly ultimaRiga: number;
}

export interface CodiceLetto {
  readonly marcatori: readonly Marcatore[];
  readonly errori: readonly ErroreLettura[];
}

// parola chiave, uno o più spazi, identificativo nella forma della decisione 01 (`REQ-12`)
const MARCATORE = new RegExp(`(?<![\\w@])${PAROLA_CHIAVE}[ \\t]+([A-Z]+-\\d+)(?![\\w-])`, "g");
// chiamata di un test: `test`, `it` o `describe`, anche con `.skip`, `.only` e `.todo`
const CHIAMATA_TEST = /(?<![\w$.])(?:test|it|describe)(?:[ \t]*\.[ \t]*(?:skip|only|todo))?\s*\(/g;
// parole dopo le quali `/` apre un'espressione regolare e non è una divisione
const PRIMA_DI_ESPRESSIONE = new Set([
  "return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await",
]);
const APERTE = "([{";
const CHIUSE = ")]}";

/** Stringa o template del file, con il contenuto tra i delimitatori. `intera`: senza sostituzioni `${`. */
interface Letterale {
  readonly inizio: number;
  fine: number;
  intera: boolean;
}

interface Analisi {
  /** Testo con i commenti al posto di spazi e il contenuto di stringhe, template ed espressioni regolari al posto di `0`. */
  readonly codice: string;
  readonly commenti: readonly { readonly inizio: number; readonly fine: number }[];
  readonly letterali: ReadonlyMap<number, Letterale>;
}

/**
 * Prima passata: separa codice, commenti, stringhe, template ed espressioni regolari. Le righe restano al loro posto.
 * Restituisce un errore se una stringa, un commento, un template o una parentesi restano aperti (UC4.1, 6b).
 */
function analizza(testo: string): Analisi | { readonly errore: number; readonly motivo: string } {
  const n = testo.length;
  const codice = [...testo];
  const commenti: { inizio: number; fine: number }[] = [];
  const letterali = new Map<number, Letterale>();
  const aperte: number[] = [];
  const sostituzioni: { graffe: number; template: Letterale }[] = [];
  let template: Letterale | null = null;
  let ultimo = "";
  let parola = "";
  const maschera = (da: number, a: number, con: string) => {
    for (let k = da; k < a; k++) if (testo[k] !== "\n") codice[k] = con;
  };
  const operando = () => {
    ultimo = "0";
    parola = "";
  };
  let i = 0;
  while (i < n) {
    const c = testo[i] as string;
    if (template) {
      if (c === "\\") {
        maschera(i, i + 2, "0");
        i += 2;
      } else if (c === "`") {
        maschera(i, i + 1, "0");
        template.fine = i + 1;
        letterali.set(template.inizio, template);
        template = null;
        operando();
        i++;
      } else if (c === "$" && testo[i + 1] === "{") {
        maschera(i, i + 1, "0");
        template.intera = false;
        sostituzioni.push({ graffe: 0, template });
        aperte.push(i + 1);
        template = null;
        ultimo = "{";
        parola = "";
        i += 2;
      } else {
        maschera(i, i + 1, "0");
        i++;
      }
      continue;
    }
    const dopo = testo[i + 1];
    if (c === "/" && dopo === "/") {
      const aCapo = testo.indexOf("\n", i);
      const fine = aCapo === -1 ? n : aCapo;
      maschera(i, fine, " ");
      commenti.push({ inizio: i, fine });
      i = fine;
    } else if (c === "/" && dopo === "*") {
      const chiusura = testo.indexOf("*/", i + 2);
      if (chiusura === -1) return { errore: i, motivo: "commento non chiuso alla fine del file" };
      maschera(i, chiusura + 2, " ");
      commenti.push({ inizio: i, fine: chiusura + 2 });
      i = chiusura + 2;
    } else if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && testo[j] !== c && testo[j] !== "\n") j += testo[j] === "\\" ? 2 : 1;
      if (j >= n || testo[j] !== c) return { errore: i, motivo: "stringa non chiusa" };
      maschera(i, j + 1, "0");
      letterali.set(i, { inizio: i, fine: j + 1, intera: true });
      operando();
      i = j + 1;
    } else if (c === "`") {
      maschera(i, i + 1, "0");
      template = { inizio: i, fine: -1, intera: true };
      i++;
    } else if (c === "/" && espressioneAmmessa(ultimo, parola)) {
      const fine = fineEspressione(testo, i);
      if (fine === -1) {
        ultimo = c;
        parola = "";
        i++;
      } else {
        maschera(i, fine, "0");
        operando();
        i = fine;
      }
    } else if (APERTE.includes(c)) {
      aperte.push(i);
      const sostituzione = sostituzioni.at(-1);
      if (c === "{" && sostituzione) sostituzione.graffe++;
      ultimo = c;
      parola = "";
      i++;
    } else if (CHIUSE.includes(c)) {
      aperte.pop();
      const sostituzione = sostituzioni.at(-1);
      if (c === "}" && sostituzione && sostituzione.graffe === 0) {
        // chiude la sostituzione `${`: si torna al testo del template
        sostituzioni.pop();
        template = sostituzione.template;
      } else if (c === "}" && sostituzione) {
        sostituzione.graffe--;
      }
      ultimo = c;
      parola = "";
      i++;
    } else {
      if (/[\w$]/.test(c)) {
        parola = /[\w$]/.test(ultimo) ? parola + c : c;
        ultimo = c;
      } else if (!/\s/.test(c)) {
        ultimo = c;
        parola = "";
      }
      i++;
    }
  }
  if (template) return { errore: template.inizio, motivo: "template non chiuso alla fine del file" };
  const aperta = aperte[0];
  if (aperta !== undefined) return { errore: aperta, motivo: `parentesi «${testo[aperta]}» non chiusa alla fine del file` };
  return { codice: codice.join(""), commenti, letterali };
}

/** `/` apre un'espressione regolare all'inizio, dopo un operatore o una parentesi aperta, o dopo parole come `return`. */
function espressioneAmmessa(ultimo: string, parola: string): boolean {
  if (ultimo === "") return true;
  if (/[\w$]/.test(ultimo)) return PRIMA_DI_ESPRESSIONE.has(parola);
  return ultimo !== ")" && ultimo !== "]";
}

/** Indice dopo l'espressione regolare che comincia in `inizio`, flag compresi; -1 se la riga finisce prima. */
function fineEspressione(testo: string, inizio: number): number {
  let classe = false;
  let j = inizio + 1;
  while (j < testo.length) {
    const c = testo[j];
    if (c === "\n") return -1;
    if (c === "\\") j++;
    else if (classe && c === "]") classe = false;
    else if (c === "[") classe = true;
    else if (!classe && c === "/") break;
    j++;
  }
  if (j >= testo.length) return -1;
  j++;
  while (j < testo.length && /[a-z]/i.test(testo[j] as string)) j++;
  return j;
}

/** Primo carattere di codice da `da` in poi, saltando spazi e commenti; -1 se non ce n'è. */
function primoCodice(codice: string, da: number): number {
  for (let k = da; k < codice.length; k++) if (!/\s/.test(codice[k] as string)) return k;
  return -1;
}

/** Fine della parte che comincia in `inizio`: la prima riga alla cui fine sono chiuse le parentesi aperte da lì. */
function fineParte(codice: string, inizio: number): number {
  let aperte = 0;
  for (let k = inizio; k < codice.length; k++) {
    const c = codice[k] as string;
    if (APERTE.includes(c)) aperte++;
    else if (CHIUSE.includes(c) && aperte > 0) aperte--;
    else if (c === "\n" && aperte === 0) return k;
  }
  return codice.length;
}

/** Vero se il testo è fatto solo di decoratori: `@`, un nome ed eventuali argomenti tra parentesi. */
function soloDecoratori(parte: string): boolean {
  const decoratore = /\s*@[\w$.]+\s*/y;
  let k = 0;
  let trovati = 0;
  while (k < parte.length && /\S/.test(parte.slice(k))) {
    decoratore.lastIndex = k;
    if (!decoratore.test(parte)) return false;
    k = decoratore.lastIndex;
    if (parte[k] === "(") k = chiusura(parte, k) + 1;
    trovati++;
  }
  return trovati > 0;
}

/** Indice della parentesi che chiude quella in `apertura` (le parentesi del codice sono bilanciate). */
function chiusura(codice: string, apertura: number): number {
  let aperte = 0;
  for (let k = apertura; k < codice.length; k++) {
    const c = codice[k] as string;
    if (APERTE.includes(c)) aperte++;
    else if (CHIUSE.includes(c) && --aperte === 0) return k;
  }
  return codice.length - 1;
}

/**
 * Marcatori ed errori di lettura di un file `.ts` (decisione 05, sezione «Marcatori»). Un marcatore senza codice dopo
 * dà un errore e gli altri restano (RF-30); una stringa, un commento, un template o una parentesi non chiusi danno un
 * errore e il file si esclude, quindi senza marcatori (UC4.1, 6b).
 */
export function leggiCodiceTypeScript(testo: string, file: string): CodiceLetto {
  const inizioRiga = [0];
  for (let k = 0; k < testo.length; k++) if (testo[k] === "\n") inizioRiga.push(k + 1);
  const riga = (indice: number) => {
    let basso = 0;
    let alto = inizioRiga.length - 1;
    while (basso < alto) {
      const medio = Math.ceil((basso + alto) / 2);
      if ((inizioRiga[medio] as number) <= indice) basso = medio;
      else alto = medio - 1;
    }
    return basso + 1;
  };
  const analisi = analizza(testo);
  if ("errore" in analisi) return { marcatori: [], errori: [{ file, riga: riga(analisi.errore), motivo: analisi.motivo }] };
  const { codice, commenti, letterali } = analisi;
  const righe = testo.endsWith("\n") ? inizioRiga.length - 1 : inizioRiga.length;
  const trovati: { indice: number; marcatore?: Marcatore; errore?: ErroreLettura }[] = [];

  for (const commento of commenti) {
    const testoCommento = testo.slice(commento.inizio, commento.fine);
    for (const m of testoCommento.matchAll(MARCATORE)) {
      const indice = commento.inizio + m.index;
      const requisito = m[1] as string;
      const parte = parteDelCommento(codice, commento.inizio, commento.fine);
      if (parte === null) {
        const motivo = `marcatore ${PAROLA_CHIAVE} ${requisito} senza codice dopo, nel suo blocco o nel file`;
        trovati.push({ indice, errore: { file, riga: riga(indice), motivo } });
      } else {
        const [prima, ultima] = parte === "file" ? [1, righe] : [riga(parte[0]), riga(parte[1])];
        trovati.push({ indice, marcatore: { requisito, file, riga: riga(indice), tipo: "commento", primaRiga: prima, ultimaRiga: ultima } });
      }
    }
  }

  for (const chiamata of codice.matchAll(CHIAMATA_TEST)) {
    const parentesi = chiamata.index + chiamata[0].length - 1;
    const nome = letterali.get(primoCodice(codice, parentesi + 1));
    if (!nome?.intera) continue;
    const primaRiga = riga(chiamata.index);
    const ultimaRiga = riga(chiusura(codice, parentesi));
    for (const m of testo.slice(nome.inizio + 1, nome.fine - 1).matchAll(MARCATORE)) {
      const indice = nome.inizio + 1 + m.index;
      trovati.push({ indice, marcatore: { requisito: m[1] as string, file, riga: riga(indice), tipo: "test", primaRiga, ultimaRiga } });
    }
  }

  trovati.sort((a, b) => a.indice - b.indice);
  return {
    marcatori: trovati.flatMap((t) => (t.marcatore ? [t.marcatore] : [])),
    errori: trovati.flatMap((t) => (t.errore ? [t.errore] : [])),
  };
}

/**
 * Parte collegata al commento tra `inizio` e `fine` (tabella della decisione 05): «file» per un commento preceduto solo
 * da commenti e righe vuote, altrimenti gli indici di inizio e fine della parte; null se dopo non c'è codice nel blocco
 * o nel file. Una parte fatta solo di decoratori continua con la parte che segue.
 */
function parteDelCommento(codice: string, inizio: number, fine: number): "file" | readonly [number, number] | null {
  let da = primoCodice(codice, fine);
  if (da === -1 || CHIUSE.includes(codice[da] as string)) return null;
  if (codice.slice(0, inizio).trim() === "") return "file";
  const primo = da;
  let a = fineParte(codice, da);
  while (soloDecoratori(codice.slice(da, a))) {
    const seguente = primoCodice(codice, a);
    if (seguente === -1 || CHIUSE.includes(codice[seguente] as string)) break;
    da = seguente;
    a = fineParte(codice, da);
  }
  return [primo, Math.max(primo, a - 1)];
}

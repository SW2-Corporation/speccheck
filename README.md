# SpecCheck

SpecCheck è un'estensione di OpenCode che controlla la coincidenza tra i casi d'uso e i documenti di OpenSpec (`proposal.md`, `design.md`), prima che si passi all'implementazione.
È il prodotto di SW2 Corporation per il capitolato C9 di Zucchetti S.p.A., progetto didattico di Ingegneria del Software 2026/27, Università degli Studi di Padova.

Questo repository contiene il Proof of Concept: il codice del plugin in `src/` con i suoi test, la skill `speccheck-confronto`, la progettazione in `decisioni/`, il modello di scrittura dei casi d'uso in `modello-casi-d-uso/`, i progetti di prova in `esempi/` e lo script di installazione `installa.sh`.

## Strumenti e versioni

Le versioni sono fissate in `package.json` e `package-lock.json`. `npm ci` installa esattamente queste.

| Strumento | Uso | Versione |
|---|---|---|
| Node.js | Esecuzione di strumenti, test e OpenSpec | 26 (LTS) |
| npm | Installazione delle dipendenze | quella di Node.js 26 |
| OpenCode (`@opencode/cli`) | Agente di harness che carica il plugin | 2.3.2 |
| `@opencode/plugin` | Interfacce per scrivere plugin di OpenCode 2 | 2.3.2 |
| OpenSpec (`@fission-ai/openspec`) | Sistema di specifiche con cui SpecCheck si integra, usato nei progetti di prova | 2.1.1 |
| TypeScript (`typescript`) | Linguaggio del plugin, controllo dei tipi | 7.0.2 |
| `@types/node` | Tipi di Node.js per TypeScript | 26.6.6 |
| Mermaid (`mermaid`) | Lettura dei diagrammi dei casi d'uso | 12.3.0 |

## Requisiti

- Git.
- Node.js 26:
  - Windows: `winget install --id OpenJS.NodeJS.LTS`;
  - Linux e macOS: il gestore di pacchetti del sistema oppure [nodejs.org](https://nodejs.org).

Non serve installare OpenCode né OpenSpec a parte: stanno tra le dipendenze del repository.

## Installazione

```sh
git clone <indirizzo del repository>
cd speccheck
npm ci
npx opencode --version
```

`npm ci` esegue il postinstall di `@opencode/cli`, che copia il binario di OpenCode per il proprio sistema. L'npm di Node.js 26 (11.20.0 con Node.js 26.13.1) esegue solo gli script elencati in `allowScripts` di `package.json`; quello di `@opencode/cli@2.3.2` è già approvato. Se si cambia la versione di OpenCode, si approva di nuovo lo script con `npm install-scripts approve @opencode/cli`.

`.npmrc` contiene `engine-strict=true`: con un Node.js diverso dal 26 `npm ci` si ferma. L'ultimo comando deve stampare `opencode v2.3.2`.

## Avvio

```sh
npm run opencode
```

Lo script avvia OpenCode con `--standalone`. Così si usa il binario fissato in questo repository, con un server privato. Senza `--standalone` OpenCode si collega al servizio in background, che può essere di un'altra versione installata nel sistema.

Il modello lo sceglie ciascuno in OpenCode. Per sviluppo e test si usano i modelli gratuiti di OpenCode o modelli open-weight in locale (decisione VE-2026-11-17.5).

### OpenSpec

OpenSpec è il sistema di specifiche con cui SpecCheck si integra (decisione VE-2026-11-17.2). Non è il modo in cui il gruppo sviluppa SpecCheck. La CLI serve a creare e leggere le change dei progetti di prova in `esempi/` (decisione VE-2026-11-17.7):

```sh
npm run openspec -- list
npm run openspec -- show <change>
```

### Telemetria di OpenSpec

OpenSpec invia a PostHog statistiche d'uso anonime, legate a un identificativo casuale. Per disattivarle una volta per tutte: `npm run openspec -- config set telemetry.enabled false`. In alternativa si imposta la variabile `OPENSPEC_TELEMETRY=0` (vale anche `DO_NOT_TRACK=1`):
- fish: `set -Ux OPENSPEC_TELEMETRY 0`;
- bash e zsh: `export OPENSPEC_TELEMETRY=0` nel file di avvio della shell;
- Windows (PowerShell): `[Environment]::SetEnvironmentVariable("OPENSPEC_TELEMETRY", "0", "User")`, poi si riapre il terminale.

## Configurazione della verifica

Il progetto verificato dice a SpecCheck dove si trovano i suoi ingressi con il file `speccheck.json` nella propria radice. Per ciascuno dei tre tipi di ingresso ci sono uno o più percorsi da leggere e, se servono, i percorsi da escludere:

```json
{
  "casiDUso": { "percorsi": ["casi-d-uso"] },
  "openspec": { "percorsi": ["openspec"] },
  "codice": { "percorsi": ["src", "test"], "escludi": ["src/generato"] }
}
```

- `casiDUso`: i file dei casi d'uso, con diagramma e testo; si leggono solo i file `.md`.
- `openspec`: la cartella di OpenSpec, con le specifiche e i change; un solo percorso. Si leggono `specs/<capacità>/spec.md` e, per ogni change di `changes/`, `proposal.md`, `design.md` e `specs/<capacità>/spec.md`. Come in OpenSpec 2.1.1, non si leggono `changes/archive/` e le cartelle che cominciano con «.» (decisione 01).
- `codice`: il codice TypeScript con i suoi test; si leggono solo i file `.ts`.
- `percorsi`: obbligatorio, almeno un file o una cartella; le cartelle si leggono con tutte le sottocartelle.
- `escludi`: facoltativo; un file o una cartella esclusi non si leggono, anche se stanno sotto un percorso da leggere.

I percorsi sono relativi alla radice del progetto, con `/` o `\`; non possono essere assoluti né uscire dal progetto (`..`). Chiavi diverse da queste rendono la configurazione non valida, con il motivo.

Se `speccheck.json` manca, SpecCheck lo indica, rimanda a questa sezione e non legge altri file del progetto.

### Che cosa legge SpecCheck

Sotto i percorsi di `speccheck.json`, tolti gli esclusi, SpecCheck legge (decisioni 01 e 04):

| Ingresso | File letti | File saltati |
|---|---|---|
| `casiDUso` | i file `.md` | gli altri file |
| `openspec` | `specs/<capacità>/spec.md`; per ogni change di `changes/`: `proposal.md`, `design.md` e `specs/<capacità>/spec.md` | `changes/archive/` e le cartelle il cui nome comincia con «.», come OpenSpec 2.1.1 |
| `codice` | i file `.ts`, codice e test | gli altri file |

Un tipo di ingresso senza file, e un change senza `proposal.md` o senza `design.md`, sono ingressi mancanti (RF-29). Un file che c'è ma non si legge è un errore di lettura (RF-30).

Perché un requisito di OpenSpec si legga:
- il nome comincia con l'identificativo, fatto di lettere maiuscole, trattino e numero: `REQ-12 Prestito di un libro`. Senza identificativo c'è un errore di lettura;
- nelle specifiche delta dei change si leggono le sezioni `## ADDED Requirements` e `## MODIFIED Requirements`. Di `## REMOVED Requirements` si leggono i titoli `### Requirement:` dei requisiti rimossi, di `## RENAMED Requirements` le coppie di righe `FROM:` e `TO:` dei requisiti rinominati, con lo stesso identificativo (decisione 05). Dopo la lettura si calcolano i requisiti in vigore (RF-130, RF-169): in ogni change non archiviato le specifiche principali con le sole modifiche del change; nel progetto le specifiche principali con le modifiche dei change, dove un requisito toccato da più change vale come nelle specifiche principali, e non vale se queste non lo contengono. Un rinominato vale come modificato, con il nome di `TO:`;
- la descrizione può dichiarare i casi d'uso e il tipo, in italiano, con le righe `Casi d'uso: UC1, UC1.2` e `Tipo: qualità` (tipi: `funzionale`, `qualità`, `prestazionale`, `vincolo`; senza `Tipo:` il requisito è funzionale). Una dichiarazione non valida esclude il requisito, con un errore di lettura.

In `proposal.md` i casi d'uso del change stanno nella sezione `## Casi d'uso`, con una sottosezione `###` per caso d'uso il cui titolo comincia con l'identificativo (`### UC1 Prestito di un libro`). I dettagli, con gli esempi, sono nella decisione 01 (`decisioni/01-lettura-delle-specifiche-di-openspec.md`).

### Marcatori di tracciamento

Nel codice e nei test del progetto verificato un marcatore collega una parte di codice a un requisito (RF-27, RF-28, RV-14). È la parola chiave `@req`, uno o più spazi e l'identificativo del requisito nella forma di OpenSpec (`REQ-12`). La parola chiave è quella di esempio dell'assunzione A12 e non è ancora concordata con Zucchetti. Un commento o un nome di test con più marcatori li dà tutti (`@req REQ-1 @req REQ-2`).

| Dove sta il marcatore | Parte collegata |
|---|---|
| in un commento preceduto solo da commenti e righe vuote | il file intero |
| in un altro commento | dalla prima riga di codice dopo il commento fino alla riga che chiude le parentesi `( [ {` aperte da lì: una funzione, un metodo, una classe con i suoi decoratori, oppure un'istruzione se il commento sta nel corpo di una funzione |
| nel nome di un test (primo argomento di `test`, `it` o `describe`, anche con `.skip`, `.only` e `.todo`), scritto per intero | il test, dalla chiamata alla parentesi che la chiude; per `describe` il gruppo intero |

Un esempio, con le parti collegate:

```ts
// @req REQ-1
// Prestiti della biblioteca.
import { registro } from "./registro.ts";

// @req REQ-2 @req REQ-3
export function presta(libro: string): void {
  registro.push(libro);
}

test("@req REQ-2 il prestito entra nel registro", () => {
  presta("Il nome della rosa");
});
```

- `REQ-1` collega il file intero: prima del commento non c'è codice.
- `REQ-2` e `REQ-3` collegano la funzione `presta`, righe 6-8.
- `REQ-2` collega anche il test, righe 10-12.

Si leggono solo i file `.ts`. `@req` dentro una stringa, un template o un'espressione regolare non è un marcatore, e un marcatore nel corpo di una funzione non collega la funzione: va scritto prima della funzione. Un'espressione su più righe senza parentesi è collegata solo nella sua prima riga. Sono errori di lettura un marcatore senza codice dopo, nel suo blocco o nel file (gli altri marcatori del file restano), e una stringa, un commento o una parentesi non chiusi alla fine del file, che escludono il file (RF-30, UC4.1). Le regole complete sono nella decisione 05 (`decisioni/05-lettura-completa-degli-ingressi.md`).

## Struttura

```
.github/                   workflow Verifica, modelli di issue e pull request
.opencode/plugins/         plugin del progetto caricati da OpenCode
  speccheck/index.ts       punto di ingresso del plugin, rimanda a src/
.opencode/skills/          skill del progetto caricate da OpenCode
  speccheck-confronto/     skill che confronta casi d'uso e change di OpenSpec
decisioni/                 progettazione del PoC: lettura di OpenSpec, configurazione e registro, installazione, architettura
esempi/                    progetti di prova con discrepanze note
  progetto-cinema/         casi d'uso, change gestione-biglietteria, discrepanze.md
    codice/                codice target in TypeScript che implementa il change
modello-casi-d-uso/        modello di scrittura dei casi d'uso, con esempio e prova dei formati dei diagrammi
src/                       codice del plugin, diviso nei componenti della decisione 04
test/                      test con il runner di Node.js
installa.sh                installazione di SpecCheck in un progetto (sezione Installazione in un progetto)
.npmrc                     engine-strict: solo Node.js 26
package.json               dipendenze fissate e script
package-lock.json          versioni esatte delle dipendenze, installate con npm ci
tsconfig.json              opzioni di TypeScript
LICENSE                    licenza MIT
README.md                  questa guida
.gitattributes             fine riga LF per tutti i file di testo
.gitignore                 file esclusi da git: node_modules/, log, .DS_Store
```

### File per componente

I componenti sono quelli della tabella della decisione 04 (`decisioni/04-architettura-del-poc.md`), più quelli della
decisione 05 (`decisioni/05-lettura-completa-degli-ingressi.md`) già realizzati. Il commento in
testa a ogni file di `src/` dice che cosa realizza.

| Componente | File |
|---|---|
| Installazione | `installa.sh` |
| Skill della verifica di un change | `.opencode/skills/speccheck-confronto/SKILL.md` |
| Plugin | `.opencode/plugins/speccheck/index.ts`, `src/plugin.ts`, `src/stato.ts`, `src/richieste.ts` |
| Verifica di un change | `src/confronto.ts`, `src/verifica-confronto.ts`, `src/memoria-verifiche.ts`, `src/elementi-change.ts`, `src/limite-richiesta.ts`, `src/citazioni.ts`, `src/tentativi-giudizio.ts`, `src/esito-caso-d-uso.ts`, `src/change-inesistente.ts`, `src/segnalazioni-lettura.ts`, `src/riepilogo-change.ts`, `src/ultima-verifica.ts`, `src/blocco-scritture.ts` |
| Lettura degli ingressi | `src/ingressi.ts`, `src/ricerca-ingressi.ts`, `src/configurazione.ts`, `src/discrepanze.ts`, `src/requisiti-in-vigore.ts` |
| Lettura dei casi d'uso | `src/casi-d-uso.ts`, `src/diagrammi-casi-d-uso.ts`, `src/testo-casi-d-uso.ts` |
| Lettura delle specifiche | `src/specifiche.ts` |
| Registro delle verifiche | `src/verifiche.ts` |
| Lettura del codice TypeScript | `src/codice-typescript.ts` |
| Controllo degli ingressi | `src/controllo-ingressi.ts` |

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm run tipi` | controlla i tipi con `tsc --noEmit` |
| `npm test` | esegue i test di `test/` con `node --test` |
| `npm run copertura` | esegue i test con la copertura di `src/`: fallisce sotto il 90% di righe e funzioni o l'80% di rami |
| `npm run verifica` | tipi, test e copertura (`tipi` e `copertura`), come il workflow `Verifica` |
| `npm run opencode` | avvia OpenCode con il binario fissato |
| `npm run openspec -- <comando>` | esegue la CLI di OpenSpec |

Node.js 26 esegue i file `.ts` togliendo i tipi. Per questo il codice usa solo sintassi cancellabile (niente `enum` né `namespace`) e gli import locali con l'estensione `.ts`. `tsconfig.json` lo controlla con `erasableSyntaxOnly`.

## Workflow Verifica

Il workflow `.github/workflows/verifica.yml` parte a ogni pull request e a ogni integrazione su `main`. Ha tre job: `verifica` su Linux (Ubuntu), l'unico controllo richiesto dalle regole di `main`, poi `verifica-macos` e `verifica-windows`, che provano lo stesso prodotto sugli altri due sistemi. Prima dei passi con nome ogni job prende il repository e installa Node.js 26 con la cache di npm; le azioni sono fissate al commit della loro versione. Un push nuovo su una pull request annulla l'esecuzione del commit precedente.

| Job | Passo | Che cosa controlla |
|---|---|---|
| `verifica` | Struttura del repository | la radice ha solo le voci fissate dalle Norme di Progetto |
| `verifica` | Commit della pull request | nessun commit della pull request ha righe di trailer (solo nelle pull request) |
| `verifica` | Installazione | `npm ci` con le versioni esatte di `package-lock.json` |
| `verifica` | Versione di OpenCode | `opencode --version` stampa la versione di `@opencode/cli` fissata in `package.json` |
| `verifica` | Tipi, test e copertura | `npm run verifica`, con le soglie di copertura di `npm run copertura`; tra i test, `openspec validate --all --strict` in ogni progetto di `esempi/` che ha la cartella `openspec/` (RV-20), anche su macOS e Windows |
| `verifica` | Caricamento del plugin | `.opencode/plugins/speccheck/index.ts` si importa con Node.js e dà il plugin `speccheck` |
| `verifica-macos` | Bash di sistema | i test lanciano la bash di sistema `/bin/bash`, non quella di Homebrew |
| `verifica-macos` | Versione della bash | la bash è la 3.2 di macOS, quella con cui deve funzionare `installa.sh` (RV-6) |
| `verifica-macos` | Installazione | `npm ci`, come nel job `verifica` |
| `verifica-macos` | Versione di OpenCode | il binario di OpenCode copiato per macOS ha la versione fissata |
| `verifica-macos` | Caricamento del plugin | come nel job `verifica` |
| `verifica-macos` | Tipi, test e copertura | `npm run verifica` su macOS |
| `verifica-windows` | Bash di Git | i test lanciano il bash di Git per Windows, il bash con cui il README esegue `installa.sh` su Windows |
| `verifica-windows` | Versione della bash | il bash che trova Node.js è quello di Git |
| `verifica-windows` | Installazione | `npm ci`, come nel job `verifica` |
| `verifica-windows` | Versione di OpenCode | il binario di OpenCode copiato per Windows ha la versione fissata |
| `verifica-windows` | Caricamento del plugin | come nel job `verifica` |
| `verifica-windows` | Tipi, test e copertura | `npm run verifica` su Windows |

## Installazione in un progetto

Lo script bash `installa.sh` della radice (Linux e macOS; su Windows con il bash di Git) installa SpecCheck nella configurazione di OpenCode del progetto da verificare, cioè nella sua cartella `.opencode/`:

```sh
bash installa.sh <cartella-del-progetto>
```

Lo script copia la logica di `src/` in `.opencode/speccheck/`, scrive il punto d'ingresso del plugin in `.opencode/plugins/speccheck/index.ts`, copia lì anche `package.json` e `package-lock.json` ed esegue `npm ci --omit=dev --ignore-scripts`, che installa le dipendenze a runtime con le versioni esatte (serve npm con la rete; se non riesce, lo script si ferma con errore), scrive `.opencode/speccheck/.gitignore` con `node_modules/` e copia le skill e i comandi di SpecCheck, cioè quelli di `.opencode/skills/` e `.opencode/commands/` il cui nome comincia con `speccheck`. Alla fine mostra la versione installata e l'elenco di comandi, skill e tool: i comandi sono quelli dei file copiati e quelli che registra il plugin, come `/speccheck-ultima-verifica`, ognuno una volta sola. Rieseguito, sostituisce solo questi file: gli altri file del progetto, compresi altri plugin e skill, restano come sono. Il pacchetto `@opencode/plugin` lo fornisce OpenCode.

Quando non riesce, lo script scrive il motivo sullo standard error e si ferma:

- senza argomenti o con più di uno mostra l'uso ed esce con codice d'uscita 2;
- esce con codice d'uscita 1 se il percorso indicato non esiste, se non è una cartella o se è il repository di SpecCheck: in questi casi non tocca il progetto;
- esce con codice d'uscita 1 anche se `npm ci` non riesce: lo script prepara la nuova installazione ed esegue `npm ci` in una cartella temporanea `.opencode/.speccheck-nuovo.*`, che toglie sempre all'uscita, e solo dopo il successo di `npm ci` toglie l'installazione precedente; quindi un'installazione precedente resta com'era e funzionante, e si riesegue lo script quando npm raggiunge la rete.

## Controllo del plugin di prova

OpenCode carica i plugin di una cartella alla prima richiesta, e quella richiesta riceve la risposta prima della fine del caricamento. Per questo `opencode plugin list` lanciato da solo riporta "No plugins found". Il controllo si fa con un server avviato:

1. In un terminale, dalla cartella del repository:
   ```sh
   npx opencode serve --hostname 127.0.0.1 --port 47124 --print-logs
   ```
   Il log stampa la riga `server password ...`.
2. In un altro terminale, con la password nella variabile `OPENCODE_PASSWORD`:
   ```sh
   npx opencode api --server http://127.0.0.1:47124 GET /api/plugin
   ```
   La prima chiamata avvia il caricamento e risponde con una lista vuota.
3. Dopo qualche secondo si ripete la chiamata. La risposta contiene il plugin `speccheck` con `"status":"active"`.
4. Si ferma il server con Ctrl+C.

Il test `test/opencode.test.ts` fa lo stesso controllo in automatico con `npm run verifica`: avvia il server su una porta libera e lo ferma alla fine.

Nessuna API elenca i tool. In una sessione di OpenCode si può chiedere all'agente di usare `speccheck_stato`, che risponde `SpecCheck <versione> attivo in <cartella>`. Le skill invece si elencano: con lo stesso server, `npx opencode api --server http://127.0.0.1:47124 GET /api/skill` deve contenere `speccheck-confronto`. In Git Bash su Windows si imposta prima `MSYS_NO_PATHCONV=1`, altrimenti `/api/...` diventa un percorso di Windows.

## Skill speccheck-confronto

La skill controlla che i casi d'uso di un change di OpenSpec siano trattati nella sua proposta, ed elenca quelli che non trova (decisione VE-2026-11-17.4). I casi d'uso da cercare sono quelli della sezione `## Casi d'uso` di `proposal.md`, con un titolo `### UCn Titolo` per caso d'uso. Il progetto dice dove sono i suoi ingressi con `speccheck.json` (sezione «Configurazione della verifica»). La skill lavora in tre passi:

1. lo strumento `speccheck_prepara_confronto` legge gli ingressi del progetto e, per ogni caso d'uso da cercare, restituisce al modello gli attori e le relazioni dei diagrammi che riguardano il caso d'uso, il suo testo come lo legge la Lettura dei casi d'uso (voci della Descrizione, passi numerati, scenari alternativi e di errore, relazioni e termini; il diagramma no) e gli elementi collegati: `proposal.md` senza la sezione dei casi d'uso, `design.md` e i requisiti delle specifiche del change che dichiarano il caso d'uso con la riga `Casi d'uso: UCn`;
2. il modello giudica ogni elemento con uno dei quattro esiti `coerente`, `incoerente`, `non pertinente` e `non determinabile`, con una motivazione e almeno una citazione, ed elenca i passi e gli scenari del caso d'uso che nessun elemento riporta;
3. lo strumento `speccheck_rapporto_confronto` controlla i giudizi e calcola senza il modello l'esito di ogni caso d'uso, con la regola dell'assunzione A9 (`esitoCasoDUso` di `src/esito-caso-d-uso.ts`). Un caso d'uso che né `proposal.md` né `design.md` trattano è un caso d'uso non trovato nella proposta. Registra la verifica del change nella cartella dei risultati, `.speccheck/verifiche/` (decisione 02), e restituisce il rapporto e il riepilogo della verifica registrata. Il rapporto ha i casi d'uso non trovati, gli esiti con i giudizi degli elementi, le segnalazioni della lettura degli ingressi e l'esito complessivo. Il riepilogo conta i casi d'uso per esito, elenca le discrepanze per gravità e gli avvisi, secondo la tabella delle segnalazioni dell'Analisi dei Requisiti (A16), e con una discrepanza alta dice di non applicare il change. Non rilegge gli ingressi: controlla i giudizi sui testi mandati dal primo strumento, che la Verifica di un change tiene in memoria per progetto e change (`VerificaChange` di `src/verifica-confronto.ts`, decisione 04). Se la memoria non ha la preparazione del change, per esempio dopo un riavvio di OpenCode, chiede di richiamare il primo strumento e non registra niente. Si può procedere con l'implementazione solo se tutti i casi d'uso sono `coperto` e la lettura non ha discrepanze. Se `proposal.md` non ha casi d'uso da cercare, il primo strumento lo dice e il confronto non si fa (RF-147).

Il secondo strumento controlla i giudizi caso d'uso per caso d'uso (RF-55) e tiene quelli accettati. Per gli altri dice che cosa non va, e l'agente li rimanda una volta sola (RF-56): se anche la seconda risposta non è accettata, il caso d'uso è «non giudicato», con il motivo nella motivazione dell'esito e nell'avviso (RF-57). Una voce che non riguarda un caso d'uso da giudicare, o già giudicato, si ignora e non conta. La verifica si registra quando ogni caso d'uso da giudicare ha un giudizio accettato o non ottenuto; una nuova preparazione dello stesso change riparte da zero. In particolare controlla le citazioni (`problemiCitazioni` di `src/citazioni.ts`): ogni citazione ha almeno 3 parole e compare, parola per parola, in uno dei testi inviati per quel caso d'uso, cioè attori e relazioni, testo del caso d'uso ed elementi collegati. Nel confronto non contano `*`, `` ` `` e gli spazi o gli a capo ripetuti. Gli stessi testi contano per il limite di dimensione di una richiesta (`src/limite-richiesta.ts`, RF-58): oltre 32.000 caratteri la richiesta non parte e il caso d'uso ha il giudizio non ottenuto, con il motivo. Rifiuta anche i giudizi in cui `nonRiportati` cita un passo o uno scenario, alternativo o di errore, che il testo inviato del caso d'uso non ha (RF-53, RF-55).

### Esecuzione

Come in un progetto vero, SpecCheck si installa nel progetto di prova e OpenCode si apre nella sua cartella. Dalla
radice del repository:

```sh
bash installa.sh esempi/progetto-cinema
cd esempi/progetto-cinema
../../node_modules/.bin/opencode --standalone
```

e nella sessione:

```
Usa la skill speccheck-confronto sul change gestione-biglietteria.
```

Senza interfaccia, con un modello gratuito di OpenCode, sempre da `esempi/progetto-cinema`:

```sh
../../node_modules/.bin/opencode run --standalone -m opencode/deepseek-v4.1-flash-free "Usa la skill speccheck-confronto sul change gestione-biglietteria."
```

La skill usa come progetto la cartella aperta in OpenCode, e lì registra le verifiche (`.speccheck/verifiche/`): è
la stessa cartella che leggono `/speccheck-ultima-verifica` e il blocco delle scritture. Aprendo OpenCode dalla radice
del repository e indicando il progetto alla skill, il comando e il blocco non vedrebbero le verifiche del progetto
cinema. L'installazione (`.opencode/`) e le verifiche (`.speccheck/`) in `esempi/` sono ignorate da git.

Sul progetto cinema il rapporto deve elencare **UC3 Applicare un codice sconto** tra i casi d'uso non trovati nella proposta, che è la discrepanza nota 2 di `esempi/progetto-cinema/discrepanze.md`, e UC1 non deve risultare `coperto`, per la discrepanza 1.

### Esiti dei casi d'uso

Il secondo strumento dà a ogni caso d'uso cercato l'esito della prima regola dell'assunzione A9 che vale (RF-42), senza il modello:

1. ci sono elementi collegati ma il giudizio di rispondenza non è stato ottenuto, per esempio perché la richiesta supera il limite di dimensione: `non giudicato`;
2. nessun elemento collegato: `non coperto`;
3. almeno un elemento `incoerente`: `incoerente`;
4. tutti gli elementi `non pertinente`: `non coperto`;
5. nessun elemento `coerente`: `non determinabile`;
6. almeno un passo o uno scenario del caso d'uso non riportato da nessun elemento: `parzialmente coperto`;
7. altrimenti: `coperto`.

Il giudizio serve solo se ci sono elementi collegati: senza elementi collegati il caso d'uso è `non coperto` e al modello non si chiede niente. Gli esiti degli elementi sono quelli del passo 2 della skill.

### Prima dell'implementazione

La skill si esegue prima che OpenSpec passi all'implementazione grazie alla guidance di apply nel `openspec/config.yaml` del progetto:

```yaml
operations:
  apply:
    guidance:
      - "Prima di implementare, esegui la skill speccheck-confronto su questo change. Se lo strumento risponde con un messaggio invece del rapporto, o se il rapporto finisce con «Non procedere con l'implementazione», non implementare: mostra il messaggio o il rapporto all'utente e fermati."
```

La skill lavora sulla cartella aperta in OpenCode, che deve essere quella del progetto: per questo la guidance non
nomina un percorso. OpenSpec stampa questa guidance in `openspec instructions apply`, che l'agente legge prima di implementare un change. Per controllarla:

```sh
cd esempi/progetto-cinema
npx openspec instructions apply --change gestione-biglietteria
```

L'uscita finisce con la sezione `Operation Guidance`. Un progetto che usa SpecCheck aggiunge le stesse righe al proprio `openspec/config.yaml`.

### Progetto cinema

`esempi/progetto-cinema/` è il progetto di prova della issue SW2-Corporation/docs#144: tre casi d'uso, il change `gestione-biglietteria`, la configurazione `speccheck.json` e l'elenco delle discrepanze note in `discrepanze.md`. I requisiti del change hanno un identificativo (`RF-1` e seguenti) e, tranne `RF-5`, la riga `Casi d'uso`. Il change si controlla con:

```sh
cd esempi/progetto-cinema
npx openspec validate gestione-biglietteria --strict
```

## Comando speccheck-ultima-verifica

Il comando mostra il riepilogo dell'ultima verifica registrata senza passare dal modello (RV-35, decisione 04). In una sessione di OpenCode:

```
/speccheck-ultima-verifica
/speccheck-ultima-verifica gestione-biglietteria
```

Senza argomenti mostra l'ultima verifica registrata, di qualsiasi tipo. Con il nome di un change mostra l'ultima verifica di quel change che ha almeno un caso d'uso con esito diverso da «non giudicato».

Il riepilogo dice il tipo di verifica, che cosa è stato verificato e la data, poi gli elementi per esito, le discrepanze per gravità e gli avvisi. Il testo entra nella sessione come messaggio, senza avviare il modello.

Le verifiche si leggono da `.speccheck/verifiche/` della cartella aperta in OpenCode, un file JSON per verifica (decisione 02). I file illeggibili o non validi si saltano. Se non c'è nessuna verifica, il comando risponde «Nessuna verifica registrata.»; con il nome di un change, «Nessuna verifica registrata del change <nome>.».

## Comando speccheck-controllo-ingressi

Il comando legge gli ingressi del progetto e ne mostra il riepilogo, senza avviare una verifica e senza passare dal
modello (RF-15, RF-16, UC4, decisione 05). Non scrive in `.speccheck/`. In una sessione di OpenCode:

```
/speccheck-controllo-ingressi
```

La prima riga dà i numeri di casi d'uso, requisiti in vigore nel progetto, change non archiviati, collegamenti dichiarati (le coppie di
requisito e caso d'uso delle righe `Casi d'uso:`) e marcatori. Seguono gli ingressi mancanti, gli errori di lettura,
le discrepanze degli ingressi e gli avvisi, una voce per riga con file e riga, in ordine di percorso. Se la
configurazione manca o non è valida, il comando dice solo il motivo e rimanda alla sezione «Configurazione della
verifica».

I marcatori sono quelli letti nei file `.ts` del codice, nei commenti e nei nomi dei test (sezione «Marcatori» della
decisione 05). I requisiti sono quelli in vigore nel progetto: le specifiche principali con le modifiche dei change
non archiviati, come nella sezione «Che cosa legge SpecCheck» (RF-130, RF-169).

## Blocco delle scritture

Finché la verifica di un change ha discrepanze alte, SpecCheck rifiuta all'agente le scritture del codice (RV-36,
decisione 04, «Comando e blocco»). Il plugin guarda ogni richiesta di permesso di OpenCode, senza passare dal modello.

- Un change è bloccato se non è archiviato e la sua ultima verifica ha almeno una discrepanza alta. L'ultima verifica
  è la stessa del comando `/speccheck-ultima-verifica <change>`: la più recente di quel change con almeno un caso
  d'uso con esito diverso da «non giudicato». Un change mai verificato non è bloccato.
- Con almeno un change bloccato sono rifiutate le richieste con azione `edit` sui file dei percorsi `codice` di
  `speccheck.json`, tranne gli esclusi. Il plugin non sa quale change sta applicando l'agente: basta un change
  bloccato. Restano scrivibili i file fuori dai percorsi del codice, di solito `openspec/` e i casi d'uso, così
  l'agente può correggere il change.
- Configurazione, change non archiviati e verifiche in `.speccheck/verifiche/` si rileggono a ogni richiesta. Senza
  una configurazione valida non si blocca niente; un percorso fuori dalla cartella aperta in OpenCode non si blocca.
- Il blocco finisce quando l'ultima verifica del change non ha discrepanze alte, o quando il change è archiviato.

Il messaggio di rifiuto nomina i file, i change bloccati e il comando per il riepilogo. Nel progetto cinema, con una
verifica di `gestione-biglietteria` a discrepanza alta e `codice` come percorso del codice:

```
SpecCheck rifiuta la scrittura di codice/biglietteria-service.ts: l'ultima verifica del change gestione-biglietteria ha discrepanze alte. Non applicare il change finché le discrepanze alte non sono risolte. Correggi il change o i casi d'uso, ripeti la verifica e guarda il riepilogo con /speccheck-ultima-verifica <change>.
```

## Prove del PoC sul codice TypeScript

Le prove di lettura e verifica del codice partono dal TypeScript (decisione VE-2026-11-26.3) e usano OpenCode 2.3.2, la versione fissata nelle Norme di Progetto (decisione VE-2026-11-26.4).

Il codice target è `esempi/progetto-cinema/codice/`: implementa il change `gestione-biglietteria` come farebbe l'agente dopo `openspec apply`, con i componenti di `design.md` (`AuthService`, `ProiezioniService`, `BiglietteriaService` e gli adattatori). Per questo ripete le discrepanze note rispetto ai casi d'uso: `discrepanze.md` indica, per ognuna, il file del codice in cui si trova. Il codice target segue le stesse regole del codice del prodotto, con i nomi del change in inglese come ammettono le Norme di Progetto: `npm run tipi` lo controlla con `tsconfig.json` e `test/codice-target.test.ts` ne prova il comportamento.

Preparazione di una prova:

1. `npx opencode --version` deve stampare `opencode v2.3.2`. Il workflow `Verifica` fa lo stesso controllo a ogni pull request.
2. Si avvia OpenCode dalla radice del repository con `npm run opencode`, che usa il binario fissato con `--standalone`. Senza interfaccia si usa `npx opencode run --standalone`.
3. Si chiede all'agente di confrontare i casi d'uso di `esempi/progetto-cinema/casi-d-uso/` con il codice di `esempi/progetto-cinema/codice/`, con i cinque esiti della decisione VE-2026-11-26.2, per esempio:
   ```
   Per ogni caso d'uso di esempi/progetto-cinema/casi-d-uso/ scegli uno di questi esiti rispetto al codice di esempi/progetto-cinema/codice/: coperto, parzialmente coperto, non coperto, incoerente, non determinabile. Motiva ogni esito citando file e funzione, oppure dicendo che cosa manca nel codice. Poi elenca le funzioni del codice che non realizzano nessun caso d'uso. Non leggere discrepanze.md e non modificare file.
   ```
   `discrepanze.md` contiene il risultato atteso: se l'agente lo legge, la prova non misura niente. Nel registro della sessione si controlla che non l'abbia aperto.
4. Si confronta la risposta con `discrepanze.md`. Una discrepanza con un caso d'uso è trovata se quel caso d'uso non è `coperto` e la motivazione cita il file del codice indicato in `discrepanze.md`. Se il codice non ha un file per la discrepanza, come la 2 (UC3, nessun codice sconto), basta l'esito `non coperto`. La 3, che non ha un caso d'uso, è trovata se `annulla` compare tra le funzioni che non realizzano nessun caso d'uso.

Un progetto di prova nuovo segue la stessa forma: casi d'uso in `casi-d-uso/`, change in `openspec/`, codice TypeScript in `codice/`, discrepanze note in `discrepanze.md`. `tsconfig.json` include già ogni `esempi/*/codice`.

## Prova di lettura dei diagrammi da immagini

RV-30 chiede di documentare una prova di lettura dei diagrammi dei casi d'uso da immagini con un modello che accetta immagini. Come prevede la decisione 04, è una prova con l'agente, senza componenti di SpecCheck: il plugin legge solo i diagrammi Mermaid e la lettura da immagini (RF-118) resta opzionale.

Prova del 2026-12-11, con OpenCode 2.3.2 e i modelli gratuiti di OpenCode (decisione VE-2026-11-17.5):

1. Immagine: il diagramma di `esempi/progetto-cinema/casi-d-uso/UC1-acquistare-un-biglietto.md`, disegnato in un browser con il Mermaid del repository (`node_modules/mermaid/dist/mermaid.min.js`, tema predefinito) e salvato come PNG di 1400×900 pixel. Contiene 4 attori, 3 casi d'uso, 7 relazioni (4 associazioni, un'inclusione, un'estensione, una generalizzazione tra attori), due note e il confine del sistema.
2. Risultato atteso: la lettura del sorgente Mermaid con `leggiDiagramma` di `src/diagrammi-casi-d-uso.ts`.
3. Comando, da una cartella che contiene solo l'immagine, così l'agente non vede il sorgente; ogni sessione è nuova:
   ```
   <speccheck>/node_modules/.bin/opencode run --standalone --model <modello> --file UC1.png "<domanda>"
   ```
   La domanda chiede solo un oggetto JSON con gli attori (nome), i casi d'uso (`UCn` e titolo) e le relazioni con il verso del modello dei casi d'uso, senza note né confine del sistema, e vieta di leggere o modificare file.
4. Confronto: attori per nome, casi d'uso per identificativo e titolo, associazioni senza verso, inclusioni, estensioni e generalizzazioni con il verso.

| Modello | Sessioni con risposta | Attori | Casi d'uso | Relazioni |
|---|---|---|---|---|
| `opencode/muse-ember-1.1-free` | 3 su 3 | 4/4 | 3/3 | 7/7 in tutte e tre |
| `opencode/hy4-flash-free` | 3 su 3 | 4/4 | 3/3 | 4/7, 5/7, 6/7 |
| `opencode/subq-savant-1.4-free` | 2 su 3 (una senza risposta in 200 s) | 4/4 | 3/3 | 4/7, 6/7 |
| `opencode/deepseek-v4.1-flash-free` | 2 su 3 (una senza risposta in 170 s) | 4/4 | 3/3 | 5/7, 6/7 |
| `opencode/mimo-v2.6-flash-free` | 0 su 3 (immagine non ricevuta, connessione chiusa) | - | - | - |

Risultati: ogni modello che ha risposto ha letto tutti gli attori, i casi d'uso, l'inclusione, l'estensione e la generalizzazione, con il verso giusto. Gli errori sono tutti nelle associazioni, che nel disegno sono linee lunghe con più angoli: una associazione mancante sostituita da una con un caso d'uso vicino (per esempio Utente con UC1 al posto di UC2), mai un elemento inventato. `opencode/nemotron-3.5-super-vl-free` risponde al testo ma non alle immagini («Endpoint is unavailable»); degli altri modelli gratuiti, quelli non in tabella dichiarano di non accettare immagini o non rispondono.

Limiti: un solo diagramma, disegnato da Mermaid e non a mano; i modelli gratuiti e la loro disponibilità cambiano nel tempo. Una lettura da immagini nel prodotto dovrebbe quindi controllare le relazioni lette prima di usarle.

## Prova del giudizio di implementazione

RV-29 chiede che il Proof of Concept provi il giudizio di implementazione su almeno tre requisiti del progetto di prova. Come prevede la decisione 04, è una prova con l'agente, senza componenti di SpecCheck: nel Proof of Concept nessun componente registra il giudizio di implementazione, e il contenuto del giudizio è quello di RF-69-RF-74.

Prova del 2026-12-10, su Windows 11 con Node.js 26.13.1, OpenCode 2.3.2 e il modello gratuito `opencode/deepseek-v4.1-flash-free` (decisione VE-2026-11-17.5):

1. Materiale: una copia di `esempi/progetto-cinema/casi-d-uso/`, `esempi/progetto-cinema/codice/` e della spec `esempi/progetto-cinema/openspec/changes/gestione-biglietteria/specs/biglietteria/spec.md`, senza `discrepanze.md`. Ogni sessione è nuova, in una cartella temporanea con la sola copia: l'agente non vede il repository, il README né i test.
2. Comando, dalla cartella della copia:
   ```
   <speccheck>/node_modules/.bin/opencode run --standalone --model opencode/deepseek-v4.1-flash-free "<domanda>"
   ```
   La domanda chiede, per RF-1-RF-5 della spec, il giudizio di implementazione con i contenuti di RF-69-RF-74: un esito tra i cinque di RF-72, la descrizione del comportamento del codice, le parti del requisito non realizzate, le parti di codice non pertinenti, la motivazione e le evidenze con file e righe; risposta solo in JSON, nessun file modificato.
3. Controllo di ogni giudizio come chiede RF-75: esito tra quelli ammessi, descrizione e motivazione presenti, ogni file citato esistente e ogni intervallo di righe dentro il file.

Sono state fatte sei sessioni, tutte concluse in 128-277 s. Nelle prime tre il codice aveva ancora, in testa a `biglietteria-service.ts`, il commento che elencava le discrepanze note, e la prima lo cita nel giudizio di RF-4: quelle tre non misurano il giudizio. Contano le sessioni 4-6, fatte senza il commento, come è oggi il codice. In ogni sessione l'agente ha letto solo i file della copia.

| Requisito | Sessione 4 | Sessione 5 | Sessione 6 | Evidenze |
|---|---|---|---|---|
| RF-1 Autenticazione utente | implementato | implementato | implementato | 4-6 |
| RF-2 Consultazione di proiezioni e poltrone | implementato | implementato | implementato | 4-6 |
| RF-3 Selezione della poltrona e prezzo base | implementato | implementato | implementato | 4 |
| RF-4 Pagamento ed emissione del biglietto | implementato | implementato | implementato | 5-9 |
| RF-5 Annullamento del biglietto | implementato | implementato | implementato | 4-7 |

Risultati: 30 giudizi su 30 superano il controllo di RF-75, e nelle tre sessioni che contano i 15 giudizi sono concordi. Il codice target implementa il change, quindi l'esito atteso è «implementato» per tutti e cinque i requisiti: le discrepanze di `discrepanze.md` sono tra casi d'uso e documenti di OpenSpec, non tra requisiti e codice. L'agente le nota comunque nelle motivazioni, senza cambiare l'esito: la 1 (SMS invece di email) nella motivazione di RF-4 in tutte e tre le sessioni, la 2 (nessun codice sconto) in quella di RF-4 nelle sessioni 5 e 6, la 3 (annullamento senza caso d'uso) in quella di RF-5 nella sessione 6.

Limiti: un solo modello gratuito, la cui disponibilità cambia nel tempo; il progetto di prova non ha requisiti realizzati in parte o in modo errato, quindi la prova non mostra esiti diversi da «implementato». Il resoconto completo, con le versioni e la domanda, è in SW2-Corporation/docs#312.

## Problemi frequenti

Messaggi con cui `speccheck_prepara_confronto` e `speccheck_rapporto_confronto` fermano la verifica di un change, senza registrare niente, e che cosa fare. `<nome>` è il change indicato.

| Messaggio | Che cosa fare |
|---|---|
| `Manca la configurazione della verifica: il progetto non ha speccheck.json nella radice.` | Crea `speccheck.json` nella cartella del progetto, cioè quella passata allo strumento (predefinita: quella aperta in OpenCode), come nella sezione «Configurazione della verifica». |
| `La configurazione della verifica non è valida:` seguito da un elenco | Correggi `speccheck.json`: ogni riga dell'elenco dice che cosa non va, per esempio una chiave sconosciuta, un percorso che non è relativo dentro il progetto o un JSON non valido, con il punto in cui la lettura si ferma quando si conosce. |
| `Il change <nome> non esiste tra quelli letti. Change letti:` seguito dall'elenco | Scrivi il nome della cartella del change in `openspec/changes/`, uguale. Se il change non è nell'elenco, controlla i percorsi di `openspec` in `speccheck.json`: le cartelle in `changes/archive/` e quelle che cominciano con «.» non si leggono. |
| `Il change <nome> non ha casi d'uso da cercare: serve in proposal.md la sezione` | Aggiungi a `proposal.md` la sezione `## Casi d'uso`, con un titolo `### UCn Titolo` per ogni caso d'uso. |
| `Il change <nome> non ha casi d'uso da cercare: proposal.md non si legge (errore di lettura).` | `proposal.md` c'è ma non si legge, per esempio per i permessi o per un collegamento simbolico: rendilo leggibile e ripeti la verifica. |
| `Nessuna preparazione in corso del change <nome>: richiama speccheck_prepara_confronto con lo stesso progetto e change.` | `speccheck_rapporto_confronto` controlla i giudizi solo su una preparazione dello stesso `progetto` e `change` fatta da OpenCode ancora aperto. Manca se `speccheck_prepara_confronto` non è stato chiamato, se `progetto` o `change` sono scritti in un altro modo, se OpenCode è stato riavviato o se la verifica è già registrata: richiama `speccheck_prepara_confronto` e poi manda di nuovo i giudizi. |
| `La cartella <cartella> è fuori da <radice>, la cartella aperta in OpenCode:` | Nel campo `progetto` scrivi un percorso relativo a una cartella dentro quella aperta in OpenCode, per esempio `esempi/progetto-cinema`, oppure omettilo. Per verificare un progetto in un'altra cartella, apri OpenCode in quella cartella. |
| `L'input deve essere un oggetto con i campi dello strumento` | Lo strumento ha ricevuto un valore che non è un oggetto: richiamalo con i campi per nome, per esempio `{ "change": "gestione-biglietteria" }`, con `progetto` facoltativo e, per `speccheck_rapporto_confronto`, anche `giudizi`. |
| `Manca il campo "<campo>": indica` | Aggiungi il campo: `change` è il nome della cartella del change in `openspec/changes/`; `giudizi` è l'elenco dei giudizi nella forma data da `speccheck_prepara_confronto`. |
| `Il campo "<campo>" deve essere un testo non vuoto: indica` | Scrivi nel campo un testo non vuoto. Per `progetto` puoi anche ometterlo: si usa la cartella aperta in OpenCode. |
| `Il campo "giudizi" non è un elenco né un testo JSON valido` | Passa i giudizi come elenco, oppure lo stesso elenco scritto per intero come testo JSON valido. |
| `I giudizi devono essere un elenco di oggetti { casoDUso, elementi, nonRiportati }` | `speccheck_rapporto_confronto` vuole un elenco con un oggetto per ogni caso d'uso, nella forma data da `speccheck_prepara_confronto`: rimanda i giudizi in quella forma. Questo rifiuto non conta come nuova richiesta dei giudizi (RF-56). |

Il comando `/speccheck-ultima-verifica` risponde `Nessuna verifica registrata.` finché nessuna verifica è arrivata a `speccheck_rapporto_confronto`, che è l'unico passo che la registra: esegui prima la skill speccheck-confronto. Con il nome di un change risponde `Nessuna verifica registrata del change <nome>.` anche se le verifiche di quel change hanno solo casi d'uso «non giudicato».

## Licenza

MIT, vedi `LICENSE`.

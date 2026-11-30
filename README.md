# SpecCheck

SpecCheck è un'estensione di OpenCode che controlla la coincidenza tra i casi d'uso e i documenti di OpenSpec (`proposal.md`, `design.md`), prima che si passi all'implementazione.
È il prodotto di SW2 Corporation per il capitolato C9 di Zucchetti S.p.A., progetto didattico di Ingegneria del Software 2026/27, Università degli Studi di Padova.

Questo repository contiene l'ambiente di sviluppo del Proof of Concept, il plugin con la skill `speccheck-confronto` e i progetti di prova.

## Strumenti e versioni

Le versioni sono fissate in `package.json` e `package-lock.json`. `npm ci` installa esattamente queste.

| Strumento | Uso | Versione |
|---|---|---|
| Node.js | Esecuzione di strumenti, test e OpenSpec | 26 (LTS) |
| npm | Installazione delle dipendenze | quella di Node.js 26 |
| OpenCode (`@opencode/cli`) | Agente di harness che carica il plugin | 2.3.2 |
| `@opencode/plugin` | Interfacce per scrivere plugin di OpenCode 2 | 2.3.2 |
| OpenSpec (`@fission-ai/openspec`) | Sistema di specifiche con cui SpecCheck si integra, usato nei progetti di prova | 2.1.1 |
| TypeScript | Linguaggio del plugin, controllo dei tipi | 7.0.2 |
| `@types/node` | Tipi di Node.js per TypeScript | 26.6.6 |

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

`npm ci` esegue il postinstall di `@opencode/cli`, che copia il binario di OpenCode per il proprio sistema. npm 12 esegue solo gli script elencati in `allowScripts` di `package.json`; quello di `@opencode/cli@2.3.2` è già approvato. Se si cambia la versione di OpenCode, si approva di nuovo lo script con `npm install-scripts approve @opencode/cli`.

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

## Struttura

```
.github/                   workflow Verifica, modelli di issue e pull request
.opencode/plugins/         plugin del progetto caricati da OpenCode
  speccheck/index.ts       punto di ingresso del plugin, rimanda a src/
.opencode/skills/          skill del progetto caricate da OpenCode
  speccheck-confronto/     skill che confronta casi d'uso e change di OpenSpec
src/                       codice del plugin e logica di SpecCheck
  plugin.ts                strumenti registrati in OpenCode
  casi-d-uso.ts            lettura dei casi d'uso
  change.ts                proposal.md e design.md di un change
  confronto.ts             materiale per l'LLM, controllo degli esiti, rapporto
  file-progetto.ts         lettura e scrittura dei file del progetto
  richieste.ts             input degli strumenti
test/                      test con il runner di Node.js
esempi/                    progetti di prova con discrepanze note
  progetto-cinema/         casi d'uso, change gestione-biglietteria, discrepanze.md
    codice/                codice target in TypeScript che implementa il change
.npmrc                     engine-strict: solo Node.js 26
package.json               dipendenze fissate e script
tsconfig.json              opzioni di TypeScript
LICENSE                    licenza MIT
```

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm run tipi` | controlla i tipi con `tsc --noEmit` |
| `npm test` | esegue i test di `test/` con `node --test` |
| `npm run verifica` | tipi e test, come il workflow `Verifica` |
| `npm run opencode` | avvia OpenCode con il binario fissato |
| `npm run openspec -- <comando>` | esegue la CLI di OpenSpec |

Node.js 26 esegue i file `.ts` togliendo i tipi. Per questo il codice usa solo sintassi cancellabile (niente `enum` né `namespace`) e gli import locali con l'estensione `.ts`. `tsconfig.json` lo controlla con `erasableSyntaxOnly`.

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

Nessuna API elenca i tool. In una sessione di OpenCode si può chiedere all'agente di usare `speccheck_stato`, che risponde `SpecCheck <versione> attivo in <cartella>`. Le skill invece si elencano: con lo stesso server, `npx opencode api --server http://127.0.0.1:47124 GET /api/skill` deve contenere `speccheck-confronto`. In Git Bash su Windows si imposta prima `MSYS_NO_PATHCONV=1`, altrimenti `/api/...` diventa un percorso di Windows.

## Skill speccheck-confronto

La skill controlla che ogni caso d'uso di un progetto compaia in `proposal.md` e `design.md` di un change di OpenSpec, ed elenca quelli che non trova (decisione VE-2026-11-17.4). Lavora in tre passi:

1. lo strumento `speccheck_prepara_confronto` legge i casi d'uso di `casi-d-uso/`, scritti secondo il modello dei casi d'uso, e `proposal.md` e `design.md` del change. Restituisce all'LLM le istruzioni e i testi;
2. l'LLM dà a ogni caso d'uso uno dei cinque esiti della decisione VE-2026-11-26.2 (`coperto`, `parzialmente coperto`, `non coperto`, `incoerente`, `non determinabile`), con una motivazione che cita i file;
3. lo strumento `speccheck_rapporto_confronto` controlla gli esiti e scrive il rapporto `speccheck.md` nella cartella del change. Il rapporto elenca per primi i casi d'uso non trovati (`non coperto`) e finisce con l'esito complessivo: se manca un caso d'uso, «Non procedere con l'implementazione».

`tasks.md`, `specs/` e il codice non entrano nel confronto.

### Esecuzione

Dalla radice del repository:

```sh
npm run opencode
```

e nella sessione:

```
Usa la skill speccheck-confronto sul progetto esempi/progetto-cinema, change gestione-biglietteria.
```

Senza interfaccia, con un modello gratuito di OpenCode:

```sh
npx opencode run --standalone -m opencode/deepseek-v4.1-flash-free "Usa la skill speccheck-confronto sul progetto esempi/progetto-cinema, change gestione-biglietteria."
```

Sul progetto cinema il rapporto deve elencare **UC3 Applicare un codice sconto** tra i casi d'uso non trovati: è la discrepanza nota 2 di `esempi/progetto-cinema/discrepanze.md`.

### Prima dell'implementazione

La skill si esegue prima che OpenSpec passi all'implementazione grazie alla guidance di apply nel `openspec/config.yaml` del progetto:

```yaml
operations:
  apply:
    guidance:
      - "Prima di implementare, esegui la skill speccheck-confronto sul progetto <cartella> e su questo change. Se il rapporto segnala casi d'uso mancanti, non implementare: mostra il rapporto all'utente e fermati."
```

OpenSpec stampa questa guidance in `openspec instructions apply`, che l'agente legge prima di implementare un change. Per controllarla:

```sh
cd esempi/progetto-cinema
npx openspec instructions apply --change gestione-biglietteria
```

L'uscita finisce con la sezione `Operation Guidance`. Un progetto che usa SpecCheck aggiunge le stesse righe al proprio `openspec/config.yaml`.

### Progetto cinema

`esempi/progetto-cinema/` è il progetto di prova della issue SW2-Corporation/docs#144: tre casi d'uso, il change `gestione-biglietteria` e l'elenco delle discrepanze note in `discrepanze.md`. Il change si controlla con:

```sh
cd esempi/progetto-cinema
npx openspec validate gestione-biglietteria --strict
```

## Prove del PoC sul codice TypeScript

Le prove di lettura e verifica del codice partono dal TypeScript (decisione VE-2026-11-26.3) e usano OpenCode 2.3.2, la versione fissata nelle Norme di Progetto (decisione VE-2026-11-26.4).

Il codice target è `esempi/progetto-cinema/codice/`: implementa il change `gestione-biglietteria` come farebbe l'agente dopo `openspec apply`, con i componenti di `design.md` (`AuthService`, `ProiezioniService`, `BiglietteriaService` e gli adattatori). Per questo ripete le discrepanze note rispetto ai casi d'uso: `discrepanze.md` indica, per ognuna, il file del codice in cui si trova. Il codice target segue le stesse regole del codice del prodotto: `npm run tipi` lo controlla con `tsconfig.json` e `test/codice-target.test.ts` ne prova il comportamento.

Preparazione di una prova:

1. `npx opencode --version` deve stampare `opencode v2.3.2`. Il workflow `Verifica` fa lo stesso controllo a ogni pull request.
2. Si avvia OpenCode dalla radice del repository con `npm run opencode`, che usa il binario fissato con `--standalone`. Senza interfaccia si usa `npx opencode run --standalone`.
3. Si chiede all'agente di confrontare i casi d'uso di `esempi/progetto-cinema/casi-d-uso/` con il codice di `esempi/progetto-cinema/codice/`, per esempio:
   ```
   Per ogni caso d'uso di esempi/progetto-cinema/casi-d-uso/, di' se il codice di esempi/progetto-cinema/codice/ lo realizza, citando file e funzione. Non leggere discrepanze.md e non modificare file.
   ```
   `discrepanze.md` contiene il risultato atteso: se l'agente lo legge, la prova non misura niente. Nel registro della sessione si controlla che non l'abbia aperto.
4. Si confronta la risposta con `discrepanze.md`: un esito è giusto se trova la discrepanza nel file indicato.

Un progetto di prova nuovo segue la stessa forma: casi d'uso in `casi-d-uso/`, change in `openspec/`, codice TypeScript in `codice/`, discrepanze note in `discrepanze.md`. `tsconfig.json` include già ogni `esempi/*/codice`.

## Licenza

MIT, vedi `LICENSE`.

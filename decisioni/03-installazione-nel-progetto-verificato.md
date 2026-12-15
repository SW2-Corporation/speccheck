# 03. Installazione nel progetto verificato

## Stato

proposta

## Contesto

SpecCheck si installa nella configurazione di OpenCode del singolo progetto (A23). Come ci arrivano plugin, logica, skill e comandi? Devono arrivare anche le dipendenze a runtime, come `mermaid` 12.3.0, che servirà per leggere i diagrammi dei casi d'uso (RF-19–RF-22, `modello-casi-d-uso/modello.md` della speccheck#1).

Requisiti (Analisi dei Requisiti v0.1.0, change `poc-pacchetto`):
- RF-1: una sola esecuzione installa tutto;
- RF-5: alla fine lo script mostra versione e comandi;
- RV-1: pacchetto unico, con una versione;
- RV-6: script bash per Linux e macOS;
- RV-9: SpecCheck scrive solo i propri file;
- RV-17: OpenCode 2.3.2.

Vincoli imposti, che tutte le opzioni rispettano: bash (RV-6, CV-2), una sola esecuzione (RF-1), OpenCode 2.3.2 (VE-2026-11-17.2, VE-2026-11-26.4).

Criteri:
1. una sola esecuzione, con la versione del pacchetto;
2. si scrive solo nella configurazione di OpenCode del progetto;
3. il plugin si carica in OpenCode 2.3.2;
4. arrivano le dipendenze a runtime;
5. nessuno strumento nuovo per costruire il pacchetto;
6. nessuna pubblicazione su un registro esterno.

## Decisione

Lo script copia i sorgenti nel progetto e installa le dipendenze con npm. La copia è provata con OpenCode 2.3.2 e Node.js 26.13.1, con `mermaid` 12.3.0 tra le dipendenze.

- Si esegue con `bash installa.sh <cartella-del-progetto>`. Lo script sta nella radice del prodotto, non in `src/`, dove c'è solo TypeScript.
- Copia `src/*.ts` in `.opencode/speccheck/`. Scrive `.opencode/plugins/speccheck/index.ts`, che rimanda a `../../speccheck/plugin.ts`.
- Copia le skill e i comandi che cominciano con `speccheck`, da `.opencode/skills/` e `.opencode/commands/`. Il prefisso è riservato.
- Copia `package.json` e `package-lock.json` in `.opencode/speccheck/` ed esegue lì `npm ci --omit=dev --ignore-scripts`. Se `npm ci` non riesce, lo script si ferma con errore.
- Scrive `.opencode/speccheck/.gitignore` con `node_modules/`, così git del progetto non vede le dipendenze.
- Se si riesegue, sostituisce solo i propri file. `speccheck.json` e `.speccheck/` restano.
- Alla fine mostra la versione e l'elenco di comandi, skill e tool.

## Alternative

| Criterio | Copia dei sorgenti più npm (scelta) | Pacchetto npm nella configurazione di OpenCode | File unico compilato |
|---|---|---|---|
| 1. Una sola esecuzione | sì | no: skill e comandi vanno copiati a parte | sì |
| 2. Solo configurazione di OpenCode | sì | sì | sì |
| 3. Si carica in OpenCode 2.3.2 | sì, anche con `mermaid` | da provare | da provare |
| 4. Dipendenze a runtime | sì, con npm | sì | sì, dentro il file |
| 5. Nessuno strumento nuovo | sì | sì | no: serve un bundler |
| 6. Nessuna pubblicazione | sì | no: ogni versione va pubblicata su npm | sì |

Il pacchetto npm è scartato per i criteri 1 e 6. Il file compilato è scartato per il criterio 5.

## Conseguenze

- `src/` resta senza sottocartelle, oppure la copia diventa ricorsiva.
- Il punto d'ingresso del repository resta per lo sviluppo. Quello del progetto verificato lo scrive lo script.
- Se manca una dipendenza, OpenCode non carica il plugin, neanche `speccheck_stato`. L'API dice solo «Plugin failed to load»: la causa è nel log del server.
- Limiti:
  - l'installazione richiede npm e la rete;
  - le dipendenze occupano 200 MB nel progetto;
  - lo script non è provato su macOS.
- Prerequisiti, regole di OpenSpec, aggiornamento, rimozione e ripristino: decisione 06.

## Fonti

- PR di prova dal branch `ambiente/prova-mermaid-plugin`, con il resoconto della prova locale del 2026-12-05 nella descrizione: https://github.com/SW2-Corporation/speccheck/pull/11 (ultimo accesso: 2026-12-05).
  - Versioni: bash 5.3.20, npm 11.20.0, Node.js 26.13.1, OpenCode 2.3.2, `mermaid` 12.3.0.
  - Il branch ha uno script con i passi di questa decisione, `mermaid` tra le dipendenze e un plugin di prova che all'avvio legge `diagramma.mmd` della #1.
  - Comandi: `bash src/installa.sh <cartella di prova>`. Poi, nella cartella di prova, `opencode serve --hostname 127.0.0.1 --port 47124`, e due volte `opencode api --server http://127.0.0.1:47124 GET /api/plugin`, con la password del server in `OPENCODE_PASSWORD`.
  - Esito: plugin `"status":"active"`, diagramma letto con 3 attori, 3 casi d'uso e 6 relazioni. Senza `node_modules` il plugin risulta `"failed"`, con `Cannot find package 'mermaid'` nel log.
- speccheck#1, `modello-casi-d-uso/prova-formati/leggi-diagramma-mermaid.mjs`: legge un diagramma con il parser di Mermaid 12.3.0 in Node.js. https://github.com/SW2-Corporation/speccheck/pull/1 (ultimo accesso: 2026-12-04).
- Analisi dei Requisiti v0.1.0: RF-1, RF-5, RF-19–RF-22, RV-1, RV-6, RV-9, RV-17, A23.
- Verbali esterni del 2026-11-17 (v1.0.1) e del 2026-11-26 (v1.0.0).

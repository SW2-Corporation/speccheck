# 06. Installazione completa e regole di OpenSpec

## Stato

proposta

## Contesto

Il change `mvp-installazione` completa lo script della 03 con prerequisiti, ripristino, regole di SpecCheck nella configurazione di OpenSpec, aggiornamento e rimozione. Quali sono i prerequisiti? Dove e come si scrivono le regole, senza toccare quelle del progetto?

La scelta della 03, cioè la copia dei sorgenti più npm, non cambia.

Requisiti del change (Analisi dei Requisiti v0.1.1):
- RF-2, RF-3 e A22: prerequisiti controllati prima di installare;
- RF-4: se qualcosa non si installa, il progetto torna come prima;
- RF-6, RF-7: versione uguale, più recente o precedente;
- RF-8–RF-10 e UC2: rimozione, con o senza i dati;
- RF-126–RF-128 e A23: regole in `openspec/config.yaml`, progetto senza OpenSpec, sostituzione delle sole regole di SpecCheck;
- RF-167, RF-168 e A35: regole per `design.md` e `tasks.md`.

Requisiti di altri change:
- RV-6, RV-9 (A24) e RV-17 (`poc-pacchetto`): bash, solo file e regole propri, OpenCode 2.3.2;
- RV-12 e RV-33 (`poc-lettura-ingressi`): i formati che le regole chiedono;
- RF-152 (`poc-verifica-change`): il riepilogo dice se applicare il change;
- RF-136 e RF-157 (`mvp-pre-proposta`), A5 e A17: la pre-proposta che le regole fanno riportare in `proposal.md`;
- RV-8 (`mvp-pacchetto`): versioni di OpenCode supportate solo se provate.

Verbali: VE-2026-11-17.2 e VE-2026-11-17.4 (SpecCheck a monte della proposta di OpenSpec), VE-2026-11-26.4 (OpenCode 2.3.2). Il modello di A35 è da confermare con Zucchetti (VE-2026-11-17.6).

Criteri:
1. le altre regole del progetto restano uguali (RF-128, RV-9);
2. un file non valido si scopre prima di scrivere (RF-4, UC1 4c);
3. nessuno strumento nuovo da installare oltre a bash, Node.js e npm (RV-6, 03);
4. il file si legge come lo legge OpenSpec 2.1.1;
5. le regole di SpecCheck si riconoscono dopo un cambio di versione (RF-128, RF-8);
6. si controlla l'OpenCode che lo sviluppatore usa (RF-2, UC1).

## Decisione

`installa.sh` controlla i prerequisiti prima di scrivere, prepara tutto in una cartella temporanea e scrive le regole con la libreria `yaml` 2.9.1, eseguita da Node.js. Versioni provate: Node.js 26.13.1, npm 11.20.0, OpenSpec 2.1.1, `yaml` 2.9.1, OpenCode 2.3.2.

```sh
bash installa.sh <cartella-del-progetto>
bash installa.sh --rimuovi [--cancella-dati] <cartella-del-progetto>
```

### Prerequisiti

- **OpenCode:** il primo `opencode` del PATH. `opencode --version` deve dare la versione di `@opencode/cli` in `package.json`, oggi 2.3.2, e solo quella (RV-17, RV-8).
- **Node.js e npm:** Node.js della versione di `engines.node` (26); di npm basta che ci sia. Servono per `npm ci` e per le regole. La copia nel progetto non ha `.npmrc`, quindi `engines` lo controlla lo script.
- **Ordine:** argomenti, cartella, prerequisiti. Lo script elenca tutti i prerequisiti mancanti ed esce con 3 senza scrivere niente, nemmeno `.opencode/`.

### Regole di OpenSpec

- **File:** `openspec/config.yaml` (o `config.yml`) nella radice del progetto, l'unico che OpenSpec legge; il percorso `openspec` di `speccheck.json` non conta. Se c'è, il progetto usa OpenSpec (RF-126). Se manca, lo script non lo crea e dice di rieseguirlo dopo `openspec init` (RF-127).
- **Campi:** `rules.proposal`, `rules.specs`, `rules.design`, `rules.tasks`, e `operations.apply.guidance` per la verifica prima dell'applicazione. OpenSpec li passa all'agente con le istruzioni del documento o dell'applicazione.
- **Sostituzione:** ogni regola di SpecCheck comincia con `[SpecCheck] `. Da questi elenchi si tolgono le voci con il prefisso e in coda si aggiungono quelle nuove; le altre restano. Elenchi e chiavi rimasti vuoti si tolgono. Un file che non cambia non si riscrive.
- **Errori, prima di scrivere:** YAML non valido, con riga e colonna; `rules`, `operations` o `operations.apply` che non sono una mappa; uno degli elenchi che non è un elenco (UC1 4c).
- **Modulo:** `src/regole-openspec.ts`, con i testi in una costante. `installa.sh` lo esegue con Node.js dalla copia installata, che ha `yaml`.

I testi sono in italiano, come i titoli che SpecCheck legge (01). Ognuno comincia con `[SpecCheck] `:

| Campo | Regola | Requisiti |
|---|---|---|
| `rules.proposal` | Scrivi la sezione "## Casi d'uso", con una sottosezione per caso d'uso del change il cui titolo comincia con l'identificativo: "### UC1 Prestito di un libro". Se la proposta parte da una pre-proposta di SpecCheck, la sezione riporta la pre-proposta senza cambiarla. | RF-126, RV-33 |
| `rules.proposal` | In "## What Changes" motiva ogni cambiamento con l'identificativo del caso d'uso da cui nasce, se ne ha uno. | RF-126 |
| `rules.specs` | Il nome di ogni requisito comincia con il suo identificativo: "### Requirement: REQ-12 Prestito di un libro". | RF-126, RV-12 |
| `rules.specs` | Nella descrizione dichiara i casi d'uso da cui il requisito deriva con la riga "Casi d'uso: UC1, UC1.2" e, se non è funzionale, il tipo con la riga "Tipo: qualità", "Tipo: prestazionale" o "Tipo: vincolo". | RF-126, RV-12 |
| `rules.design` | Per ogni decisione riporta le alternative considerate, la motivazione e gli identificativi dei requisiti del change che soddisfa. | RF-167 |
| `rules.tasks` | Ogni compito cita gli identificativi dei requisiti che realizza. | RF-168 |
| `operations.apply.guidance` | Prima di scrivere il codice verifica il change con la skill speccheck-confronto, e non scriverlo se il riepilogo dice di non applicare il change. | RF-126, RF-152 |

- **Pre-proposta:** la regola di `proposal.md` la fa riportare nella sezione dei casi d'uso (A5, A17), perché lo sviluppatore avvia la proposta da essa (RF-157). Il suo formato lo decide `mvp-pre-proposta` (RF-136).
- **Applicazione:** la regola rimanda al riepilogo, che dice se applicare il change (RF-152), e non ripete la condizione: se questa cambia, la regola resta uguale.
- **Marcatori:** la regola di `tasks.md` porta l'agente a scriverli nel codice e nei test (RF-62, A35).

### Versione installata

È `version` di `.opencode/speccheck/package.json`, che la 03 copia già, confrontata numero per numero con quella dello script. SpecCheck è installato se c'è un suo file in `.opencode/` o una regola `[SpecCheck]`.

| Nel progetto | Componenti | Regole |
|---|---|---|
| niente | installati | aggiunte |
| versione precedente, o senza `package.json` leggibile | sostituiti (RF-7) | aggiunte o sostituite |
| stessa versione | invariati (RF-6) | aggiunte o sostituite (A23) |
| versione più recente | invariati (RF-6) | invariate; codice 0 |

`speccheck.json` e `.speccheck/` stanno fuori da `.opencode/`, quindi restano (RF-7).

### Installazione in tre fasi (RF-4)

1. **Preparazione** in `.opencode/.speccheck-nuovo.XXXXXX`: i file della 03 e `npm ci`. Con la stessa versione non serve.
2. **Calcolo** del nuovo `config.yaml` nella stessa cartella.
3. **Sostituzione:** i vecchi file vanno nella cartella temporanea, poi entrano i nuovi e il nuovo `config.yaml`. Se un passo non riesce, i vecchi tornano al loro posto.

Se la fase 1 o la 2 non riesce, il progetto non è stato toccato. All'uscita la cartella temporanea si toglie sempre, e `.opencode/` se l'ha creata lo script ed è vuota.

Scenario principale di UC1:

```mermaid
sequenceDiagram
  actor Sv as Sviluppatore
  participant I as Installazione
  participant O as OpenCode
  participant N as npm
  participant J as Node.js
  Sv->>I: bash installa.sh progetto
  I->>O: opencode --version
  O-->>I: opencode v2.3.2
  Note over I: Node.js 26 e npm,<br/>versione installata
  I->>N: npm ci, nella cartella temporanea
  N-->>I: dipendenze
  I->>J: node regole-openspec.ts
  Note over J: legge config.yaml,<br/>toglie e aggiunge<br/>le regole [SpecCheck]
  J-->>I: nuovo config.yaml
  Note over I: sostituisce i file<br/>e config.yaml
  I-->>Sv: versione, regole, comandi
```

### Rimozione

- `--rimuovi` toglie i file di SpecCheck in `.opencode/` e le regole `[SpecCheck]`, e dice che `speccheck.json` e `.speccheck/` restano (RF-8).
- `--cancella-dati`, solo con `--rimuovi`, cancella anche quelli: è la richiesta esplicita di RF-9.
- Prima si calcola il nuovo `config.yaml` con il modulo della copia installata, poi i file vanno nella cartella temporanea, che si toglie all'uscita. Se un passo non riesce, tutto torna com'era. Una copia del PoC non ha il modulo, ma non ha scritto regole.
- Se ci sono regole `[SpecCheck]` ma la copia installata non ha il modulo, per esempio perché `.opencode/speccheck/` è stata cancellata a mano: codice 1 e nessun file cambiato.
- Prerequisiti: solo Node.js, come nell'installazione, e solo se ci sono regole `[SpecCheck]` da togliere. Se manca, codice 3 e nessun file cambiato. OpenCode e npm non servono: RF-2 vale prima di installare.
- Senza SpecCheck installato: un messaggio, nessun file cambiato, codice 0 (RF-10).

### Codici d'uscita e messaggi

| Codice | Quando | Il progetto |
|---|---|---|
| 0 | installato, aggiornato o già aggiornato; rimosso, o non installato con `--rimuovi` | cambia solo quello che dice il messaggio |
| 1 | cartella non valida; installazione o rimozione non riuscita | come prima |
| 2 | uso sbagliato | non toccato |
| 3 | prerequisito mancante | non toccato |

Il 3 separa «sistema l'ambiente» da «installazione non riuscita», per i test e per chi automatizza. Gli errori vanno sullo standard error, come nella 03.

| Caso | Messaggio |
|---|---|
| uso | `Uso: installa.sh [--rimuovi [--cancella-dati]] <cartella-del-progetto>` |
| prerequisito | `Prerequisito mancante: OpenCode <trovata> in <percorso>, SpecCheck <versione> richiede OpenCode <richiesta>.` Lo stesso per Node.js. Se un programma manca: `Prerequisito mancante: npm non trovato.` Alla fine: `Nessun file del progetto è cambiato.` |
| non riuscita | `Installazione non riuscita: dipendenze (npm ci, vedi sopra). Il progetto è come prima.`, oppure `regole di OpenSpec (<file>: <motivo>)` o `componenti (<file>: <motivo>)` al posto delle dipendenze |
| installato | `SpecCheck <versione> installato in <progetto>/.opencode`, poi comandi, skill e tool come nella 03 |
| RF-7 | `SpecCheck aggiornato da <installata> a <versione>; speccheck.json e .speccheck/ restano come sono.` |
| RF-6 | `SpecCheck <versione> è già installato: componenti invariati.`, oppure `Nel progetto c'è SpecCheck <installata>, più recente di questo script (<versione>): nessun file cambiato.` |
| regole | `Regole di OpenSpec aggiunte in <file>.` (o `sostituite`, `già aggiornate`) |
| RF-127 | `Regole di OpenSpec non aggiunte: il progetto non ha openspec/config.yaml. Dopo "openspec init", riesegui: bash installa.sh <progetto>` |
| RF-8, RF-9 | `SpecCheck rimosso da <progetto>: componenti e regole di OpenSpec. speccheck.json e .speccheck/ restano.` (con `--cancella-dati`: `speccheck.json e .speccheck/ sono cancellati.`) |
| RF-10 | `SpecCheck non è installato in <progetto>: nessun file cambiato.` |
| rimozione non riuscita | `Rimozione non riuscita: <file>: <motivo>. Il progetto è come prima.` Senza il modulo: `Rimozione non riuscita: in <file> ci sono regole [SpecCheck], ma manca .opencode/speccheck/regole-openspec.ts. Reinstalla SpecCheck, poi riesegui la rimozione.` |

## Alternative

Per scrivere le regole:

| Criterio | `yaml` 2.9.1 con Node.js (scelta) | `sed` e `awk` | Blocco tra due commenti |
|---|---|---|---|
| 1. Altre regole uguali | sì, nei valori; può cambiare qualche spazio | no, con regole scritte come `[a, b]` o su più righe | no, se `rules.proposal` c'è già: la chiave si ripete |
| 2. File non valido scoperto prima | sì, con riga e colonna | no | no |
| 3. Nessuno strumento nuovo | sì: la libreria arriva con `npm ci` | sì | sì |
| 4. Letto come OpenSpec | sì: è la libreria di OpenSpec | no | non serve |

Scartati: `sed` e `awk` per i criteri 1, 2 e 4, il blocco per 1 e 2. La CLI di OpenSpec non è un'opzione: `openspec config` cambia solo la configurazione globale.

Per riconoscere le regole di SpecCheck:

| Criterio | Prefisso `[SpecCheck] ` (scelta) | Registro delle regole scritte | Commento YAML accanto alla voce |
|---|---|---|---|
| 5. Riconoscibili dopo un cambio di versione | sì | no, se il registro manca o la voce è cambiata a mano | no, se il file si riformatta |

Registro e commento sono scartati per il criterio 5. Il prefisso mostra anche a sviluppatore e agente da dove viene la regola.

Per scegliere quale OpenCode controllare:

| Criterio | Primo `opencode` del PATH (scelta) | Prima `node_modules/.bin/opencode` del progetto |
|---|---|---|
| 6. È l'OpenCode usato | sì, se lo sviluppatore lo avvia con `opencode` | no, se il progetto ha `@opencode/cli` ma lo sviluppatore usa quello di sistema |

Il binario del progetto è scartato per il criterio 6. Con `npx` o `npm test`, `node_modules/.bin` è già in testa al PATH.

Uno script di rimozione a parte è escluso da UC2, passo 1.

## Conseguenze

Vincoli:
- Installazione (04) non usa altri componenti, ma dipende da `yaml`; `src/regole-openspec.ts` lo usa solo `installa.sh`;
- il prefisso `[SpecCheck] ` è riservato, come `speccheck` per skill e comandi (03).

Limiti:
- servono Node.js 26 e npm anche per le regole;
- dopo una sostituzione il file può cambiare in qualche spazio, non nei valori;
- per OpenSpec, `operations.apply.guidance` è un consiglio all'agente, non un controllo;
- per reinstallare la stessa versione si rimuove e si installa;
- una regola `[SpecCheck]` cambiata a mano si sostituisce;
- uno store di OpenSpec (chiave `store`) non è provato.

Rischi:
- se Zucchetti cambia il modello di A35, cambiano i testi, non il meccanismo;
- con un'altra versione di OpenCode nel PATH lo script rifiuta, anche se lo sviluppatore avvia la 2.3.2 in un altro modo. Il messaggio dice quale binario ha controllato.

Codice e test:
- `yaml` 2.9.1 tra le dipendenze, dopo la sua riga nella tabella degli strumenti delle Norme;
- `installa.sh` e `src/regole-openspec.ts`, come sopra;
- test: prerequisiti con un `opencode` finto nel PATH; RF-127 e RF-128 con regole e commenti del progetto; i file non validi; un passo della sostituzione che non riesce; ogni riga della tabella delle versioni; rimozione con e senza dati, senza SpecCheck, e con regole ma senza Node.js o senza il modulo; con la CLI di OpenSpec, `openspec instructions` mostra le regole;
- il README: la sezione «Installazione in un progetto», e `src/regole-openspec.ts` accanto a `installa.sh` nella tabella «File per componente».

## Fonti

- Prova di `yaml` con OpenSpec 2.1.1, in locale il 2026-12-15, da ripetere nel PoC con la PR di prova dal branch `ambiente/prova-regole-openspec`.
  - Versioni: Node.js 26.13.1, npm 11.20.0, `@fission-ai/openspec` 2.1.1, `yaml` 2.9.1.
  - Comandi, in una cartella vuota con `npm install --ignore-scripts --save-exact @fission-ai/openspec@2.1.1 yaml@2.9.1` e `DO_NOT_TRACK=1`: `npx openspec init --tools none progetto`; in `progetto`, `npx openspec new change prova`; lo script aggiunge le regole; poi `npx openspec instructions <documento> --change prova` per `proposal`, `specs`, `design`, `tasks` e `apply`.
  - Esito:
    - le regole compaiono nelle istruzioni di ogni documento, le indicazioni in quelle di `apply` («Operation Guidance (advisory)»);
    - su un file con regole e commenti del progetto, dopo aggiunta, sostituzione e rimozione valori e commenti restano; cambiano solo alcuni spazi. Il file di `init` torna identico, e una seconda aggiunta non lo cambia;
    - YAML non valido, `rules` come elenco e `rules.proposal` come testo danno un errore, e il file resta com'era;
    - `init` su un `openspec/` esistente aggiunge solo `config.yaml`; `openspec config` cambia solo la configurazione globale.
- `@fission-ai/openspec` 2.1.1: https://registry.npmjs.org/@fission-ai/openspec/-/openspec-2.1.1.tgz (ultimo accesso: 2026-12-15). In `dist/core/project-config.d.ts`, `ProjectConfigSchema` dà `rules` come mappa da documento a elenco di testi e `operations.apply.guidance` come elenco; `resolveConfigFilePath` cerca `.yaml` e `.yml`. Il `package.json` dipende da `yaml` ^2.8.3.
- `yaml` 2.9.1: https://registry.npmjs.org/yaml/-/yaml-2.9.1.tgz (ultimo accesso: 2026-12-15). Licenza ISC, senza dipendenze, 1,3 MB; già in `package-lock.json` come dipendenza di OpenSpec.
- OpenCode 2.3.2: dopo `npm ci`, `npx opencode --version` stampa `opencode v2.3.2`.
- Decisioni 01, 02, 03 e 04.
- Analisi dei Requisiti v0.1.1: change `mvp-installazione`, UC1 e UC2, requisiti citati sopra, assunzioni A5, A17, A22, A23, A24 e A35.
- Verbali esterni del 2026-11-17 (v1.0.1) e del 2026-11-26 (v1.0.1).
- Norme di Progetto v0.19.0: «Progettazione», «Codifica del PoC» e tabella degli strumenti.

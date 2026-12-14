# 05. Lettura completa degli ingressi

## Stato

Proposta

## Contesto

Il change `mvp-lettura-ingressi` completa la lettura degli ingressi in tre punti:
- legge nel codice i marcatori di tracciamento (passo 6 di UC4.1);
- calcola i requisiti in vigore con i change non archiviati;
- mostra il risultato allo sviluppatore con il controllo degli ingressi (UC4).

Con quali componenti? E come si trova la parte di codice collegata a un marcatore?

La decisione 04 resta l'architettura del PoC: questa aggiunge i componenti dell'incremento.

Requisiti del change `mvp-lettura-ingressi` (Analisi dei Requisiti v0.1.0):
- RF-27, RF-28, RV-14 e A12: un marcatore è un commento, o il nome di un test, con la parola chiave e l'identificativo di un requisito. Collega il file intero, la dichiarazione che segue o il test;
- RV-13 e A11: codice e test in TypeScript;
- RF-35, RF-131, RF-158 e A28: tre discrepanze degli ingressi nuove;
- RF-130, RF-169 e A5: requisiti in vigore con i change non archiviati, nel change e nelle verifiche del progetto;
- RF-165: un `proposal.md` o un `design.md` assente è un ingresso mancante del change;
- RF-15, RF-16 e UC4: controllo a richiesta dello sviluppatore, con un riepilogo e senza il modello;
- RP-1, desiderabile: lettura entro 5 secondi sul progetto di prova.

Requisiti di altri change:
- RV-3 e RV-5 (`mvp-pacchetto`): comandi di OpenCode e calcoli deterministici;
- RQ-12 (`mvp-pacchetto`), desiderabile: un lettore nuovo non cambia quelli esistenti;
- RQ-1 (`poc-lettura-ingressi`): stesso risultato dagli stessi file.

Verbali:
- VE-2026-11-26.3: prove sul codice TypeScript;
- VE-2026-11-17.2 e VE-2026-11-26.4: OpenSpec e OpenCode 2.3.2, come nella 04.

La parola chiave dei marcatori non è ancora concordata con Zucchetti (A12).

Criteri:
1. copre RF-27, RF-28 e RV-14, con file e riga;
2. stesso risultato, senza il modello (RQ-1, RV-5);
3. nessuna dipendenza nuova a run time;
4. tempo di lettura (RP-1);
5. un linguaggio nuovo non cambia i lettori esistenti (RQ-12).

## Decisione

SpecCheck costruisce un lettore proprio del codice TypeScript, senza dipendenze, e aggiunge un comando per il controllo degli ingressi. Non ci sono tecnologie nuove:
- OpenCode 2.3.2 e `@opencode/plugin` 2.3.2, come nella 04;
- TypeScript 7.0.2 e Node.js 26, quelli della tabella degli strumenti delle Norme.

| Componente | Compito | Casi d'uso |
|---|---|---|
| Controllo degli ingressi (nuovo) | chiede la lettura e scrive il riepilogo | UC4 |
| Lettura del codice TypeScript (nuovo) | legge i marcatori di un file `.ts` e le parti collegate | UC4.1 |
| Plugin | registra anche il comando `/speccheck-controllo-ingressi` | UC4 |
| Lettura degli ingressi | passa i file `.ts` al lettore, poi calcola i requisiti in vigore e le discrepanze RF-35, RF-131 e RF-158 | UC4.1 |
| Lettura delle specifiche | legge anche REMOVED e RENAMED delle specifiche delta | UC4.1 |

### Struttura

Il diagramma mostra solo i componenti nuovi e quelli che cambiano. Il resto è nella 04.

```mermaid
classDiagram
  direction TB
  class Plugin["Plugin"] {
    <<component>>
  }
  class ControlloIngressi["Controllo degli ingressi"] {
    <<component>>
  }
  class LetturaIngressi["Lettura degli ingressi"] {
    <<component>>
  }
  class LetturaSpecifiche["Lettura delle specifiche"] {
    <<component>>
  }
  class LetturaCodiceTS["Lettura del codice TypeScript"] {
    <<component>>
  }
  class OpenCode["OpenCode"] {
    <<interface>>
    +command.transform(editor)
    +add(comando)
    +session.synthetic(messaggio)
  }
  Plugin ..> OpenCode : «use»
  Plugin ..> ControlloIngressi : «use»
  ControlloIngressi ..> LetturaIngressi : «use»
  LetturaIngressi ..> LetturaSpecifiche : «use»
  LetturaIngressi ..> LetturaCodiceTS : «use»
```

OpenCode ha solo le operazioni del comando, già nella 04.

### Marcatori

- **Parola chiave:** `@req`, poi uno o più spazi e l'identificativo, nella forma della 01 (`REQ-12`). È l'esempio di A12. Resta questa finché non è concordata con Zucchetti, e nel codice è una costante sola.
- **Più marcatori:** un commento o un nome con più marcatori ne dà uno per ciascuno (`@req REQ-1 @req REQ-2`).
- **Nomi dei test:** il nome è il primo argomento di `test`, `it` o `describe`, anche con `.skip`, `.only` e `.todo`, se è una stringa scritta per intero (tra apici inversi, senza `${`). Così valgono `node:test`, Vitest e Jest. `@req` in un'altra stringa non è un marcatore.
- **Lettura:** il lettore scorre il file una volta e distingue codice, commenti, stringhe, template ed espressioni regolari. Le parentesi contano solo nel codice.
- **File:** solo `.ts`, non `.tsx`.

Parte collegata (RF-28):

| Marcatore | Parte collegata |
|---|---|
| commento preceduto solo da commenti e righe vuote | il file intero |
| altro commento | dalla prima riga di codice dopo il commento alla prima riga alla cui fine tutte le parentesi `( [ {` aperte da lì sono chiuse |
| nome di un test | dalla riga della chiamata alla riga che chiude la sua `(`. Per `describe` è il gruppo intero |

I decoratori fanno parte della dichiarazione che decorano. Se la parte trovata contiene solo decoratori (`@`, un nome ed eventuali argomenti tra parentesi), continua con la parte che segue, con la stessa regola. Così un marcatore prima di `@Injectable()`, su una riga sua, collega anche la classe.

Un commento nel corpo di una funzione segue la stessa regola: collega l'istruzione che segue, per esempio un `if` con il suo blocco. Per collegare la funzione, il marcatore va prima della funzione. Gli esempi di A12, cioè una funzione, un metodo o una classe, sono i casi più comuni della stessa regola.

Errori di lettura:
- un marcatore senza codice dopo, nel suo blocco o nel file, dà un errore per quel marcatore, e gli altri restano (RF-30);
- una stringa, un commento o una parentesi non chiusi alla fine del file danno un errore con la riga, e il file si esclude (UC4.1, 6b).

### Requisiti in vigore

Lettura delle specifiche legge anche REMOVED e RENAMED. Ogni requisito delle specifiche delta ha un'operazione: aggiunto, modificato, rimosso o rinominato.
- Un requisito rimosso ha solo identificativo, change, file e riga. In REMOVED, come in ADDED e MODIFIED, valgono solo i titoli `### Requirement:` (01).
- Un requisito rinominato, con le righe `FROM:` e `TO:` come in OpenSpec 2.1.1, vale come modificato, con il nome di `TO`.
  - Il testo resta quello delle specifiche principali, o quello del MODIFIED dello stesso change.
  - Se `TO` ha un identificativo diverso da `FROM`, o se una delle due righe manca, c'è un errore di lettura.

Un change tocca un requisito se lo aggiunge, lo modifica, lo rimuove o lo rinomina. Dopo aver letto tutto, Lettura degli ingressi calcola:
- i requisiti in vigore in ogni change non archiviato: quelli delle specifiche principali, con le sole modifiche di quel change (RF-130);
- i requisiti in vigore nel progetto: quelli delle specifiche principali, con le modifiche dei change. Un requisito toccato da più change vale come nelle specifiche principali, e non vale se queste non lo contengono (RF-130, RF-169);
- le discrepanze RF-158, cioè i requisiti toccati da più change, ognuno con i suoi change.

Il calcolo si rifà a ogni lettura, senza memoria tra due letture (RQ-1).

Le altre discrepanze nuove:
- RF-35: un marcatore con un requisito che non c'è né nelle specifiche principali né in un change non archiviato. Un requisito rimosso c'è ancora;
- RF-131: un caso d'uso inesistente nella sezione dei casi d'uso di un `proposal.md`. Per la pre-proposta registrata il controllo lo aggiunge il change `mvp-pre-proposta`, che ne decide il formato (RF-136).

Il risultato della lettura cambia così rispetto alla 04:

| Parte | Cosa cambia | Requisiti |
|---|---|---|
| requisiti | si aggiunge l'operazione | RF-130 |
| requisiti in vigore (nuova) | nel progetto e in ogni change | RF-130, RF-169 |
| marcatori (nuova) | requisito, file, riga, tipo (`commento` o `test`), prima e ultima riga della parte collegata | RF-27, RF-28 |
| ingressi mancanti | invariata: comprende già `proposal.md` o `design.md` assenti | RF-29, RF-165 |
| discrepanze degli ingressi | si aggiungono RF-35, RF-131 e RF-158 | RF-35, RF-131, RF-158 |

### Controllo degli ingressi

- Il Plugin aggiunge `/speccheck-controllo-ingressi` con `command.transform`, come `/speccheck-ultima-verifica` (04). Il riepilogo entra nella sessione con `session.synthetic` e `resume: false`, senza il modello.
- Controllo degli ingressi chiede la lettura e scrive il riepilogo. Non scrive nel Registro, perché il controllo non è una verifica.
- Il riepilogo contiene:
  - una riga con i numeri di RF-16: casi d'uso, requisiti in vigore nel progetto, change non archiviati, collegamenti dichiarati e marcatori. I collegamenti dichiarati sono le coppie di requisito e caso d'uso delle righe `Casi d'uso:`;
  - gli elenchi di ingressi mancanti, errori di lettura, discrepanze e avvisi. Ogni voce sta su una riga, con file e riga, in ordine di percorso;
  - se la configurazione manca o non è valida, solo il motivo e il rimando al README (UC4, 2a).

Scenario principale di UC4, con il passo 6 di UC4.1:

```mermaid
sequenceDiagram
  actor Sv as Sviluppatore
  participant O as OpenCode
  participant P as Plugin
  participant C as Controllo<br/>degli ingressi
  participant L as Lettura<br/>degli ingressi
  participant T as Lettura del codice<br/>TypeScript
  Sv->>O: /speccheck-controllo-ingressi
  O->>P: comando
  P->>C: controlla(radice)
  C->>L: leggi(radice)
  Note over L: legge speccheck.json,<br/>casi d'uso e specifiche<br/>come nella 04
  loop ogni file .ts del codice
    L->>T: leggi(testo, percorso)
    T-->>L: marcatori, errori di lettura
  end
  Note over L: requisiti in vigore,<br/>discrepanze
  L-->>C: risultato della lettura
  C-->>P: riepilogo
  P->>O: session.synthetic(riepilogo)
  O-->>Sv: riepilogo, senza il modello
```

## Alternative

Per la parte collegata:

| Criterio | Lettura propria (scelta) | Compilatore di TypeScript 7.0.2 |
|---|---|---|
| 1. Copre RF-27, RF-28 e RV-14 | sì, con i limiti delle Conseguenze | sì, con l'albero sintattico |
| 2. Stesso risultato, senza il modello | sì | sì |
| 3. Nessuna dipendenza nuova a run time | sì | no: `typescript` passa tra le dipendenze. La sua API si importa solo da `typescript/unstable/*` e avvia il programma `tsgo` del pacchetto della piattaforma |
| 4. Tempo | una passata per file, nello stesso processo | un processo `tsgo` in più, a cui si mandano i file |
| 5. Lettori esistenti invariati | sì | sì |

Il compilatore è scartato per il criterio 3. Collegare la funzione che contiene il commento, invece dell'istruzione che segue, chiederebbe di riconoscere le dichiarazioni. La lettura propria non lo fa.

Per dove si leggono i marcatori:

| Criterio | Un lettore per linguaggio (scelta) | Dentro Lettura degli ingressi |
|---|---|---|
| 1. Copre RF-27, RF-28 e RV-14 | sì | sì |
| 2. Stesso risultato, senza il modello | sì | sì |
| 5. Lettori esistenti invariati | sì: un linguaggio nuovo è un lettore nuovo, scelto dall'estensione | no: un linguaggio nuovo cambia Lettura degli ingressi |

La lettura dentro Lettura degli ingressi è scartata per il criterio 5.

Per il comando vale il confronto della 04: il tool è scartato perché il suo risultato torna al modello e non si prova senza il modello. In UC4, poi, l'attore è solo lo sviluppatore, e RV-3 chiede un comando di OpenCode per il controllo degli ingressi.

## Conseguenze

Vincoli:
- il lettore del codice è una funzione pura, come gli altri lettori: il disco lo usa solo Lettura degli ingressi;
- Controllo degli ingressi non usa il Registro delle verifiche;
- le dipendenze vanno in un solo verso, come nel diagramma.

Limiti:
- un'espressione su più righe senza parentesi collega solo la sua prima riga;
- un marcatore nel corpo di una funzione non collega la funzione;
- si leggono solo i file `.ts`;
- un requisito escluso per un errore di lettura fa sembrare inesistente il requisito dei suoi marcatori (RF-35), come nel limite della 01;
- RF-131 sulla pre-proposta registrata arriva con `mvp-pre-proposta`.

Rischi:
- La parola chiave non è concordata (A12). Se Zucchetti ne sceglie un'altra, cambiano la costante e i test.
- Se la lettura propria non regge sul progetto di prova o sul codice di SpecCheck, si rivaluta il compilatore quando la sua API non sarà più `unstable`.

Codice e test:
- il lettore del codice, con i test:
  - le tre parti di RF-28, un marcatore nel corpo di una funzione, una classe con decoratori, `test.skip`;
  - `{` e `@req` dentro stringhe, template ed espressioni regolari;
  - i due errori di lettura;
  - nessun errore di lettura sul codice e sui test di SpecCheck (A11, RV-13);
- Lettura delle specifiche con REMOVED e RENAMED;
- Lettura degli ingressi con i requisiti in vigore, RF-35, RF-131 e RF-158;
- Controllo degli ingressi e il comando, con un test che avvia OpenCode come server senza modello e usa `session.command`, come per `/speccheck-ultima-verifica`;
- i marcatori nel codice di `esempi/progetto-cinema`, per RF-16 e RP-1;
- il test dell'architettura, con i due componenti nuovi;
- il README, con il comando e il formato dei marcatori.

## Fonti

- `typescript` 7.0.2: https://registry.npmjs.org/typescript/-/typescript-7.0.2.tgz (ultimo accesso: 2026-12-13). È la versione della tabella degli strumenti, già tra le dipendenze di sviluppo. Dopo `npm ci`, in `node_modules/typescript/`:
  - in `package.json`, `exports` ha `.`, che dà solo la versione, e i percorsi `./unstable/...`. `optionalDependencies` ha un pacchetto `@typescript/typescript-<piattaforma>` per ognuna di 20 piattaforme;
  - in `dist/api/options.d.ts`, `ClientSpawnOptions.tsserverPath` dice «Path to the tsgo executable. Defaults to the bundled tsgo binary.»;
  - su Linux x64, `du -sh node_modules/@typescript` dà 27 MB.
- OpenSpec 2.1.1: https://registry.npmjs.org/@fission-ai/openspec/-/openspec-2.1.1.tgz (ultimo accesso: 2026-12-13). Dopo `npm ci`, `node_modules/@fission-ai/openspec/schemas/spec-driven/schema.yaml` dice «RENAMED Requirements: Name changes only - use FROM:/TO: format».
- Decisioni 01, 02 e 04.
- Analisi dei Requisiti v0.1.0: change `mvp-lettura-ingressi`, UC4 e UC4.1, requisiti citati sopra, assunzioni A5, A11, A12 e A28.
- Verbali esterni del 2026-11-17 (v1.0.1) e del 2026-11-26 (v1.0.0).
- Norme di Progetto v0.19.0: «Progettazione» e tabella degli strumenti.

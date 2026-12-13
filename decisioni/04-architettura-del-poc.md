# 04. Architettura del PoC

## Stato

proposta

## Contesto

Per le Norme di Progetto il PoC è una baseline tecnologica: la sua architettura descrive come lavorano insieme le tecnologie.

Qui si decide come si divide il lavoro tra:
- i componenti di SpecCheck;
- OpenCode 2.3.2, con agente, skill e tool;
- il modello linguistico;
- il parser di Mermaid.

In dettaglio si decide come si leggono gli ingressi (UC4.1), come si contano i tentativi del giudizio (RF-56 e RF-57), e con quali operazioni di OpenCode il plugin aggiunge il comando e il blocco delle scritture (RV-35 e RV-36).

Perimetro del PoC (Analisi dei Requisiti v0.1.0, tabella «Perimetro delle consegne» e sezione «Change e consegne»):

| Change | Casi d'uso |
|---|---|
| `poc-pacchetto` | UC1 |
| `poc-lettura-ingressi` | UC4.1 |
| `poc-verifica-change` | UC9, UC7.2 |
| `poc-verifica-codice` | UC8.2 |
| `poc-prove-opencode` | UC9, UC11 |

Requisiti che decidono la struttura:
- RV-28: il PoC legge casi d'uso e specifiche del progetto di prova e verifica un change;
- UC4.1, RQ-1, RF-18 e RF-29–RF-34: la lettura è comune a tutte le verifiche, senza modello e ripetibile. Si ferma solo senza configurazione: gli altri problemi li registra e prosegue;
- RF-144: la verifica la chiede lo sviluppatore o l'agente;
- RF-51–RF-57: il giudizio lo dà il modello, ed è accettato solo dopo un controllo deterministico (RF-55);
- RQ-14, desiderabile: al modello si mandano solo i testi del caso d'uso giudicato;
- RV-35 e RV-36, desiderabili: un comando che non passa dal modello, e un plugin che blocca l'agente.

Vincoli imposti:
- vincolo CV-3 del capitolato: le funzioni precise e l'analisi dei file stanno in un plugin, non nel modello;
- VE-2026-11-17.4: il controllo è una skill che cerca i casi d'uso in `proposal.md` e `design.md` prima dell'implementazione;
- VE-2026-11-17.2 e VE-2026-11-26.4: OpenCode 2.3.2 e OpenSpec;
- VE-2026-11-17.5: modelli gratuiti di OpenCode e modelli open-weight;
- Codifica del PoC: solo il plugin usa OpenCode, e i test della logica non usano né OpenCode né il modello.

Criteri per la lettura degli ingressi:
1. copre tutto UC4.1 (RF-17, RF-29–RF-34);
2. dà lo stesso risultato in ogni verifica (RQ-1);
3. non usa il modello;
4. si prova senza OpenCode né modello.

Criteri per i collegamenti simbolici negli ingressi:
1. in `openspec/` si leggono gli stessi file di OpenSpec 2.1.1, come chiede la decisione 01;
2. nessun file da fuori del progetto, perché i testi letti vanno al modello;
3. nessun file sparisce senza un errore di lettura (RF-30, A8).

Criteri per il comando (RV-35):
1. il contenuto arriva allo sviluppatore senza richieste al modello;
2. lo sviluppatore lo chiede da OpenCode (A25);
3. si prova senza il modello.

Criteri per il blocco delle scritture (RV-36):
1. rifiuta la scrittura e dice all'agente perché;
2. vale per ogni tool che scrive, senza un elenco di nomi di tool;
3. si prova senza il modello.

Criteri per i tentativi del giudizio:
1. al più due risposte per ogni giudizio (RF-56, RF-57);
2. un giudizio accettato si registra (UC7.2, passo 4);
3. si ripete solo la richiesta del giudizio non accettato (RF-56).

## Decisione

La lettura degli ingressi è una sola, condivisa da tutte le verifiche.

SpecCheck costruisce i componenti della tabella e riusa:
- OpenCode 2.3.2, con `@opencode/plugin` 2.3.2;
- il modello scelto dallo sviluppatore in OpenCode;
- il parser di `mermaid` 12.3.0.

Node.js 26 e TypeScript 7.0.2 sono quelli della tabella degli strumenti delle Norme.

| Componente | Compito | Casi d'uso |
|---|---|---|
| Installazione | copia plugin, logica e skill nel progetto (decisione 03) | UC1 |
| Skill della verifica di un change | dice all'agente quando chiedere la verifica e come giudicare | UC9, UC7.2 |
| Plugin | è l'unico componente che usa OpenCode: registra i tool, il comando e il gancio dei permessi | UC9, UC11 |
| Verifica di un change | prepara i giudizi e li controlla, calcola esiti e discrepanze, registra, fa il riepilogo e dice quali change sono bloccati | UC9, UC7.2 |
| Lettura degli ingressi | è l'unico componente che legge i file degli ingressi. Analizza `speccheck.json` (decisione 02), passa i file ai lettori e calcola le discrepanze RF-31–RF-34 | UC4.1 |
| Lettura dei casi d'uso | legge diagrammi (con il parser di Mermaid) e testo, e li unisce per identificativo | UC4.1 |
| Lettura delle specifiche | legge specifiche, `proposal.md` e `design.md` (decisione 01) | UC4.1 |
| Registro delle verifiche | gestisce `.speccheck/verifiche/` (decisione 02) | UC9, UC11 |

UC8.2 (RV-29) e la lettura da immagini (RV-30) sono prove con l'agente, senza componenti propri.

### Struttura

```mermaid
classDiagram
  direction TB
  class Installazione["Installazione"] {
    <<component>>
  }
  class Skill["Skill della verifica di un change"] {
    <<component>>
  }
  class Plugin["Plugin"] {
    <<component>>
  }
  class VerificaChange["Verifica di un change"] {
    <<component>>
  }
  class Registro["Registro delle verifiche"] {
    <<component>>
  }
  class LetturaIngressi["Lettura degli ingressi"] {
    <<component>>
  }
  class LetturaCasiDUso["Lettura dei casi d'uso"] {
    <<component>>
  }
  class LetturaSpecifiche["Lettura delle specifiche"] {
    <<component>>
  }
  class OpenCode["OpenCode"] {
    <<interface>>
    +define(id, setup)
    +tool.transform(editor)
    +command.transform(editor)
    +add(tool o comando)
    +permission.hook(evento, gancio)
    +session.synthetic(messaggio)
  }
  class ToolVerifica["Tool della verifica di un change"] {
    <<interface>>
    +preparaVerifica(change) richieste
    +concludiVerifica(change, giudizi) riepilogo o problemi
  }
  class Modello["Modello linguistico"] {
    <<interface>>
    +giudica(richiesta) giudizio
  }
  class ParserMermaid["Parser di Mermaid"] {
    <<interface>>
    +parse(testo)
    +getDiagramFromText(testo) diagramma
  }
  Skill ..> ToolVerifica : «use»
  Skill ..> Modello : «use»
  Plugin ..|> ToolVerifica
  Plugin ..> OpenCode : «use»
  Plugin ..> VerificaChange : «use»
  Plugin ..> Registro : «use»
  VerificaChange ..> LetturaIngressi : «use»
  VerificaChange ..> Registro : «use»
  LetturaIngressi ..> LetturaCasiDUso : «use»
  LetturaIngressi ..> LetturaSpecifiche : «use»
  LetturaCasiDUso ..> ParserMermaid : «use»
```
Notare che: 

- Le interfacce hanno solo le operazioni usate. Quelle di OpenCode vengono dai tipi di `@opencode/plugin` 2.3.2, quelle di Mermaid dalla prova della speccheck#1.

- `giudica` non è una chiamata diretta: la richiesta arriva al modello come risultato del primo tool, e il giudizio torna come ingresso del secondo.

- Installazione non ha dipendenze: copia plugin e skill nel progetto, ma non li usa.

### Lettura degli ingressi

Il risultato della lettura segue questo formato:

| Parte | Contenuto | Requisiti |
|---|---|---|
| configurazione | percorsi ed esclusi | RF-17 |
| casi d'uso | attori, casi d'uso, relazioni, testo con passi e scenari | RF-19–RF-25 |
| requisiti | dati di RF-26, change, file e riga | RF-26 |
| change | `proposal.md`, `design.md`, casi d'uso della sezione | RF-129 |
| ingressi mancanti | tipo di ingresso, o file mancante di un change | RF-29 |
| errori di lettura | file, riga e motivo | RF-30 |
| discrepanze degli ingressi | tipo, identificativi, file e righe | RF-31–RF-34 |
| avvisi | change senza casi d'uso | RF-132 |

Regole:
- La lettura si ferma solo se la configurazione manca o non è valida, ogni altro problema si registra, e la lettura prosegue.
- I lettori e l'analisi di `speccheck.json` sono funzioni pure: solo Lettura degli ingressi usa il disco.
- File letti:
  - i `.md` dei percorsi dei casi d'uso;
  - in `openspec/`, `specs/*/spec.md`;
  - per ogni change di `openspec/`, tranne `archive/` e le cartelle che cominciano con «.» (decisione 01): `proposal.md`, `design.md` e `specs/*/spec.md`;
  - del codice si cercano solo i file `.ts`, per l'ingresso mancante (RF-29).
- I file si leggono in ordine di percorso, relativo alla radice e con `/` (RQ-1).
- Collegamenti simbolici, in tutti e tre gli ingressi:
  - un file collegato si legge se il file vero sta dentro la radice del progetto, altrimenti dà un errore di lettura;
  - una cartella collegata non si segue, come in OpenSpec 2.1.1, e dà un errore di lettura. Così non ci sono cicli.
- Le discrepanze si calcolano solo dopo aver letto tutto.
- Nel registro le discrepanze degli ingressi hanno gravità media. Errori, ingressi mancanti e change senza casi d'uso sono avvisi.

Scenario principale di UC4.1, senza il passo 6 sui marcatori, che il PoC non comprende:

```mermaid
sequenceDiagram
  participant V as Verifica<br/>di un change
  participant L as Lettura<br/>degli ingressi
  participant U as Lettura<br/>dei casi d'uso
  participant M as Parser<br/>di Mermaid
  participant S as Lettura<br/>delle specifiche
  V->>L: leggi(radice)
  Note over L: legge<br/>speccheck.json<br/>e i file indicati
  L->>U: leggi(file)
  loop ogni blocco mermaid
    U->>M: parse(blocco)
    M-->>U: sintassi valida
    U->>M: getDiagramFromText(blocco)
    M-->>U: attori, casi d'uso e relazioni
  end
  U-->>L: casi d'uso, errori di lettura
  L->>S: leggi(file)
  S-->>L: requisiti, change, errori, avvisi
  Note over L: cerca il codice,<br/>calcola<br/>le discrepanze
  L-->>V: risultato della lettura
```

### Verifica di un change

Scenario principale di UC9, senza la deduzione del passo 5, che il PoC non comprende.

```mermaid
sequenceDiagram
  actor Sv as Sviluppatore
  participant A as Agente<br/>di OpenCode
  participant P as Plugin
  participant V as Verifica<br/>di un change
  participant L as Lettura<br/>degli ingressi
  participant R as Registro<br/>delle verifiche
  Sv->>A: chiede di applicare il change
  Note over A: segue la skill<br/>della verifica<br/>di un change
  A->>P: preparaVerifica(change)
  P->>V: prepara(radice, change)
  V->>L: leggi(radice)
  L-->>V: risultato della lettura
  V-->>P: richieste di giudizio
  P-->>A: richieste di giudizio
  Note over A: il modello giudica<br/>ogni caso d'uso<br/>(UC7.2)
  A->>P: concludiVerifica(change, giudizi)
  P->>V: concludi(change, giudizi)
  Note over V: controllo<br/>dei giudizi,<br/>esiti, discrepanze
  V->>R: registra(verifica)
  R-->>V: file della verifica
  V-->>P: riepilogo
  P-->>A: riepilogo
  A-->>Sv: riepilogo, senza codice<br/>se c'è una discrepanza alta
```

Regole che il diagramma non mostra:
- Il primo tool manda una richiesta per caso d'uso, con i soli testi di quel caso d'uso (RQ-14). Se i testi superano il limite di dimensione, la richiesta non parte e il giudizio risulta non ottenuto (RF-58).
- Verifica di un change ricorda, per ogni change, la preparazione: le richieste, anche quelle non partite, e le segnalazioni della lettura. Il Plugin ne tiene una sola istanza tra le chiamate dei tool. Una nuova preparazione dello stesso change sostituisce quella in corso.
- Il secondo tool non rilegge gli ingressi: le citazioni si controllano sui testi mandati (RF-55). Se non trova la preparazione, risponde di richiamare il primo tool e non registra niente.
- Il secondo tool controlla ogni giudizio (RF-55), e i tentativi si contano per caso d'uso:
  - tiene i giudizi accettati e, per gli altri casi d'uso, dice che cosa non va. L'agente rimanda solo quelli, una volta (RF-56);
  - se anche la seconda risposta non è accettata, il giudizio non si registra (RF-57) e il caso d'uso è «non giudicato» (RF-42);
  - la voce di un caso d'uso che non è da giudicare, o non lo è più, non conta e non ferma le altre. Due giudizi dello stesso caso d'uso sono un problema di quel caso d'uso.
- La verifica si registra quando ogni caso d'uso da giudicare ha un giudizio accettato o non ottenuto. Il motivo del giudizio non ottenuto (RF-57, RF-58) va nella motivazione dell'esito e nell'avviso.

### Comando e blocco

Per RV-35 e RV-36 il plugin aggiunge un comando e un gancio dei permessi. Tutti e due leggono il registro e non passano dal modello.

Comando (RV-35):
- `command.transform` aggiunge `/speccheck-ultima-verifica`, con il nome di un change come argomento facoltativo;
- il comando mostra il riepilogo (RF-78) dell'ultima verifica registrata. Con l'argomento mostra quello dell'ultima verifica del change (decisione 02);
- il riepilogo entra nella sessione con `session.synthetic({ sessionID, text, resume: false })`, senza risvegliare il modello.

Blocco delle scritture (RV-36):
- `permission.hook("evaluate")` guarda le richieste con azione `edit` sui file dei percorsi `codice` di `speccheck.json`, tranne gli esclusi. `openspec/` e i casi d'uso restano scrivibili, così l'agente può correggere il change;
- un change è bloccato se non è archiviato e la sua ultima verifica ha una discrepanza alta. Il plugin non sa quale change sta applicando l'agente, quindi basta un change bloccato per rifiutare la scrittura;
- un change mai verificato non è bloccato: lo coprono la skill e RQ-15;
- il blocco finisce quando l'ultima verifica del change non ha discrepanze alte, o quando il change è archiviato;
- su una richiesta rifiutata il gancio imposta `effect: "deny"` e un `message` con il change, l'indicazione di RF-152 e il comando.

Il Plugin registra comando e gancio, ma la logica sta in Verifica di un change:
- i change bloccati si calcolano dai change non archiviati e dalle loro verifiche nel Registro. Lettura degli ingressi dà la configurazione e i nomi dei change, senza leggere casi d'uso e specifiche;
- la risposta a una richiesta la dà una funzione pura, da azione, file, change bloccati e percorsi del codice.

## Alternative

| Criterio | Lettura unica (scelta) | Lettura dentro ogni verifica | Lettura fatta dall'agente con la skill |
|---|---|---|---|
| 1. Copre tutto UC4.1 | sì | no: la verifica di un change legge solo i casi d'uso e il change, quindi restano fuori RF-31 e RF-34 sulle specifiche principali | no: l'agente apre i file che sceglie |
| 2. Stesso risultato | sì | sì, dentro la stessa verifica | no |
| 3. Senza il modello | sì | sì | no |
| 4. Test senza OpenCode né modello | sì | sì | no |

La lettura dentro ogni verifica è scartata per il criterio 1, quella fatta dall'agente per tutti e quattro.

Scelte imposte:
- La VE-2026-11-17.4 esclude un controllo senza skill e un plugin che chiede il giudizio al modello per conto suo.
- Il vincolo CV-3 esclude che lettura, controllo delle risposte ed esiti li faccia il modello.

Per i collegamenti simbolici:

| Criterio | File dentro il progetto, cartelle no (scelta) | Nessun collegamento | Tutti, con il controllo dei cicli |
|---|---|---|---|
| 1. Stessi file di OpenSpec | sì | no: un `spec.md` collegato dentro il progetto non si legge | no: legge anche le cartelle collegate |
| 2. Nessun file da fuori | sì | sì | no |
| 3. Nessun file sparisce senza errore | sì | sì, con un errore per ogni collegamento | sì |

L'opzione senza collegamenti è scartata per il criterio 1, quella con tutti i collegamenti per i criteri 1 e 2.

Per il comando:

| Criterio | `command.transform` e `session.synthetic` (scelta) | Tool chiesto all'agente | Comando dal terminale |
|---|---|---|---|
| 1. Senza richieste al modello | sì, con `resume: false` | no: il risultato del tool torna al modello | sì |
| 2. Da OpenCode | sì | sì | no |
| 3. Si prova senza il modello | sì, con l'API `session.command` | no | sì |

Il tool è scartato per i criteri 1 e 3. Il terminale è scartato per il criterio 2, ma resta la strada di A25 se la prova del comando non riesce: dashboard e dettagli si aprono dal terminale (RF-105, RF-166).

Per il blocco delle scritture:

| Criterio | `permission.hook("evaluate")` (scelta) | `tool.hook("execute.before")` | Solo la skill |
|---|---|---|---|
| 1. Rifiuta con un motivo | sì: `effect` e `message` | no: i tipi lasciano cambiare solo `tool` e `input` | no: l'agente può non seguirla |
| 2. Vale per ogni tool che scrive | sì: guarda l'azione, non il tool | no: serve l'elenco dei tool che scrivono | no |
| 3. Si prova senza il modello | sì, con l'API `permission.create` | no: le API non eseguono un tool senza il modello | no: lo misurano RQ-15 e RQ-16 |

Le altre due opzioni sono scartate per tutti e tre i criteri. La skill resta comunque, per UC9.

Per i tentativi del giudizio:

| Criterio | Per caso d'uso (scelta) | Per chiamata |
|---|---|---|
| 1. Al più due risposte per giudizio | sì | sì |
| 2. Il giudizio accettato si registra | sì | no: nella seconda chiamata si giudica di nuovo anche un caso d'uso già accettato, che può non passare |
| 3. Si ripete solo il giudizio non accettato | sì | no: si rifanno tutti i giudizi |

Il conto per chiamata è scartato per i criteri 2 e 3. Rileggere gli ingressi nel secondo tool è scartato per RF-55: se l'agente cambia un file tra le due chiamate, le citazioni si controllano su testi mai mandati.

## Conseguenze

Vincoli:
- `@opencode/plugin` lo importa solo Plugin;
- gli ingressi li legge solo Lettura degli ingressi, e `.speccheck/` lo usa solo Registro delle verifiche;
- le dipendenze vanno in un solo verso, come nel diagramma.

Limiti:
- Il contesto dell'agente conserva i testi di tutti i giudizi. RQ-14 vale per ogni richiesta, non per l'intero contesto.
- Se OpenCode si riavvia tra i due tool, la verifica riparte. Riparte da zero anche con una nuova preparazione dello stesso change: il limite di RF-56 vale dentro una preparazione.
- Le voci che non riguardano un caso d'uso da giudicare non contano, e un caso d'uso che l'agente non manda resta da giudicare. L'agente può ripetere le voci sbagliate senza limite, e la verifica si registra solo quando ha mandato tutti i casi d'uso.
- Dipende dal modello se l'agente chiede la verifica e ne segue il riepilogo. Lo misurano RQ-15 e RQ-16; il blocco deterministico è RV-36.
- Il limite di dimensione di RF-58 è fisso nel codice.
- Il blocco guarda solo l'azione `edit`: le scritture fatte dalla shell non sono bloccate.
- Basta un change bloccato per bloccare il codice di tutti i change.
- A ogni richiesta di scrittura il plugin rilegge configurazione, change e registro.

Codice e test per comando e blocco:
- il Plugin registra comando e gancio, senza logica propria;
- Verifica di un change dà i change bloccati e la risposta a una richiesta, con test senza OpenCode né modello;
- un test avvia OpenCode come server, senza modello, su un progetto di prova con una verifica a discrepanza alta: `permission.create` con `edit` su un file del codice e su uno di `openspec/`, e `session.command` del comando.

Rischi:
- Mancano ancora le decisioni di tecnologia su OpenCode, TypeScript e Node.js, i modelli e il formato dei casi d'uso. Per la norma vengono prima dell'architettura: questa si accetta insieme a loro o dopo.
- Il parser di Mermaid dà la riga degli errori di sintassi, ma non quella di attori, casi d'uso e relazioni. Per un errore su un elemento la riga si cerca nel testo del blocco.
- Il flusso con i due tool non è ancora provato in OpenCode 2.3.2. Se la prova fallisce, la decisione cambia prima dell'accettazione.
- Per comando e blocco restano da provare il nome dell'azione delle scritture e il formato delle risorse, che il gancio scatti per ogni scrittura dell'agente, e che `session.synthetic` con `resume: false` non risvegli il modello. Li prova il codice di `poc-prove-opencode`. Se il blocco non regge, resta la skill, con RQ-15 e RQ-16; se non regge il comando, dashboard e dettagli si aprono dal terminale (A25).


## Fonti

- speccheck#1: https://github.com/SW2-Corporation/speccheck/pull/1 (ultimo accesso: 2026-12-04). Prova del parser del 2026-12-04, con Mermaid 12.3.0 e Node.js 26.13.1:
  ```sh
  git switch funzione/modello-casi-d-uso
  cd modello-casi-d-uso && npm ci
  node prova-formati/leggi-diagramma-mermaid.mjs prova-formati/diagramma.mmd
  ```
  Risultati:
  - lo script stampa attori, casi d'uso, relazioni e note;
  - con la riga `  Studente --> --> UC1` aggiunta prima della riga 6, esce con 1 e il messaggio dice «at line 6, column 16»;
  - gli oggetti restituiti dal parser non hanno la riga.
- `@opencode/plugin` 2.3.2: https://registry.npmjs.org/@opencode/plugin/-/plugin-2.3.2.tgz (ultimo accesso: 2026-12-09). Si scarica con `npm pack @opencode/plugin@2.3.2`. Nei tipi, in `dist/promise/`:
  - `define({ id, setup })` è in `plugin.d.ts`;
  - `transform(callback)` e `add(tool)` dei tool, e il gancio `execute.before`, sono in `tool.d.ts`;
  - `command.transform` e `add({ name, description, execute })` sono in `command.d.ts`;
  - `permission.hook` con l'evento `evaluate` (`action`, `resources`, `effect`, `message`) è in `permission.d.ts`;
  - `session.synthetic` è in `SessionDomain`, in `session.d.ts`.
- `@opencode/client` 2.3.2, dipendenza di `@opencode/plugin`: https://registry.npmjs.org/@opencode/client/-/client-2.3.2.tgz (ultimo accesso: 2026-12-09). In `dist/promise/generated/types.d.ts` ci sono gli ingressi di `session.synthetic` (con `resume`), `permission.create` e `session.command`.
- Prova del 2026-12-11 sui collegamenti simbolici, con OpenSpec 2.1.1 e Node.js 26.13.1, nella cartella della prova del 2026-12-11 della decisione 01. Si collegano con `ln -s`:
  - una cartella di `specs/` e una di `changes/` a copie di una specifica e di un change validi, prima dentro il progetto e poi fuori: `npx openspec list --specs`, `npx openspec list` e `npx openspec validate --all` non le mostrano;
  - `specs/catalogo/spec.md` a un file dentro il progetto: `npx openspec list --specs` mostra `catalogo` con i suoi requisiti;
  - lo stesso `spec.md` a un file fuori dal progetto: `npx openspec list --specs` e `npx openspec validate --all` si fermano con «Path is outside the allowed directory».
- PR di prova, la stessa della decisione 03: https://github.com/SW2-Corporation/speccheck/pull/11 (ultimo accesso: 2026-12-05). Lì si prova anche il flusso con i due tool in OpenCode 2.3.2.
- Analisi dei Requisiti v0.1.0: perimetro e change del PoC, casi d'uso e requisiti citati sopra, assunzione A25, tabella «Segnalazioni e loro categoria».
- Capitolato C9, vincolo CV-3.
- Verbali esterni del 2026-11-17 (v1.0.1) e del 2026-11-26 (v1.0.0).
- Norme di Progetto v0.9.0: «Progettazione» e «Codifica del PoC».

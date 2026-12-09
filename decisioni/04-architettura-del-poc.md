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

In dettaglio si decide come si leggono gli ingressi (UC4.1).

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
- Codifica del PoC: solo il plugin usa OpenCode, e i test non usano né OpenCode né il modello.

Criteri per la lettura degli ingressi:
1. copre tutto UC4.1 (RF-17, RF-29–RF-34);
2. dà lo stesso risultato in ogni verifica (RQ-1);
3. non usa il modello;
4. si prova senza OpenCode né modello.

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
| Plugin | è l'unico componente che usa OpenCode: registra i tool | UC9, UC11 |
| Verifica di un change | prepara i giudizi e li controlla, calcola esiti e discrepanze, registra e fa il riepilogo | UC9, UC7.2 |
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
    +transform(editor)
    +add(tool)
  }
  class ToolVerifica["Tool della verifica di un change"] {
    <<interface>>
    +preparaVerifica(change) richieste
    +concludiVerifica(change, giudizi) riepilogo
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
  - per ogni change di `openspec/`, tranne `archive/`: `proposal.md`, `design.md` e `specs/*/spec.md`;
  - del codice si cercano solo i file `.ts`, per l'ingresso mancante (RF-29).
- I file si leggono in ordine di percorso, relativo alla radice e con `/` (RQ-1).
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
- Il secondo tool controlla ogni giudizio (RF-55). Se il controllo fallisce, l'agente lo ripete una volta (RF-56); se fallisce di nuovo, il giudizio non si registra (RF-57) e il caso d'uso è «non giudicato» (RF-42).
- Tra le due chiamate il plugin tiene in memoria i testi mandati e i tentativi.
- Per RV-35 e RV-36 il plugin aggiunge un comando che non passa dal modello e un blocco delle scritture dell'agente, e tutti e due leggono il registro. Le operazioni di OpenCode che servono entrano nell'interfaccia con le loro prove.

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

## Conseguenze

Vincoli:
- `@opencode/plugin` lo importa solo Plugin;
- gli ingressi li legge solo Lettura degli ingressi, e `.speccheck/` lo usa solo Registro delle verifiche;
- le dipendenze vanno in un solo verso, come nel diagramma.

Limiti:
- Il contesto dell'agente conserva i testi di tutti i giudizi. RQ-14 vale per ogni richiesta, non per l'intero contesto.
- Se OpenCode si riavvia tra i due tool, la verifica riparte.
- Dipende dal modello se l'agente chiede la verifica e ne segue il riepilogo. Lo misurano RQ-15 e RQ-16; il blocco deterministico è RV-36.
- Il limite di dimensione di RF-58 è fisso nel codice.

Rischi:
- Mancano ancora le decisioni di tecnologia su OpenCode, TypeScript e Node.js, i modelli e il formato dei casi d'uso. Per la norma vengono prima dell'architettura: questa si accetta insieme a loro o dopo.
- Il parser di Mermaid dà la riga degli errori di sintassi, ma non quella di attori, casi d'uso e relazioni. Per un errore su un elemento la riga si cerca nel testo del blocco.
- Il flusso con i due tool non è ancora provato in OpenCode 2.3.2. Se la prova fallisce, la decisione cambia prima dell'accettazione.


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
- `@opencode/plugin` 2.3.2: https://registry.npmjs.org/@opencode/plugin/-/plugin-2.3.2.tgz (ultimo accesso: 2026-12-05). Si scarica con `npm pack @opencode/plugin@2.3.2`. Nei tipi:
  - `define({ id, setup })` è in `dist/promise/plugin.d.ts`;
  - `transform(callback)` e `add(tool)` sono in `dist/promise/tool.d.ts`.
- PR di prova, la stessa della decisione 03: https://github.com/SW2-Corporation/speccheck/pull/11 (ultimo accesso: 2026-12-05). Lì si prova anche il flusso con i due tool in OpenCode 2.3.2.
- Analisi dei Requisiti v0.1.0: perimetro e change del PoC, casi d'uso e requisiti citati sopra, tabella «Segnalazioni e loro categoria».
- Capitolato C9, vincolo CV-3.
- Verbali esterni del 2026-11-17 (v1.0.1) e del 2026-11-26 (v1.0.0).
- Norme di Progetto v0.9.0: «Progettazione» e «Codifica del PoC».

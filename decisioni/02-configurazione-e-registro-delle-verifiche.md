# 02. Configurazione e registro delle verifiche

## Stato

proposta

## Contesto

SpecCheck ha due file propri nel progetto verificato. La configurazione dice dove sono gli ingressi, il registro conserva le verifiche. Dove si mettono, e con quale formato?

Requisiti (Analisi dei Requisiti v0.1.0):
- RF-17 e A7: configurazione scritta a mano, con un formato documentato. Ha percorsi ed esclusi per casi d'uso, specifiche e codice;
- RF-18: senza configurazione la lettura si ferma;
- RF-76 e RF-78: ogni verifica si registra con data, tipo, ambito, esiti, discrepanze e avvisi, e ha un riepilogo;
- RF-42, A14 e A16: esiti ammessi, e gravità alta o media;
- RV-9 e A24: SpecCheck scrive solo la propria configurazione e la cartella dei risultati, oltre ai suoi componenti e alle sue regole;
- RV-36, desiderabile: un plugin legge l'ultima verifica di un change per bloccare l'agente;
- RQ-1: a partire dagli stessi file, viene generato lo stesso risultato.

Verbali: VE-2026-11-26.1 (file e cartelle li organizza il gruppo) e VE-2026-11-26.2 (cinque esiti).

Criteri:
1. file ammessi da RV-9;
2. configurazione scritta a mano, documentata e separata dai risultati;
3. registro leggibile senza modello, anche da un plugin;
4. nessuna sovrascrittura, e un file rovinato non blocca gli altri;
5. nessuna dipendenza nuova;
6. formato estendibile.

## Decisione

Due formati JSON, che Node.js 26 legge senza dipendenze.

**Configurazione:** `speccheck.json` nella radice del progetto.

```json
{
  "casiDUso": { "percorsi": ["casi-d-uso"] },
  "openspec": { "percorsi": ["openspec"] },
  "codice": { "percorsi": ["src", "test"], "escludi": ["src/generato"] }
}
```

- `casiDUso`, `openspec` e `codice` sono obbligatorie. Ognuna ha `percorsi`, con almeno un percorso, ed `escludi`, facoltativo. `openspec` ha un solo percorso.
- I percorsi:
  - sono relativi alla radice e restano dentro il progetto;
  - una cartella vale con le sottocartelle;
  - gli esclusi non si leggono.
- La lettura si ferma con il motivo, come per RF-18, se la configurazione ha una chiave sconosciuta, non è JSON valido o ha un percorso non ammesso.
- Il README documenta il formato.

**Registro:** un file JSON per verifica in `.speccheck/verifiche/`.

- Il nome viene dalla data, con `-` al posto di `:`. Se esiste già si aggiunge `-2`, `-3` e così via: un file non si sovrascrive mai.
- Campi:
  - `formato`: ad oggi 1;
  - `data`: ISO 8601, in UTC;
  - `tipo`: `casi d'uso e requisiti`, `requisiti e codice`, `change` oppure `requisito`;
  - `ambito`;
  - `esiti`: `id`, `esito` e `motivazione`;
  - `discrepanze`: `tipo`, `gravita` (`alta` o `media`) e `descrizione`;
  - `avvisi`.
- Esiti ammessi: quelli di RF-42 per i casi d'uso, quelli di A14 per i requisiti.
- La lettura ordina per data e salta i file non validi.
- L'ultima verifica di un change (RV-36) è la più recente di tipo `change` con quell'ambito e almeno un caso d'uso con esito diverso da «non giudicato».

## Alternative

Configurazione:

| Criterio | `speccheck.json` nella radice (scelta) | `.speccheck/configurazione.json` | Chiave `speccheck` in `openspec/config.yaml` |
|---|---|---|---|
| 1. Ammessa da RV-9 | sì | sì | no con la creazione guidata (RF-11): SpecCheck scriverebbe nella configurazione di OpenSpec qualcosa che non è una sua regola |
| 2. A mano, separata dai risultati | sì | no: sta nella cartella dei risultati | sì |
| 5. Nessuna dipendenza nuova | sì | sì | no: serve un lettore YAML |
| 6. Estendibile | sì | sì | dipende da OpenSpec, che oggi accetta la chiave ma in futuro può rifiutarla |

Registro:

| Criterio | Un JSON per verifica (scelta) | Un unico file JSONL | `speccheck.md` nella cartella del change |
|---|---|---|---|
| 1. Ammesso da RV-9 | sì | sì | no: scrive nelle specifiche |
| 3. Leggibile senza modello | sì | sì | no: testo libero |
| 4. Nessuna sovrascrittura, file rovinato isolato | sì | no: una scrittura interrotta rovina tutto | no: ogni verifica sovrascrive la precedente |
| 5. Nessuna dipendenza nuova | sì | sì | sì |
| 6. Estendibile | sì, con `formato` | sì | no |

Le opzioni scartate hanno almeno un «no».

## Conseguenze

- La configurazione la legge solo Lettura degli ingressi, e `.speccheck/` lo usa solo Registro delle verifiche (decisione 04).
- Il campo `formato` dice la versione di ogni file: un formato nuovo richiede una decisione nuova.
- I casi d'uso si leggono anche nelle sottocartelle. `modello-casi-d-uso/modello.md` (speccheck#1) va allineato: è la domanda D1 della docs#173.
- Rischio: manca un requisito per la configurazione non valida (domanda D5 della docs#173).

## Fonti

- Prova del 2026-12-04 sulla CLI di OpenSpec 2.1.1, con Node.js 26.13.1. Si fa in una cartella vuota, con la CLI installata e le variabili d'ambiente della decisione 01:
  ```sh
  npx openspec init --tools none
  printf 'speccheck:\n  casiDUso:\n    percorsi: [casi-d-uso]\n' >> openspec/config.yaml
  npx openspec new change prova-chiave
  npx openspec instructions proposal --change prova-chiave
  ```
  Gli ultimi due comandi escono con 0 e non segnalano la chiave sconosciuta.
- Analisi dei Requisiti v0.1.0:
  - RF-17, RF-18, RF-42, RF-76, RF-78, RQ-1, RV-9, RV-36;
  - A7, A9, A14, A16, A24;
  - tabella «Segnalazioni e loro categoria»;
  - sezione «Change e consegne» (`poc-prove-opencode`).
- Glossario v1.2.0: «cartella dei risultati».
- Verbale esterno del 2026-11-26 (v1.0.0).

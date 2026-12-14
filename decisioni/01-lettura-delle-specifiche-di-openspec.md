# 01. Lettura delle specifiche di OpenSpec

## Stato

proposta

## Contesto

SpecCheck deve leggere dai file di OpenSpec del progetto verificato i requisiti, `proposal.md` e `design.md` dei change non archiviati. Come li legge?

Requisiti (Analisi dei Requisiti v0.1.0, change `poc-lettura-ingressi`):
- RF-26: di ogni requisito servono identificativo, nome, testo, scenari, tipo e casi d'uso dichiarati;
- RV-12 e A5: formato di OpenSpec 2. Il nome comincia con l'identificativo. Le righe `Casi d'uso:` e `Tipo:` sono facoltative, e senza `Tipo:` il requisito è funzionale;
- RV-15: dichiarazioni in italiano;
- RF-30 e A8: un file fuori formato dà un errore con file, riga e motivo, e la lettura prosegue;
- RF-129, RV-33 e RF-132: `proposal.md` ha una sezione dei casi d'uso. Se manca, c'è l'avviso «change senza casi d'uso»;
- RQ-1: a partire dagli stessi file, viene generato lo stesso risultato.

Verbali: VE-2026-11-17.2 (integrazione con OpenSpec) e VE-2026-11-26.1 (solo italiano).

Criteri:
1. dati di RF-26, con file e riga;
2. errori con file e riga, senza fermare la lettura;
3. stesso risultato sugli stessi file;
4. titoli dei requisiti, testo e scenari come in OpenSpec 2.1.1;
5. nessuna dipendenza nuova;
6. tempo di lettura.

## Decisione

SpecCheck costruisce un lettore proprio in TypeScript, senza dipendenze. Segue il formato di OpenSpec 2.1.1, con TypeScript 7.0.2 e Node.js 26.

- **Requisito:** il nome comincia con l'identificativo, fatto di lettere maiuscole, trattino e numero (`REQ-12`). Senza identificativo c'è un errore di lettura. Il titolo è come in OpenSpec 2.1.1:
  - nelle specifiche principali, ogni titolo `###` della sezione `## Requirements`, con o senza `Requirement:`;
  - nelle sezioni ADDED e MODIFIED delle specifiche delta, solo `### Requirement:`. Un altro titolo `###` dà un errore di lettura, perché OpenSpec lo ignora.
- **Testo e scenari:** come in OpenSpec 2.1.1.
  - Il testo sono le righe prima del primo titolo, senza righe vuote, blocchi di codice e righe `**…**:`.
  - Gli scenari sono i titoli `####` con un contenuto.
- **Dichiarazioni:** le righe `Casi d'uso:` e `Tipo:` si tolgono dal testo e se ne leggono i valori, solo in italiano.
  - I tipi sono `funzionale`, `qualità`, `prestazionale` e `vincolo`. Senza `Tipo:` vale `funzionale`.
  - Una dichiarazione non valida esclude il requisito, con un errore di lettura.
- **Change:** le cartelle di `changes/`, tranne `archive/` e quelle che cominciano con «.». Come in OpenSpec 2.1.1, dove `validate --all` e `status` non le considerano change attivi.
- **Specifiche delta:** si leggono ADDED e MODIFIED, con il nome del change. REMOVED e RENAMED si leggono dall'incremento della decisione 05.
- **`proposal.md` e `design.md`:** si leggono interi.
  - La sezione dei casi d'uso è `## Casi d'uso`, con una sottosezione `###` per caso d'uso il cui titolo comincia con l'identificativo.
  - Se la sezione manca, c'è l'avviso «change senza casi d'uso».
- Il lettore riceve testo e percorso di ogni file e non legge il disco (decisione 04). I percorsi sono relativi alla radice del progetto e usano `/`.

## Alternative
Sono la CLI di OpenSpec e la libreria Markdown "remark".
| Criterio | Lettore proprio (scelto) | CLI di OpenSpec (`openspec show --json`) | Libreria Markdown (`remark`) |
|---|---|---|---|
| 1. Dati con file e riga | sì | no: niente file né riga | sì |
| 2. Errori senza fermarsi | sì | no: rifiuta il change intero se `proposal.md` non ha `## Why` | sì |
| 3. Stesso risultato | sì | sì | sì |
| 4. Come OpenSpec 2.1.1 | sì, con un test di confronto | sì | sì, con un test di confronto |
| 5. Nessuna dipendenza nuova | sì | no: serve la CLI nel progetto verificato | no: una libreria nuova |
| 6. Tempo | sola lettura dei file | circa 0,17 s per comando, uno per specifica e uno per change | sola lettura dei file |

La CLI è scartata per i criteri 1, 2 e 5. La libreria è scartata per il criterio 5: il formato ha pochi titoli e righe fisse, quindi non porta vantaggi.

## Conseguenze

- Il lettore è una funzione pura: i file glieli passa la lettura degli ingressi (decisione 04).
- Rischio: OpenSpec può cambiare formato.
  - Un test confronta nomi dei requisiti, testo e scenari con `openspec show --json`, usando la CLI già tra le dipendenze di sviluppo. Prima del confronto toglie dal testo le righe delle dichiarazioni.
  - Una nuova versione principale di OpenSpec richiede una decisione nuova.
- Limite: un requisito escluso può far sembrare meno coperto il suo caso d'uso. L'errore di lettura compare tra gli avvisi.
- I progetti di `esempi/` devono avere la sezione `## Casi d'uso` in `proposal.md`.

## Fonti

- Prova del 2026-12-04 sulla CLI di OpenSpec 2.1.1, con Node.js 26.13.1. Si fa in una cartella vuota, dove si scrive `openspec/specs/prestiti/spec.md` come sotto:
  ```sh
  npm install --ignore-scripts --save-exact @fission-ai/openspec@2.1.1
  export OPENSPEC_TELEMETRY=0 DO_NOT_TRACK=1 OPENSPEC_NO_UPDATE_CHECK=1
  npx openspec validate prestiti --type spec --strict
  npx openspec show prestiti --type spec --json
  ```
  ```markdown
  ## Purpose
  Prestiti dei libri della biblioteca, nella forma dei requisiti dell'Analisi dei Requisiti.

  ## Requirements

  ### Requirement: REQ-1 Prestito di un libro

  SHALL: Il sistema registra il prestito di un libro disponibile.

  Casi d'uso: UC1, UC1.2
  Tipo: funzionale
  **Priorità**: obbligatorio

  #### Scenario: Prestito di un libro

  - **WHEN** il bibliotecario registra il prestito di un libro disponibile
  - **THEN** il libro risulta in prestito
  ```
  Risultati:
  - `validate` accetta il requisito;
  - `show` dà nome, testo e scenari, senza file né righe;
  - il testo tiene le righe `SHALL:`, `Casi d'uso:` e `Tipo:`, ma non le righe `**…**:`;
  - con un change `restituzione` il cui `proposal.md` non ha `## Why`, il comando `npx openspec show restituzione --type change --json --deltas-only` esce con 1;
  - ogni comando dura circa 0,17 s, o 0,38 s con `npx`.
- Prova del 2026-12-11, nella stessa cartella e con le stesse versioni:
  - in `spec.md` si aggiunge un secondo requisito, con il titolo `### REQ-2 Restituzione di un libro`, un testo e uno scenario;
  - il change `restituzione` ora ha un `proposal.md` con `## Why` e `## What Changes`, e `specs/prestiti/spec.md` con `## ADDED Requirements` e un requisito `### REQ-3 Sollecito`;
  - lo stesso change si copia in `changes/.bozza/`.
  ```sh
  npx openspec show prestiti --type spec --json
  npx openspec validate prestiti --type spec --strict
  npx openspec validate restituzione --type change --strict
  npx openspec list
  npx openspec validate --all
  npx openspec status
  ```
  Risultati:
  - `show` dà due requisiti, «REQ-1 Prestito di un libro» e «REQ-2 Restituzione di un libro», e `validate` accetta la specifica;
  - per il change, `validate` dice che `### REQ-3 Sollecito` «is not a "### Requirement:" header and is ignored by validation», e fallisce perché non trova requisiti;
  - `list` mostra anche `.bozza`. `validate --all` lo salta, e `status` elenca come change disponibile solo `restituzione`.
- OpenSpec 2.1.1: `dist/core/parsers/requirement-text.js`, funzione `extractRequirementBody`.
- Analisi dei Requisiti v0.1.0: RF-26, RF-30, RF-129, RF-132, RQ-1, RV-12, RV-15, RV-33, A5, A8.
- Verbali esterni del 2026-11-17 (v1.0.1) e del 2026-11-26 (v1.0.0).

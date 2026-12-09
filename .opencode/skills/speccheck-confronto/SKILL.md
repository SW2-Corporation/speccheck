---
name: speccheck-confronto
description: Controlla che i casi d'uso di casi-d-uso/ compaiano in proposal.md e design.md di un change di OpenSpec, ed elenca quelli che non trova. Da usare prima dell'implementazione di un change (openspec apply), quando la guidance di OpenSpec lo chiede, o quando l'utente chiede di controllare i casi d'uso di un change.
---

Controlla la coincidenza tra i casi d'uso di un progetto e un change di OpenSpec, prima che si passi all'implementazione (decisione VE-2026-11-17.4).

**Ingressi**
- `progetto`: la cartella del progetto, relativa a quella aperta in OpenCode, con `casi-d-uso/` e `openspec/`. Se l'utente non la dice, usa `.`.
- `change`: il nome del change, cioè della cartella in `openspec/changes/`. Se l'utente non lo dice e c'è un solo change attivo, usa quello (`openspec list --json` nella cartella del progetto). Se ce n'è più di uno, chiedi quale.

**Passi**

1. Chiama lo strumento `speccheck_prepara_confronto` con `progetto` e `change`. Se risponde con un errore, mostralo all'utente e fermati.
2. Leggi le istruzioni restituite dallo strumento. Per ogni caso d'uso, uno alla volta:
   - cerca in proposal.md e in design.md l'obiettivo del caso d'uso (il titolo), gli attori e gli scambi dello scenario principale;
   - scegli uno solo dei cinque esiti ammessi, con la definizione data dallo strumento;
   - scrivi la motivazione: la frase citata tra virgolette con il nome del file, oppure, per `non coperto`, che cosa manca in entrambi i file.

   Giudica solo dai testi dati dallo strumento: non leggere specs/, tasks.md o il codice, e non dedurre contenuti che i file non scrivono.
3. Chiama lo strumento `speccheck_rapporto_confronto` con `progetto`, `change` ed `esiti`: un elenco con un oggetto `{ "id", "esito", "motivazione" }` per ogni caso d'uso. Se lo strumento rifiuta gli esiti, correggi quelli indicati e richiamalo.
4. Mostra all'utente il rapporto restituito, senza riassumerlo.
5. Se il rapporto finisce con «Non procedere con l'implementazione», non implementare il change e non continuare con openspec apply: indica i casi d'uso non trovati e quelli da controllare (parzialmente coperti, incoerenti o non determinabili) e chiedi all'utente come procedere (aggiornare proposal.md e design.md, oppure i casi d'uso). Si può procedere solo se il rapporto dice che tutti i casi d'uso sono coperti.

**Regole**
- Non modificare casi d'uso, proposal.md né design.md: SpecCheck controlla, non corregge.
- Un caso d'uso incluso o che ne estende un altro si giudica da solo: la presenza del caso d'uso principale non lo copre.
- Scrivi in italiano.

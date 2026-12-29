---
name: speccheck-confronto
description: Controlla che i casi d'uso dichiarati nella proposta di un change di OpenSpec siano trattati in proposal.md, design.md e nei requisiti collegati, ed elenca quelli che non trova. Da usare prima dell'implementazione di un change (openspec apply), quando la guidance di OpenSpec lo chiede, o quando l'utente chiede di controllare i casi d'uso di un change.
---

Controlla la coincidenza tra i casi d'uso di un progetto e un change di OpenSpec, prima che si passi all'implementazione (decisione VE-2026-11-17.4).

**Ingressi**
- `progetto`: la cartella del progetto, relativa a quella aperta in OpenCode, con il file `speccheck.json`. Se l'utente non la dice, usa `.`.
- `change`: il nome del change, cioè della cartella in `openspec/changes/`. Se l'utente non lo dice e c'è un solo change attivo, usa quello (`openspec list --json` nella cartella del progetto). Se ce n'è più di uno, chiedi quale.

**Passi**

1. Chiama lo strumento `speccheck_prepara_confronto` con `progetto` e `change`. Se risponde con un messaggio invece che con il materiale del confronto, per esempio perché manca `speccheck.json` o il change non esiste, mostralo all'utente e fermati.
2. Leggi le istruzioni restituite dallo strumento. Per ogni caso d'uso, uno alla volta, e per ogni suo elemento collegato (`proposal.md`, `design.md` e i requisiti indicati):
   - confronta l'elemento con il testo del caso d'uso: obiettivo, attori, scambi dello scenario principale, scenari alternativi e scenari di errore;
   - scegli uno solo dei quattro esiti ammessi, con la definizione data dallo strumento;
   - scrivi la motivazione e almeno una citazione di almeno 3 parole, copiata parola per parola dal testo dell'elemento o del caso d'uso: il secondo strumento rifiuta le citazioni che non trova nei testi inviati.

   Poi elenca in `nonRiportati` i passi, gli scenari alternativi e gli scenari di errore del caso d'uso che nessun elemento riporta.
   Giudica solo dai testi dati dallo strumento: non leggere altri file e non dedurre contenuti che i testi non scrivono.
3. Chiama lo strumento `speccheck_rapporto_confronto` con `progetto`, `change` e `giudizi`: un oggetto `{ "casoDUso", "elementi", "nonRiportati" }` per ogni caso d'uso, nella forma data dallo strumento. Se lo strumento risponde con i giudizi da completare, correggi e rimanda solo i casi d'uso che indica, una volta sola: i giudizi già accettati restano validi e non vanno rimandati. Se dice di richiamare `speccheck_prepara_confronto`, ricomincia dal passo 1.
4. Mostra all'utente il rapporto restituito, senza riassumerlo.
5. Se il rapporto finisce con «Non procedere con l'implementazione», non implementare il change e non continuare con openspec apply: indica i casi d'uso non trovati nella proposta e quelli da controllare e chiedi all'utente come procedere (aggiornare proposal.md, design.md e i requisiti, oppure i casi d'uso). Si può procedere solo se il rapporto dice che tutti i casi d'uso sono coperti.

**Regole**
- Gli esiti dei casi d'uso li calcola lo strumento dai giudizi degli elementi: non sceglierli tu.
- Non modificare casi d'uso né file di OpenSpec: SpecCheck controlla, non corregge.
- Un caso d'uso incluso o che ne estende un altro si giudica da solo: la presenza del caso d'uso principale non lo copre.
- Scrivi in italiano.

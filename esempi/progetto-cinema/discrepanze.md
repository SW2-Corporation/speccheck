# Discrepanze intenzionali — progetto di prova cinema

Elenco delle discrepanze inserite deliberatamente tra i casi d'uso (`casi-d-uso/`) e gli artefatti OpenSpec (`openspec/changes/gestione-biglietteria/`) per verificare l'efficacia di **SpecCheck** (issue SW2-Corporation/docs#144).

Il codice target in `codice/` implementa il change come farebbe l'agente dopo openspec apply, quindi ripete le stesse discrepanze rispetto ai casi d'uso. Serve alle prove di lettura e verifica del codice TypeScript (decisione VE-2026-11-26.3).

---

## 1. Comportamento diverso nella consegna del biglietto (email o SMS)
- **Tipologia:** Comportamento diverso / incongruenza tra attori e requisiti.
- **Caso d'uso coinvolto:** `UC1 Acquistare un biglietto` (`casi-d-uso/UC1-acquistare-un-biglietto.md`, passo 9 e postcondizioni).
- **File OpenSpec coinvolti:**
  - `openspec/changes/gestione-biglietteria/specs/biglietteria/spec.md` (requisito *RF-4 Pagamento ed emissione del biglietto*)
  - `openspec/changes/gestione-biglietteria/proposal.md` (sezione *Ambito*)
  - `openspec/changes/gestione-biglietteria/design.md` (componente *SmsNotificationAdapter*)
- **Codice TypeScript coinvolto:** `codice/biglietteria-service.ts` (`acquista` chiama `SmsNotificationAdapter.inviaCodice`), `codice/adattatori.ts`, `codice/modello.ts` (campo `telefono`).
- **Descrizione:** In `UC1` è previsto l'attore secondario `Servizio di posta del cinema` e il sistema invia il codice del biglietto **via email**. Nei requisiti e nel design di OpenSpec il servizio email è assente e il sistema invia invece il codice **via SMS** al numero di telefono dello Spettatore.

---

## 2. Caso d'uso mancante nei requisiti (applicazione di un codice sconto)
- **Tipologia:** Caso d'uso non coperto dai requisiti (mancata tracciabilità diretta).
- **Caso d'uso coinvolto:** `UC3 Applicare un codice sconto` (`casi-d-uso/UC3-applicare-un-codice-sconto.md`, estensione di `UC1` al passo 5).
- **File OpenSpec coinvolti:**
  - `openspec/changes/gestione-biglietteria/specs/biglietteria/spec.md`
  - `openspec/changes/gestione-biglietteria/proposal.md`
  - `openspec/changes/gestione-biglietteria/design.md`
- **Codice TypeScript coinvolto:** nessun file: `codice/biglietteria-service.ts` addebita sempre il prezzo base e non conosce i codici sconto.
- **Descrizione:** Il caso d'uso `UC3` definisce la possibilità per lo Spettatore di inserire un codice sconto promozionale prima della conferma dell'acquisto, ma tale funzionalità è stata completamente omessa dai requisiti in `spec.md`, dall'ambito in `proposal.md` e dai componenti in `design.md`. `UC3` compare solo nella sezione *Casi d'uso* di `proposal.md`, che dice quali casi d'uso cercare: SpecCheck deve segnalarlo come caso d'uso non trovato nella proposta.

---

## 3. Requisito extra senza caso d'uso corrispondente (annullamento del biglietto)
- **Tipologia:** Requisito non tracciato da alcun caso d'uso (verifica inversa / feature creep).
- **Caso d'uso coinvolto:** Nessuno (assente in `casi-d-uso/`).
- **File OpenSpec coinvolti:**
  - `openspec/changes/gestione-biglietteria/specs/biglietteria/spec.md` (requisito *RF-5 Annullamento del biglietto*, senza la riga `Casi d'uso`)
  - `openspec/changes/gestione-biglietteria/proposal.md` (sezione *Ambito*)
  - `openspec/changes/gestione-biglietteria/design.md` (componente *BiglietteriaService*)
- **Codice TypeScript coinvolto:** `codice/biglietteria-service.ts` (metodo `annulla` e costante `ORE_ANNULLAMENTO`).
- **Descrizione:** In `spec.md` (e nei relativi `proposal.md` e `design.md`) è presente il requisito *Annullamento del biglietto*, che consente allo Spettatore di annullare un biglietto fino a 2 ore prima della proiezione ottenendo il rimborso, ma nella cartella `casi-d-uso/` non esiste alcun caso d'uso che descriva questa funzionalità.
- **Chi la trova:** la verifica tra casi d'uso e requisiti, come requisito funzionale senza caso d'uso (RF-44, nell'MVP). La skill `speccheck-confronto` non la trova, perché parte dai casi d'uso della sezione *Casi d'uso* di `proposal.md`. Non la trova nemmeno la lettura degli ingressi, perché le sue discrepanze (RF-31–RF-34) non riguardano un requisito senza la riga `Casi d'uso`.

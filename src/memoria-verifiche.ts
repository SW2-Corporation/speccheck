// Memoria del Plugin tra i due tool della verifica di un change (decisione 04): il primo tool ricorda le richieste
// mandate, una per caso d'uso (RQ-14); il secondo conta le risposte di ogni caso d'uso, per la nuova richiesta dopo
// un controllo fallito (RF-56) e per il giudizio non ottenuto (RF-57). Solo memoria: se OpenCode si riavvia tra i due
// tool, la verifica riparte dalla preparazione. Il formato della richiesta è un parametro, non si fissa qui.

interface VerificaInCorso<Richiesta> {
  readonly richieste: ReadonlyMap<string, Richiesta>;
  readonly tentativi: Map<string, number>;
}

export class MemoriaVerifiche<Richiesta> {
  readonly #inCorso = new Map<string, VerificaInCorso<Richiesta>>();

  /** Ricorda le richieste mandate per `change`, per caso d'uso; sostituisce una preparazione precedente. */
  ricorda(change: string, richieste: ReadonlyMap<string, Richiesta>): void {
    this.#inCorso.set(change, { richieste: new Map(richieste), tentativi: new Map() });
  }

  /** Richiesta mandata per il caso d'uso, o `undefined` se il change non è in preparazione o il caso d'uso non c'è. */
  richiesta(change: string, casoDUso: string): Richiesta | undefined {
    return this.#inCorso.get(change)?.richieste.get(casoDUso);
  }

  /** Numero della risposta appena ricevuta per il caso d'uso (1 la prima), o `undefined` senza la richiesta. */
  nuovoTentativo(change: string, casoDUso: string): number | undefined {
    const verifica = this.#inCorso.get(change);
    if (!verifica?.richieste.has(casoDUso)) return undefined;
    const numero = (verifica.tentativi.get(casoDUso) ?? 0) + 1;
    verifica.tentativi.set(casoDUso, numero);
    return numero;
  }

  /** Dimentica il change, per esempio dopo che la verifica è registrata. */
  dimentica(change: string): void {
    this.#inCorso.delete(change);
  }
}

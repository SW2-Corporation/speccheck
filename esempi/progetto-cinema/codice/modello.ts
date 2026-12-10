// Dati del modulo biglietteria, come li descrive design.md del change gestione-biglietteria.

export interface Spettatore {
  readonly id: string;
  readonly email: string;
  readonly hashPassword: string;
  /** Numero a cui SmsNotificationAdapter invia il codice del biglietto (design.md). */
  readonly telefono: string;
}

export interface Proiezione {
  readonly id: string;
  readonly film: string;
  readonly sala: string;
  readonly inizio: Date;
  readonly poltrone: readonly string[];
  readonly prezzoBase: number;
}

export interface Biglietto {
  readonly codice: string;
  readonly spettatoreId: string;
  readonly proiezioneId: string;
  readonly poltrona: string;
  readonly importo: number;
  stato: "valido" | "annullato";
}

export interface Sessione {
  readonly token: string;
  readonly spettatoreId: string;
}

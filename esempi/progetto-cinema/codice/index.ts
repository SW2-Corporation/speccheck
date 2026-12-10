// Codice target del progetto cinema: l'implementazione del change gestione-biglietteria
// su cui si provano la lettura e la verifica del codice TypeScript (decisione VE-2026-11-26.3).

export type { Biglietto, Proiezione, Sessione, Spettatore } from "./modello.ts";
export type { PaymentGatewayAdapter, SmsNotificationAdapter } from "./adattatori.ts";
export { AuthService, hashPassword } from "./auth-service.ts";
export { ProiezioniService, type ProiezioneDisponibile } from "./proiezioni-service.ts";
export { BiglietteriaService, ORE_ANNULLAMENTO, type Dipendenze } from "./biglietteria-service.ts";

// Adattatori verso i sistemi esterni di design.md: gateway di pagamento e provider SMS.

export interface PaymentGatewayAdapter {
  /** Restituisce true se il gateway conferma l'addebito. */
  addebita(spettatoreId: string, importo: number): Promise<boolean>;
  storna(spettatoreId: string, importo: number): Promise<void>;
}

export interface SmsNotificationAdapter {
  inviaCodice(telefono: string, codiceBiglietto: string): Promise<void>;
}

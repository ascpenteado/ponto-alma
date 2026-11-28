const supportedPaymentMethods = [{ id: "bacs", name: "Transferência bancária" }] as const;

export type PaymentMethod = (typeof supportedPaymentMethods)[number];

export function eligiblePaymentMethods(wooMethods: unknown): PaymentMethod[] {
  if (!Array.isArray(wooMethods)) return [];
  return supportedPaymentMethods.filter(({ id }) => wooMethods.includes(id));
}

export function isEligiblePaymentMethod(id: string, wooMethods: unknown): id is PaymentMethod["id"] {
  return eligiblePaymentMethods(wooMethods).some((method) => method.id === id);
}

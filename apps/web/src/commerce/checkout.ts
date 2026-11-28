import type { Address, CheckoutQuote } from "./delivery";
import type { PaymentMethod } from "./payment-methods";

export type CheckoutSubmission = {
  attempt: string;
  address: Address;
  review: string;
  paymentMethod: PaymentMethod["id"];
};

export type CheckoutAccepted = { state: "accepted"; receipt: string; number: string; status: string };

export type CheckoutResult =
  | CheckoutAccepted
  | { state: "processing"; receipt?: string; message: string }
  | { state: "review"; quote: CheckoutQuote | null; message: string }
  | { state: "rejected" | "missing"; message: string };

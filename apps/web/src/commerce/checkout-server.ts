import type { Address } from "./delivery";
import type { CheckoutAccepted } from "./checkout";
import type { CheckoutReview } from "./checkout-review";
import type { PaymentMethod } from "./payment-methods";

export const receiptPattern = /^[0-9a-f]{32}$/;

type StoreCheckout = {
  attempt: string;
  checkout: {
    shipping_address: Omit<Address, "email">;
    billing_address: Address;
    expected_total: string;
    payment_method: PaymentMethod["id"];
  };
  review: Pick<CheckoutReview, "items" | "rates">;
};

type Lookup = { attempt: string } | { receipt: string };

export async function requestWooCheckout(
  session: string,
  token: string | undefined,
  request: { submit: StoreCheckout } | { lookup: Lookup },
) {
  const secret = process.env.PONTO_ALMA_CHECKOUT_SECRET;
  if (!secret) throw new Error("Private checkout is not configured.");

  const base = process.env.WORDPRESS_INTERNAL_URL ?? "http://wordpress";
  const url = new URL("/wp-json/ponto-alma/v1/checkout", base);
  const headers = new Headers({
    Accept: "application/json",
    "X-Ponto-Alma-Checkout-Secret": secret,
    "X-Ponto-Alma-Session": session,
  });
  if (token) headers.set("Cart-Token", token);

  const submit = "submit" in request ? request.submit : null;
  if ("lookup" in request) {
    url.search = new URLSearchParams(request.lookup).toString();
    if (token) url.searchParams.set("recover", "1");
  }
  if (submit) headers.set("Content-Type", "application/json");

  const response = await fetch(url, {
    method: submit ? "POST" : "GET",
    headers,
    body: submit ? JSON.stringify(submit) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 401 || response.status >= 500) {
    throw new Error("Private checkout is unavailable.");
  }
  return await response.json() as Record<string, unknown>;
}

export function checkoutAccepted(data: Record<string, unknown>): CheckoutAccepted | null {
  const { state, receipt, number, status } = data;
  if (state !== "accepted" || typeof receipt !== "string" || !receiptPattern.test(receipt)
    || typeof number !== "string" || !number || typeof status !== "string" || !status) return null;

  return { state, receipt, number, status };
}

export type CheckoutReceipt =
  | { state: "accepted"; number: string; status: string }
  | { state: "missing" | "processing" | "unavailable" };

export async function lookupCheckoutReceipt(receipt: unknown, session?: string): Promise<CheckoutReceipt> {
  if (typeof receipt !== "string" || !receiptPattern.test(receipt) || !session) return { state: "missing" };

  try {
    const result = await requestWooCheckout(session, undefined, { lookup: { receipt } });
    const order = checkoutAccepted(result);
    if (order?.receipt === receipt) {
      return { state: "accepted", number: order.number, status: order.status };
    }
    return { state: result.state === "processing" ? "processing" : "missing" };
  } catch {
    return { state: "unavailable" };
  }
}

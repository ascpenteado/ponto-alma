import { createHmac, timingSafeEqual } from "node:crypto";
import { deliveryFromCart, type CheckoutQuote, type Selection, type ShippingCart } from "./delivery";
import { presentCart, type WooCart } from "./session";

type CheckoutCart = ShippingCart & WooCart;

export type CheckoutReview = {
  items: Array<{ key: string; quantity: number }>;
  rates: Selection[];
  total: string;
  paymentMethods: string[];
};

function sign(encoded: string, session: string, secret: string) {
  return createHmac("sha256", secret).update("checkout-review:" + session + ":" + encoded).digest();
}

export function createCheckoutQuote(cart: CheckoutCart, session: string | undefined): CheckoutQuote | null {
  const delivery = deliveryFromCart(cart);
  if (!delivery) return null;

  const rates = delivery.packages.flatMap(({ id, rates }) =>
    rates.filter(({ selected }) => selected).map((rate) => ({ packageId: id, rateId: rate.id })),
  );
  const secret = process.env.PONTO_ALMA_CHECKOUT_SECRET;
  const presented = presentCart(cart);
  if (!session || !secret || rates.length !== delivery.packages.length || !delivery.paymentMethods.length) {
    return { ...delivery, cart: presented, review: null };
  }

  const review = {
    items: presented.items.map(({ key, quantity }) => ({ key, quantity })),
    rates,
    total: delivery.total,
    paymentMethods: delivery.paymentMethods.map(({ id }) => id),
  };
  const encoded = Buffer.from(JSON.stringify(review)).toString("base64url");
  return { ...delivery, cart: presented, review: encoded + "." + sign(encoded, session, secret).toString("hex") };
}

export function openCheckoutReview(value: unknown, session: string): CheckoutReview | null {
  const secret = process.env.PONTO_ALMA_CHECKOUT_SECRET;
  if (!secret || typeof value !== "string" || value.length > 64_000) return null;

  const [encoded, signature, extra] = value.split(".");
  if (!encoded || !signature || extra !== undefined || !/^[0-9a-f]{64}$/.test(signature)
    || !timingSafeEqual(sign(encoded, session, secret), Buffer.from(signature, "hex"))) {
    return null;
  }
  return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as CheckoutReview;
}

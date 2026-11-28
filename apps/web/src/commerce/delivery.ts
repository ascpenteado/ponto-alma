import { decodeHTML } from "entities";
import { eligiblePaymentMethods, type PaymentMethod } from "./payment-methods";
import type { Cart } from "./cart";

export const states = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

export type Address = {
  first_name: string;
  last_name: string;
  email: string;
  address_1: string;
  address_2: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
};

export type Selection = { packageId: number; rateId: string };

export type Delivery = {
  currency: "BRL";
  minorUnit: number;
  total: string;
  paymentMethods: PaymentMethod[];
  packages: { id: number; rates: { id: string; name: string; price: string; selected: boolean }[] }[];
};

export type CheckoutQuote = Delivery & { cart: Cart; review: string | null };

const addressFields = [
  "first_name", "last_name", "email", "address_1", "address_2", "city", "state", "postcode", "country",
] as const;

export function parseAddress(input: unknown): Address | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;

  const address = {} as Address;
  for (const key of addressFields) {
    const value = (input as Partial<Address>)[key];
    if (typeof value !== "string" || value.length > 200) return null;
    const trimmed = value.trim();
    if (key !== "address_2" && !trimmed) return null;
    address[key] = trimmed;
  }

  if (!states.includes(address.state) || !/^\d{5}-?\d{3}$/.test(address.postcode)
    || address.country !== "BR" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.email)) {
    return null;
  }
  return address;
}

type WooRate = { rate_id: string; method_id: string; name: string; price: string; selected: boolean };
export type ShippingCart = {
  items: unknown[];
  payment_methods?: unknown;
  shipping_address: { country: string };
  shipping_rates: { package_id: number; shipping_rates: WooRate[] }[];
  totals: { total_price: string; currency_code: string; currency_minor_unit: number };
};

const pickupMethods = new Set(["local_pickup", "pickup_location"]);

export function deliveryFromCart(cart: ShippingCart): Delivery | null {
  if (!cart.items.length || cart.shipping_address.country !== "BR" || cart.totals.currency_code !== "BRL") {
    return null;
  }

  const packages = cart.shipping_rates.map((pkg) => ({
    id: pkg.package_id,
    rates: pkg.shipping_rates
      .filter((rate) => !pickupMethods.has(rate.method_id))
      .map((rate) => ({
        id: rate.rate_id,
        name: decodeHTML(rate.name),
        price: rate.price,
        selected: rate.selected,
      })),
  }));
  if (!packages.length || packages.some((pkg) => !pkg.rates.length)) return null;

  return {
    packages,
    paymentMethods: eligiblePaymentMethods(cart.payment_methods),
    currency: "BRL",
    minorUnit: cart.totals.currency_minor_unit,
    total: cart.totals.total_price,
  };
}

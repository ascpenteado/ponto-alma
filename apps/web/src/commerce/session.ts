import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { Cart, CartItem } from "./cart";

const tokenCookie = "ponto_alma_cart";
const sessionCookie = "ponto_alma_session";
export const checkoutAttemptPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const privateHeaders = { "Cache-Control": "private, no-store" };

type WooCartItem = Pick<CartItem, "key" | "id" | "name" | "sku" | "quantity" | "variation"> & {
  images?: Array<{ src: string; thumbnail: string; alt: string }>;
  quantity_limits: {
    minimum: number;
    maximum: number;
    multiple_of: number;
    editable: boolean;
  };
  totals: { line_total: string };
};

export type WooCart = {
  items: WooCartItem[];
  totals: {
    currency_code: string;
    currency_minor_unit: number;
    total_items: string;
    total_price: string;
  };
};

export function cartJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: privateHeaders });
}

export function cartToken(request: NextRequest) {
  return request.cookies.get(tokenCookie)?.value;
}

export function cartSession(cookies: Pick<NextRequest["cookies"], "get">) {
  const session = cookies.get(sessionCookie)?.value;
  return session && checkoutAttemptPattern.test(session) ? session : undefined;
}

export function cartOrigin(request: NextRequest) {
  const siteUrl = process.env.PUBLIC_SITE_URL;
  if (siteUrl) return new URL(siteUrl).origin;

  const protocol = request.headers.get("x-forwarded-proto") === "https" ? "https:" : request.nextUrl.protocol;
  const host = request.headers.get("host") ?? request.nextUrl.host;
  return new URL(protocol + "//" + host).origin;
}

export function requestWooCart(path: string, token?: string, body?: object) {
  const base = process.env.WORDPRESS_INTERNAL_URL ?? "http://wordpress";
  const headers = new Headers({ Accept: "application/json" });
  if (token) headers.set("Cart-Token", token);
  if (body) headers.set("Content-Type", "application/json");
  return fetch(new URL("/wp-json/wc/store/v1/cart" + path, base), {
    method: body ? "POST" : "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
}

export function presentCart(cart: WooCart): Cart {
  return {
    items: cart.items.map(({ key, id, name, sku, quantity, quantity_limits, variation, totals, images }) => ({
      key,
      id,
      name,
      image: images?.[0] ? { src: images[0].thumbnail || images[0].src, alt: images[0].alt || name } : null,
      sku,
      quantity,
      quantityLimits: {
        minimum: quantity_limits.minimum,
        maximum: quantity_limits.maximum,
        multipleOf: quantity_limits.multiple_of,
        editable: quantity_limits.editable,
      },
      variation: variation.map(({ attribute, value }) => ({ attribute, value })),
      total: totals.line_total,
    })),
    totals: {
      currency: cart.totals.currency_code,
      minorUnit: cart.totals.currency_minor_unit,
      subtotal: cart.totals.total_items,
      total: cart.totals.total_price,
    },
  };
}

export async function cartResponse(request: NextRequest, upstream: Response, priorToken?: string) {
  const token = upstream.headers.get("Cart-Token") ?? priorToken;
  if (!token) throw new Error("WooCommerce did not return a cart token.");

  return withCartSession(request, cartJson(presentCart(await upstream.json() as WooCart)), token);
}

function cartCookieOptions(request: NextRequest) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: cartOrigin(request).startsWith("https:"),
    path: "/",
  } as const;
}

export function clearCartToken(request: NextRequest, response: NextResponse) {
  response.cookies.set(tokenCookie, "", { ...cartCookieOptions(request), maxAge: 0 });
  return response;
}

export function withCartSession(request: NextRequest, response: NextResponse, token: string) {
  const cookies = cartCookieOptions(request);
  if (token !== cartToken(request)) response.cookies.set(tokenCookie, token, cookies);
  if (!cartSession(request.cookies)) {
    response.cookies.set(sessionCookie, randomUUID(), cookies);
  }
  return response;
}

export function unavailableCart() {
  return cartJson({ message: "Não foi possível consultar o carrinho agora. Tente novamente." }, 503);
}

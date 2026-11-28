import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { Cart, CartItem } from "./cart";

const tokenCookie = "ponto_alma_cart";
const sessionCookie = "ponto_alma_session";
const privateHeaders = { "Cache-Control": "private, no-store" };

type WooCartItem = Pick<CartItem, "key" | "id" | "name" | "sku" | "quantity" | "variation"> & {
  quantity_limits: {
    minimum: number;
    maximum: number;
    multiple_of: number;
    editable: boolean;
  };
  totals: { line_total: string };
};

type WooCart = {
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

function presentCart(cart: WooCart): Cart {
  return {
    items: cart.items.map(({ key, id, name, sku, quantity, quantity_limits, variation, totals }) => ({
      key,
      id,
      name,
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

export function withCartSession(request: NextRequest, response: NextResponse, token: string) {
  const cookies = {
    httpOnly: true,
    sameSite: "lax",
    secure: cartOrigin(request).startsWith("https:"),
    path: "/",
  } as const;

  if (token !== cartToken(request)) response.cookies.set(tokenCookie, token, cookies);
  if (!cartToken(request) || !request.cookies.get(sessionCookie)) {
    response.cookies.set(sessionCookie, randomUUID(), cookies);
  }
  return response;
}

export function unavailableCart() {
  return cartJson({ message: "Não foi possível consultar a sacola agora. Tente novamente." }, 503);
}

import type { NextRequest } from "next/server";
import { cartResponse, cartToken, requestWooCart, unavailableCart } from "@/commerce/session";

export async function GET(request: NextRequest) {
  try {
    const token = cartToken(request);
    const upstream = await requestWooCart("", token);
    if (upstream.ok) return await cartResponse(request, upstream, token);
  } catch {
    return unavailableCart();
  }
  return unavailableCart();
}

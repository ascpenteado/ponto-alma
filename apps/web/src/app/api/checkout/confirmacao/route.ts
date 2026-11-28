import type { NextRequest } from "next/server";
import { lookupCheckoutReceipt } from "@/commerce/checkout-server";
import { cartJson, cartSession } from "@/commerce/session";

export async function GET(request: NextRequest) {
  const session = cartSession(request.cookies);
  const receipt = await lookupCheckoutReceipt(request.nextUrl.searchParams.get("recibo"), session);
  const statuses = { accepted: 200, processing: 202, missing: 404, unavailable: 503 };
  return cartJson(receipt, statuses[receipt.state]);
}

import type { NextRequest } from "next/server";
import { isPublicCartVariant } from "@/catalog/query";
import type { CartAction } from "@/commerce/cart";
import { cartJson, cartResponse, cartToken, cartOrigin, requestWooCart, unavailableCart, withCartSession } from "@/commerce/session";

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

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function parseAction(input: unknown): CartAction | null {
  if (!input || typeof input !== "object") return null;
  const { action, variantId, key, quantity } = input as Record<string, unknown>;
  if (action === "add" && isPositiveInteger(variantId) && isPositiveInteger(quantity)) {
    return { action, variantId, quantity };
  }
  if (typeof key !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(key)) return null;
  if (action === "update" && isPositiveInteger(quantity)) return { action, key, quantity };
  if (action === "remove") return { action, key };
  return null;
}

const rejectionMessages = new Map([
  ["woocommerce_rest_product_not_purchasable", "Este formato não está disponível para compra."],
  ["woocommerce_rest_product_out_of_stock", "Este formato está sem estoque."],
  ["woocommerce_rest_product_partially_out_of_stock", "Não há estoque para a quantidade solicitada."],
  ["woocommerce_rest_product_too_many_in_cart", "Você já atingiu a quantidade permitida para este item."],
  ["woocommerce_rest_product_invalid_id", "O formato selecionado não está disponível."],
  ["woocommerce_rest_invalid_variation_data", "Os atributos deste formato mudaram. Consulte a ficha para escolher novamente."],
  ["woocommerce_rest_missing_variation_data", "O formato selecionado precisa de mais informações para ser comprado."],
  ["woocommerce_rest_cart_invalid_key", "O item já não está no carrinho. Atualize a página para conferir."],
  ["woocommerce_rest_cart_invalid_item", "O item já não está no carrinho. Atualize a página para conferir."],
  ["woocommerce_rest_cart_invalid_product", "O item já não está disponível. Atualize a página para conferir."],
  ["invalid_quantity", "A quantidade solicitada está fora dos limites de quantidade para este item."],
  ["readonly_quantity", "O WooCommerce não permite alterar a quantidade deste item."],
]);

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== cartOrigin(request)) {
    return cartJson({ message: "A solicitação precisa vir do site da galeria." }, 403);
  }

  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return cartJson({ message: "A solicitação precisa estar em JSON." }, 415);
  }
  const mutation = parseAction(await request.json().catch(() => null));
  if (!mutation) return cartJson({ message: "Confira o item e a quantidade informados." }, 400);

  if (mutation.action === "add") {
    try {
      if (!await isPublicCartVariant(mutation.variantId)) {
        return cartJson({ message: "Este formato não está disponível para compra." }, 400);
      }
    } catch {
      return cartJson({ message: "Não foi possível conferir o formato agora. Tente novamente." }, 503);
    }
  }

  let token = cartToken(request);
  try {
    if (!token) {
      if (mutation.action !== "add") {
        return cartJson({ message: "A sessão do carrinho expirou. Atualize a página para continuar." }, 409);
      }
      const initial = await requestWooCart("");
      if (!initial.ok) return unavailableCart();
      token = initial.headers.get("Cart-Token") ?? undefined;
      if (!token) return unavailableCart();
    }

    const { action, ...data } = mutation;
    const payload = mutation.action === "add" ? { id: mutation.variantId, quantity: mutation.quantity } : data;
    const upstream = await requestWooCart("/" + action + "-item", token, payload);
    if (upstream.ok) return await cartResponse(request, upstream, token);

    if (upstream.status >= 400 && upstream.status < 500) {
      const error = await upstream.json().catch(() => null) as { code?: string } | null;
      const message = rejectionMessages.get(error?.code ?? "")
        ?? "O WooCommerce recusou a alteração. Confira o item e a quantidade no carrinho.";
      return cartJson({ message }, upstream.status);
    }
  } catch {
    if (!token) return unavailableCart();
  }

  const uncertain = cartJson({
    message: "Não foi possível confirmar a alteração. Atualize o carrinho antes de tentar novamente.",
  }, 503);
  return token ? withCartSession(request, uncertain, token) : uncertain;
}

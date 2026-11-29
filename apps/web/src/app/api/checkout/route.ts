import type { NextRequest } from "next/server";
import { createCheckoutQuote, openCheckoutReview } from "@/commerce/checkout-review";
import { checkoutAccepted, receiptPattern, requestWooCheckout } from "@/commerce/checkout-server";
import { parseAddress } from "@/commerce/delivery";
import { isEligiblePaymentMethod } from "@/commerce/payment-methods";
import {
  cartJson, cartOrigin, cartSession, cartToken, checkoutAttemptPattern, clearCartToken,
  requestWooCart, withCartSession,
} from "@/commerce/session";

function rejected(message: string, status: number) {
  return cartJson({ state: "rejected", message }, status);
}

function processing(receipt?: unknown) {
  const validReceipt = typeof receipt === "string" && receiptPattern.test(receipt) ? receipt : undefined;
  return cartJson({
    state: "processing",
    receipt: validReceipt,
    message: "Estamos consultando a situação do pedido. Aguarde a confirmação.",
  }, 202);
}

function missing() {
  return cartJson({ state: "missing", message: "Ainda não localizamos esta tentativa." }, 404);
}

const reviewMessages = {
  total_changed: "O total mudou. Confira o valor atualizado antes de fazer o pedido.",
  review_changed: "O carrinho ou a entrega mudou. Confira a revisão antes de fazer o pedido.",
  payment_unavailable: "O meio de pagamento escolhido ficou indisponível. Reveja os meios disponíveis.",
} as const;

async function revised(request: NextRequest, reason: keyof typeof reviewMessages, session: string, token: string) {
  try {
    const result = await requestWooCart("", token);
    const quote = result.ok ? createCheckoutQuote(await result.json(), session) : null;
    return withCartSession(
      request, cartJson({ state: "review", quote, message: reviewMessages[reason] }, 409),
      (result.ok && result.headers.get("Cart-Token")) || token,
    );
  } catch {
    return cartJson({ state: "review", quote: null, message: reviewMessages[reason] }, 409);
  }
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== cartOrigin(request)) {
    return rejected("A solicitação precisa vir do site da galeria.", 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return rejected("A solicitação precisa estar em JSON.", 415);
  }

  const session = cartSession(request.cookies);
  const token = cartToken(request);
  if (!session || !token) return rejected("A sessão expirou. Abra o carrinho para continuar.", 409);

  const input = await request.json().catch(() => null);
  const attempt = input?.attempt;
  const address = parseAddress(input?.address);
  if (typeof attempt !== "string" || !checkoutAttemptPattern.test(attempt) || !address) {
    return rejected("Confira os dados do pedido.", 422);
  }

  const review = openCheckoutReview(input?.review, session);
  if (!review) return rejected("Consulte a entrega e revise o pedido.", 422);
  const paymentMethod = input?.paymentMethod;
  if (typeof paymentMethod !== "string" || !isEligiblePaymentMethod(paymentMethod, review.paymentMethods)) {
    return rejected("Escolha um meio de pagamento disponível.", 422);
  }

  const { email, ...shipping } = address;
  try {
    const result = await requestWooCheckout(session, token, {
      submit: {
        attempt,
        checkout: {
          billing_address: { ...shipping, email },
          shipping_address: shipping,
          expected_total: review.total,
          payment_method: paymentMethod,
        },
        review: { items: review.items, rates: review.rates },
      },
    });
    const accepted = checkoutAccepted(result);
    if (accepted) return clearCartToken(request, cartJson(accepted));
    if (result.state === "rejected") {
      if (typeof result.reason === "string" && Object.hasOwn(reviewMessages, result.reason)) {
        return await revised(request, result.reason as keyof typeof reviewMessages, session, token);
      }
      return rejected("O WooCommerce recusou o pedido. Confira os dados e as condições do carrinho.", 422);
    }
    if (result.state === "expired") return rejected("A sessão expirou. Abra o carrinho para continuar.", 409);
    return processing(result.receipt);
  } catch {
    // The request may already have reached WooCommerce. Recover through GET.
    return processing();
  }
}

export async function GET(request: NextRequest) {
  const session = cartSession(request.cookies);
  const params = request.nextUrl.searchParams;
  const attempt = params.get("attempt");
  const receipt = params.get("receipt");
  if (!session || (attempt && receipt)) return missing();
  const lookup = attempt && checkoutAttemptPattern.test(attempt) ? { attempt }
    : receipt && receiptPattern.test(receipt) ? { receipt } : null;
  if (!lookup) return missing();

  try {
    const token = cartToken(request);
    const result = await requestWooCheckout(session, token, { lookup });
    const accepted = checkoutAccepted(result);
    if (accepted) {
      const response = cartJson(accepted);
      return token && result.resetCart === true ? clearCartToken(request, response) : response;
    }
    if (result.state === "missing") return missing();
    if (result.state === "rejected") {
      if (token && typeof result.reason === "string" && Object.hasOwn(reviewMessages, result.reason)) {
        return await revised(request, result.reason as keyof typeof reviewMessages, session, token);
      }
      return rejected("O WooCommerce recusou o pedido. Confira os dados e as condições do carrinho.", 422);
    }
    return processing(result.receipt);
  } catch {
    return processing();
  }
}

import type { NextRequest } from "next/server";
import { createCheckoutQuote } from "@/commerce/checkout-review";
import { deliveryFromCart, parseAddress } from "@/commerce/delivery";
import { cartJson, cartOrigin, cartSession, cartToken, requestWooCart, withCartSession } from "@/commerce/session";

function unavailable() {
  return cartJson({ message: "Nenhuma entrega disponível para este endereço." }, 422);
}

function expired() {
  return cartJson({ message: "A sessão expirou. Abra o carrinho para continuar." }, 409);
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== cartOrigin(request)) {
    return cartJson({ message: "A solicitação precisa vir do site da galeria." }, 403);
  }
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return cartJson({ message: "A solicitação precisa estar em JSON." }, 415);
  }

  const token = cartToken(request);
  if (!token) return expired();

  const input: unknown = await request.json().catch(() => null);
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return cartJson({ message: "Confira os dados de entrega." }, 400);
  }
  const { address: addressInput, selection: selectionInput } = input as Record<string, unknown>;
  if (Boolean(addressInput) === Boolean(selectionInput)) {
    return cartJson({ message: "Informe o endereço ou a entrega escolhida." }, 400);
  }

  try {
    let response: Response;
    if (addressInput) {
      const country = typeof addressInput === "object" && "country" in addressInput
        ? addressInput.country
        : undefined;
      if (typeof country === "string" && country !== "BR") {
        return cartJson({ message: "A galeria entrega somente no Brasil." }, 422);
      }

      const address = parseAddress(addressInput);
      if (!address) return cartJson({ message: "Confira o endereço, o CEP e o e-mail." }, 422);

      const { email, ...shippingAddress } = address;
      response = await requestWooCart("/update-customer", token, {
        billing_address: { ...shippingAddress, email },
        shipping_address: shippingAddress,
      });
    } else {
      if (typeof selectionInput !== "object" || !selectionInput) return unavailable();
      const { packageId, rateId } = selectionInput as Record<string, unknown>;
      if (typeof packageId !== "number" || !Number.isSafeInteger(packageId) || packageId < 0
        || typeof rateId !== "string" || !rateId || rateId.length > 200) {
        return unavailable();
      }

      const current = await requestWooCart("", token);
      if (current.status === 401 || current.status === 403) return expired();
      if (!current.ok) throw new Error("Could not read the WooCommerce delivery options.");

      const delivery = deliveryFromCart(await current.json());
      const rates = delivery?.packages.find((pkg) => pkg.id === packageId)?.rates;
      if (!rates?.some((rate) => rate.id === rateId)) return unavailable();

      response = await requestWooCart("/select-shipping-rate", token, {
        package_id: packageId,
        rate_id: rateId,
      });
    }

    if (response.status === 401 || response.status === 403) return expired();
    if (response.status >= 400 && response.status < 500) return unavailable();
    if (!response.ok) throw new Error("Could not update the WooCommerce delivery.");

    const delivery = createCheckoutQuote(await response.json(), cartSession(request.cookies));
    return withCartSession(
      request,
      delivery ? cartJson(delivery) : unavailable(),
      response.headers.get("Cart-Token") ?? token,
    );
  } catch {
    return cartJson({ message: "Não foi possível confirmar a entrega. Consulte o endereço novamente." }, 503);
  }
}

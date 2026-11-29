import type { Cart, CartAction } from "./cart";

type CartResult =
  | { ok: true; cart: Cart }
  | { ok: false; message: string; needsRefresh: boolean };

export async function fetchCart(action?: CartAction, signal?: AbortSignal): Promise<CartResult> {
  const fallback = action
    ? "Não foi possível confirmar a alteração. Atualize o carrinho antes de tentar novamente."
    : "Não foi possível consultar o carrinho agora. Tente novamente.";
  try {
    const response = await fetch("/api/sacola", {
      method: action ? "POST" : "GET",
      headers: action ? { "Content-Type": "application/json" } : undefined,
      body: action ? JSON.stringify(action) : undefined,
      cache: "no-store",
      signal,
    });
    if (response.ok) return { ok: true, cart: await response.json() as Cart };

    const error = await response.json().catch(() => null) as { message?: string } | null;
    return {
      ok: false,
      message: typeof error?.message === "string" ? error.message : fallback,
      needsRefresh: response.status >= 500 || response.status === 409,
    };
  } catch {
    return { ok: false, message: fallback, needsRefresh: true };
  }
}

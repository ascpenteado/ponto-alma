"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Cart, CartAction, CartItem } from "@/commerce/cart";
import { fetchCart } from "@/commerce/cart-client";

const focusRing = "focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-gallery-terracotta";
const textAction = "inline-flex min-h-11 items-center font-semibold text-gallery-terracotta underline underline-offset-4 aria-disabled:cursor-not-allowed aria-disabled:opacity-60 " + focusRing;
const primaryAction = "inline-flex min-h-12 w-full items-center justify-center bg-gallery-terracotta px-4 py-3 text-center font-semibold text-white " + focusRing;

type Failure = { message: string; needsRefresh: boolean };

type LineProps = {
  item: CartItem;
  total: string;
  blocked: boolean;
  onChange: (action: CartAction) => void;
};

function CartLine({ item, total, blocked, onChange }: LineProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const quantityId = "quantity-" + item.key;
  const limits = item.quantityLimits;

  function updateQuantity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked) return;
    onChange({ action: "update", key: item.key, quantity: Number(draft ?? item.quantity) });
    setDraft(null);
  }

  return (
    <li className="grid grid-cols-[5rem_minmax(0,1fr)] gap-4 border-t border-[#c8c3b7] py-6 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:gap-5">
      <div className="relative aspect-square overflow-hidden bg-[#ece6da]">
        {item.image ? (
          <Image className="object-cover" src={item.image.src} alt={item.image.alt} fill sizes="(min-width: 640px) 6rem, 5rem" unoptimized />
        ) : (
          <span className="flex h-full items-center justify-center px-2 text-center text-xs text-[#57584f]">Imagem indisponível</span>
        )}
      </div>
      <div className="space-y-2">
        <h2 className="font-[family-name:var(--font-display)] text-[1.6rem] leading-tight">{item.name}</h2>
        {item.variation.length > 0 && (
          <p className="text-sm text-[#57584f]">
            {item.variation.map(({ attribute, value }) => attribute + " · " + value).join(" / ")}
          </p>
        )}
        {limits.editable ? (
          <form className="flex flex-wrap items-end gap-x-3" onSubmit={updateQuantity}>
            <div>
              <label className="mb-1 block text-sm" htmlFor={quantityId}>
                Quantidade<span className="sr-only"> de {item.name}</span>
              </label>
              <input
                className={"min-h-11 w-20 border border-[#817d72] bg-[#fffefa] px-2 " + focusRing}
                id={quantityId}
                type="number"
                required
                min={limits.minimum}
                max={limits.maximum}
                step={limits.multipleOf}
                readOnly={blocked}
                value={draft ?? item.quantity}
                onChange={(event) => setDraft(event.target.value)}
              />
            </div>
            <button className={textAction} type="submit" aria-disabled={blocked}>
              Atualizar<span className="sr-only"> quantidade de {item.name}</span>
            </button>
          </form>
        ) : <p className="text-sm">Quantidade {item.quantity}</p>}
        <button
          className={textAction}
          type="button"
          aria-disabled={blocked}
          onClick={() => { if (!blocked) onChange({ action: "remove", key: item.key }); }}
        >
          Remover<span className="sr-only"> {item.name}</span>
        </button>
      </div>
      <p className="col-start-2 self-start font-semibold sm:col-start-3 sm:text-right">{total}</p>
    </li>
  );
}

export function CartView() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [pending, setPending] = useState("Carregando carrinho…");
  const [status, setStatus] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const inFlight = useRef(true);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchCart(undefined, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok) setCart(result.cart);
      else setFailure(result);
      setPending("");
      inFlight.current = false;
    });
    return () => controller.abort();
  }, []);

  async function apply(action?: CartAction) {
    if (inFlight.current || (action && failure?.needsRefresh)) return;
    inFlight.current = true;
    setPending(action ? "Recalculando carrinho…" : "Consultando carrinho…");
    setStatus("");
    setFailure(null);

    const result = await fetchCart(action);
    if (result.ok) {
      setCart(result.cart);
      setStatus(action?.action === "remove" ? "Item removido do carrinho." : action ? "Quantidade atualizada." : "Carrinho atualizado.");
      if (!action || action.action === "remove") heading.current?.focus();
    } else {
      setFailure(result);
      if (!action) heading.current?.focus();
    }

    setPending("");
    inFlight.current = false;
  }

  const blocked = Boolean(pending || failure?.needsRefresh);
  const formatter = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: cart?.totals.currency ?? "BRL",
  });
  const scale = 10 ** (cart?.totals.minorUnit ?? 2);
  const format = (amount: string) => formatter.format(Number(amount) / scale);

  return (
    <div className="mx-auto max-w-[80rem]">
      <h1
        ref={heading}
        tabIndex={-1}
        className={"mb-6 font-[family-name:var(--font-display)] text-[clamp(3.5rem,8vw,7rem)] leading-none tracking-[-.06em] " + focusRing}
      >
        Carrinho
      </h1>
      <div className="mb-4 min-h-6">
        <p role="status">{pending || status}</p>
        {failure && (
          <>
            <p className="font-semibold text-gallery-terracotta" role="alert">{failure.message}</p>
            {(!cart || failure.needsRefresh) && (
              <button type="button" className={textAction} onClick={() => void apply()}>Atualizar carrinho</button>
            )}
          </>
        )}
      </div>
      {cart && (
        cart.items.length === 0 ? (
          <div className="border-t border-[#c8c3b7] pt-6">
            <p>Seu carrinho está vazio.</p>
            <Link className={textAction} href="/loja">Explorar a loja</Link>
          </div>
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] xl:gap-16">
            <ul className="border-b border-[#c8c3b7]">
              {cart.items.map((item) => (
                <CartLine key={item.key} item={item} total={format(item.total)} blocked={blocked} onChange={apply} />
              ))}
            </ul>
            <section aria-labelledby="cart-summary" className="space-y-6 border border-[#c8c3b7] bg-[#ece6da] p-6">
              <h2 id="cart-summary" className="font-[family-name:var(--font-display)] text-2xl">Resumo do carrinho</h2>
              <dl className="space-y-3">
                <div className="flex justify-between gap-4">
                  <dt>Subtotal das obras</dt>
                  <dd>{format(cart.totals.subtotal)}</dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-[#c8c3b7] pt-3 font-semibold">
                  <dt>Total do carrinho</dt>
                  <dd>{format(cart.totals.total)}</dd>
                </div>
              </dl>
              {blocked
                ? <span className={primaryAction + " opacity-60"} aria-disabled="true">Continuar para o checkout</span>
                : <Link className={primaryAction} href="/checkout" prefetch={false}>Continuar para o checkout</Link>}
            </section>
          </div>
        )
      )}
    </div>
  );
}

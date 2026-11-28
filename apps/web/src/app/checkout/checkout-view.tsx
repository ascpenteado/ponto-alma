"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Cart } from "@/commerce/cart";
import { fetchCart } from "@/commerce/cart-client";
import type { CheckoutAccepted, CheckoutResult, CheckoutSubmission } from "@/commerce/checkout";
import { parseAddress, states, type Address, type CheckoutQuote, type Selection } from "@/commerce/delivery";
import type { PaymentMethod } from "@/commerce/payment-methods";

const focus = "focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-gallery-terracotta";
const primary = "inline-flex min-h-12 w-full items-center justify-center bg-gallery-terracotta px-4 py-3 text-center font-semibold text-white disabled:opacity-55 " + focus;
const action = "inline-flex min-h-11 items-center font-semibold text-gallery-terracotta underline underline-offset-4 " + focus;
const input = "mt-1 block min-h-11 w-full rounded-none border border-[#817d72] bg-[#fffefa] px-3 " + focus;
const radio = "h-5 w-5 accent-gallery-terracotta " + focus;
const title = "mb-5 font-[family-name:var(--font-display)] text-[clamp(3.1rem,7vw,6rem)] leading-[.94] tracking-[-.055em]";
const subtitle = "mb-3 font-[family-name:var(--font-display)] text-2xl";
const pendingStorageKey = "ponto-alma-checkout-pendente";
const processingMessage = "Estamos consultando a situação do pedido. Aguarde a confirmação.";

const addressFields = [
  { name: "first_name", label: "Nome", autoComplete: "given-name" },
  { name: "last_name", label: "Sobrenome", autoComplete: "family-name" },
  { name: "email", label: "E-mail", autoComplete: "email", type: "email" },
  { name: "postcode", label: "CEP", autoComplete: "postal-code", pattern: "[0-9]{5}-?[0-9]{3}" },
  { name: "address_1", label: "Endereço e número", autoComplete: "address-line1" },
  { name: "address_2", label: "Complemento (opcional)", autoComplete: "address-line2" },
  { name: "city", label: "Cidade", autoComplete: "address-level2" },
];

type Pending = { attempt: string; receipt?: string };

function savedAttempt(): Pending | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(pendingStorageKey) ?? "null");
    return typeof saved?.attempt === "string" ? saved : null;
  } catch {
    return null;
  }
}

function remember(pending: Pending | null) {
  try {
    if (pending) sessionStorage.setItem(pendingStorageKey, JSON.stringify(pending));
    else sessionStorage.removeItem(pendingStorageKey);
  } catch {
    // Storage can be unavailable. The mounted page can still recover its attempt.
  }
}

async function checkoutResult(url: string, options?: RequestInit): Promise<CheckoutResult> {
  try {
    const response = await fetch(url, { cache: "no-store", ...options });
    const result = await response.json() as CheckoutResult;
    if (result && ["accepted", "processing", "review", "rejected", "missing"].includes(result.state)) return result;
  } catch {
    // A failed response can still have created the order.
  }
  return { state: "processing", message: processingMessage };
}

function CheckoutSummary({ cart, quote }: { cart: Cart; quote: CheckoutQuote | null }) {
  const formatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: cart.totals.currency });
  const format = (minor: string | number) => formatter.format(Number(minor) / 10 ** cart.totals.minorUnit);
  const selected = quote?.packages.flatMap(({ rates }) => rates.filter((rate) => rate.selected));
  const shipping = selected && selected.length === quote?.packages.length
    ? format(selected.reduce((total, rate) => total + Number(rate.price), 0)) : "A calcular";
  return (
    <section className="space-y-5 border border-[#c8c3b7] bg-[#ece6da] p-5 sm:p-6" aria-labelledby="checkout-summary">
      <h2 className={subtitle} id="checkout-summary">Resumo do pedido</h2>
      <ul className="space-y-3">
        {cart.items.map((item) => (
          <li key={item.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
            <div>
              <p>{item.quantity} × {item.name}</p>
              {item.variation.length > 0 && (
                <p className="text-sm text-[#57584f]">{item.variation.map(({ value }) => value).join(" / ")}</p>
              )}
            </div>
            <p>{format(item.total)}</p>
          </li>
        ))}
      </ul>
      <dl className="space-y-3 border-t border-[#c8c3b7] pt-4">
        <div className="flex justify-between gap-3">
          <dt>Entrega</dt>
          <dd>{shipping}</dd>
        </div>
        <div className="flex justify-between gap-3 font-semibold">
          <dt>{quote ? "Total do pedido" : "Subtotal"}</dt>
          <dd>{format(quote?.total ?? cart.totals.subtotal)}</dd>
        </div>
      </dl>
    </section>
  );
}

export function CheckoutView() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [address, setAddress] = useState<Address | null>(null);
  const [payment, setPayment] = useState<PaymentMethod["id"] | null>(null);
  const [progress, setProgress] = useState("Carregando sacola…");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [poll, setPoll] = useState(0);
  const [accepted, setAccepted] = useState<CheckoutAccepted | null>(null);
  const busy = useRef(true);

  useEffect(() => {
    const controller = new AbortController();
    void fetchCart(undefined, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      const saved = savedAttempt();
      if (result.ok) setCart(result.cart);
      else if (!saved) setError(result.message);
      setPending(saved);
      setProgress(saved ? processingMessage : "");
      busy.current = false;
    });
    return () => controller.abort();
  }, []);

  const applyResult = useCallback((result: CheckoutResult, attempt: Pending) => {
    if (result.state === "processing" || result.state === "missing") {
      const updated = { ...attempt, receipt: result.state === "processing" ? result.receipt ?? attempt.receipt : attempt.receipt };
      remember(updated);
      setPending(updated);
      setProgress(result.message);
      return;
    }

    remember(null);
    setPending(null);
    setPoll(0);
    setProgress("");
    if (result.state === "accepted") {
      setAccepted(result);
    } else {
      setError(result.message);
      if (result.state === "review") {
        setQuote(result.quote);
        if (result.quote) setCart(result.quote.cart);
        setPayment(null);
      } else {
        setQuote(null);
        setPayment(null);
      }
    }
  }, []);

  useEffect(() => {
    if (!pending) return;
    const attempt = pending;
    const controller = new AbortController();
    const params = new URLSearchParams(attempt.receipt ? { receipt: attempt.receipt } : { attempt: attempt.attempt });
    let timer: ReturnType<typeof setTimeout>;
    let checks = 0;
    async function check() {
      const result = await checkoutResult("/api/checkout?" + params.toString(), { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (result.state === "processing" || result.state === "missing") {
        setProgress(result.message);
        if (result.state === "processing" && result.receipt && !attempt.receipt) {
          const updated = { ...attempt, receipt: result.receipt };
          remember(updated);
          setPending(updated);
        } else if (++checks < 8) {
          timer = setTimeout(check, 2500);
        }
      } else {
        applyResult(result, attempt);
      }
    }
    timer = setTimeout(check, poll ? 0 : 1000);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [applyResult, pending, poll]);

  async function consultarEntrega(input: { address: Address } | { selection: Selection }) {
    if (busy.current || pending) return;
    busy.current = true;
    setError("");
    setProgress("Consultando entrega…");
    try {
      const response = await fetch("/api/checkout/entrega", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.message ?? "Não foi possível consultar a entrega.");
        setQuote((current) => current && { ...current, review: null });
        return;
      }
      setQuote(result);
      setCart(result.cart);
      setPayment(null);
    } catch {
      setError("Não foi possível confirmar a entrega. Consulte o endereço novamente.");
      setQuote((current) => current && { ...current, review: null });
    } finally {
      setProgress("");
      busy.current = false;
    }
  }

  function calcular(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validAddress = parseAddress(Object.fromEntries(new FormData(event.currentTarget)));
    if (!validAddress) {
      setError("Confira o endereço, o CEP e o e-mail.");
      return;
    }
    setAddress(validAddress);
    void consultarEntrega({ address: validAddress });
  }

  async function fazerPedido(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || pending || !quote?.review || !address || !payment) return;
    busy.current = true;
    setError("");
    setProgress("Enviando pedido…");
    const attempt = { attempt: crypto.randomUUID() };
    remember(attempt);
    const body: CheckoutSubmission = { ...attempt, address, review: quote.review, paymentMethod: payment };
    const result = await checkoutResult("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    applyResult(result, attempt);
    busy.current = false;
  }

  if (accepted) {
    return (
      <div className="mx-auto max-w-[80rem]">
        <h1 className={title}>Pedido recebido</h1>
        <p className="mb-2 font-semibold">Pedido nº {accepted.number}</p>
        <p>{accepted.status === "on-hold" || accepted.status === "pending" ? "Aguardando pagamento" : "Pedido registrado"}</p>
        <Link href="/loja" className={action}>Voltar à loja</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[80rem]">
      <h1 className={title}>Finalizar pedido</h1>
      <div className="mb-5 min-h-6">
        <p role="status">{progress}</p>
        {error && <p className="font-semibold text-gallery-terracotta" role="alert">{error}</p>}
        {pending && <button type="button" className={action} onClick={() => setPoll((value) => value + 1)}>Consultar pedido</button>}
      </div>
      {!pending && cart?.items.length === 0 && <p>Sua sacola está vazia.</p>}
      {!pending && cart && cart.items.length > 0 && (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,24rem)] xl:gap-16">
          <div className="space-y-7">
            <form onSubmit={calcular} onChange={() => { setQuote(null); setPayment(null); setError(""); }}>
              <fieldset disabled={Boolean(progress)}>
                <legend className={subtitle}>Contato e endereço de entrega</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  {addressFields.map(({ name, label, autoComplete, type, pattern }) => (
                    <label key={name} className={name === "address_1" ? "sm:col-span-2" : undefined}>
                      {label}
                      <input
                        name={name}
                        className={input}
                        type={type ?? "text"}
                        autoComplete={autoComplete}
                        required={name !== "address_2"}
                        pattern={pattern}
                        inputMode={name === "postcode" ? "numeric" : undefined}
                        maxLength={name === "postcode" ? 9 : 200}
                      />
                    </label>
                  ))}
                  <label>
                    Estado
                    <select name="state" className={input} autoComplete="address-level1" required defaultValue="">
                      <option value="" disabled>Selecione o estado</option>
                      {states.map((state) => <option key={state}>{state}</option>)}
                    </select>
                  </label>
                </div>
                <p className="mt-4 text-sm">Entregamos no Brasil.</p>
                <input name="country" type="hidden" value="BR" />
                <button type="submit" className={action + " mt-2"}>Consultar entrega</button>
              </fieldset>
            </form>
            {quote?.packages.map(({ id, rates }, index) => (
              <fieldset key={id} className="space-y-2 border-t border-[#c8c3b7] pt-3">
                <legend className={subtitle}>{quote.packages.length === 1 ? "Entrega" : "Entrega " + (index + 1)}</legend>
                {rates.map((rate) => (
                  <label key={rate.id} className="flex min-h-11 cursor-pointer items-center gap-3">
                    <input
                      name={"entrega-" + id}
                      className={radio}
                      type="radio"
                      checked={rate.selected}
                      aria-disabled={Boolean(progress)}
                      onChange={() => void consultarEntrega({ selection: { packageId: id, rateId: rate.id } })}
                    />
                    <span>{rate.name} · {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
                      .format(Number(rate.price) / 10 ** quote.minorUnit)}</span>
                  </label>
                ))}
              </fieldset>
            ))}
            {quote && (
              <form onSubmit={fazerPedido}>
                <fieldset disabled={Boolean(progress)} className="space-y-2 border-t border-[#c8c3b7] pt-3">
                  <legend className={subtitle}>Pagamento</legend>
                  {!quote.paymentMethods.length && <p>Nenhum meio de pagamento disponível para este pedido.</p>}
                  {quote.paymentMethods.map((method) => (
                    <label key={method.id} className="flex min-h-11 cursor-pointer items-center gap-3">
                      <input
                        name="pagamento"
                        className={radio}
                        type="radio"
                        checked={payment === method.id}
                        onChange={() => setPayment(method.id)}
                      />
                      {method.name}
                    </label>
                  ))}
                  {!quote.review && quote.paymentMethods.length > 0 && <p>Confirme a entrega para continuar.</p>}
                  <button type="submit" disabled={!quote.review || !payment} className={primary + " mt-3"}>Fazer pedido</button>
                </fieldset>
              </form>
            )}
          </div>
          <CheckoutSummary cart={cart} quote={quote} />
        </div>
      )}
      {!pending && <Link href="/sacola" className={action + " mt-6"}>Voltar à sacola</Link>}
    </div>
  );
}

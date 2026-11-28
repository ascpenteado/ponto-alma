import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { lookupCheckoutReceipt } from "@/commerce/checkout-server";
import { cartSession } from "@/commerce/session";
import { SiteFooter, SiteHeader } from "@/ui/site-chrome";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Confirmação de pedido | Ponto e Alma Galeria",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

const orderStatuses: Record<string, string> = {
  pending: "Aguardando pagamento",
  "on-hold": "Aguardando pagamento",
  processing: "Em processamento",
  completed: "Concluído",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
  failed: "Pagamento recusado",
};

export default async function ConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ recibo?: string | string[] }>;
}) {
  const [{ recibo }, cookieStore] = await Promise.all([searchParams, cookies()]);
  const order = await lookupCheckoutReceipt(recibo, cartSession(cookieStore));
  const headline = order.state === "accepted" ? "Pedido recebido"
    : order.state === "processing" ? "Pedido em processamento" : "Confirmação indisponível";

  return (
    <>
      <SiteHeader />
      <main className="min-h-[65vh] px-[clamp(1.1rem,6vw,6rem)] pt-12 pb-20 md:pt-20">
        <div className="mx-auto max-w-[80rem]">
          <h1 className="mb-6 font-[family-name:var(--font-display)] text-[clamp(3rem,7vw,6rem)] leading-[.94] tracking-[-.055em]">
            {headline}
          </h1>
          {order.state === "accepted" ? (
            <dl className="max-w-md space-y-3 border border-[#c8c3b7] bg-[#ece6da] p-5 sm:p-6">
              <div className="flex justify-between gap-3">
                <dt>Número do pedido</dt>
                <dd className="font-semibold">{order.number}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-[#c8c3b7] pt-3">
                <dt>Situação</dt>
                <dd className="text-right font-semibold">
                  {Object.hasOwn(orderStatuses, order.status) ? orderStatuses[order.status] : "Situação em atualização"}
                </dd>
              </div>
            </dl>
          ) : (
            <p>
              {order.state === "processing" || order.state === "unavailable"
                ? "Consulte esta página novamente em instantes."
                : "Abra a confirmação no navegador usado para fazer o pedido."}
            </p>
          )}
          <Link
            href="/loja"
            className="mt-6 inline-flex min-h-11 items-center font-semibold text-gallery-terracotta underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-gallery-terracotta"
          >
            Voltar à loja
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

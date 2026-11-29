"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { CatalogVariant, StoreVariantDetails } from "@/catalog/query";
import { fetchCart } from "@/commerce/cart-client";
import styles from "./product.module.css";

type VariantOption = CatalogVariant & { canonical: StoreVariantDetails | null };
type Props = { workName: string; variants: VariantOption[]; whatsappNumber: string };

function labelFor(variant: VariantOption): string {
  const format = Object.entries(variant.attributes).map(([name, value]) => name.replace(/^pa_/, "") + ": " + value).join(", ");
  if (variant.commercialMode === "consulta") return format + " · Sob consulta";
  const canonical = variant.canonical;
  if (!canonical?.purchasable || !canonical.inStock || canonical.price === null) return format + " · Indisponível";
  return format + " · " + new Intl.NumberFormat("pt-BR", { style: "currency", currency: canonical.currency }).format(canonical.price);
}

export function VariantSelector({ workName, variants, whatsappNumber }: Props) {
  const [selectedId, setSelectedId] = useState(variants[0]?.id ?? 0);
  const [notice, setNotice] = useState<{ message: string; error: boolean; offerCart: boolean } | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const selected = variants.find((variant) => variant.id === selectedId) ?? variants[0];
  const canPurchase = selected?.commercialMode === "venda"
    && selected.canonical?.purchasable === true
    && selected.canonical.inStock
    && selected.canonical.price !== null;
  const format = Object.values(selected?.attributes ?? {}).join(", ");
  const phone = whatsappNumber.replace(/\D/g, "");
  const whatsappText = "Olá, gostaria de saber mais sobre a obra: " + workName + " — formato: " + format + ".";
  const whatsappHref = phone && selected?.commercialMode === "consulta"
    ? "https://wa.me/" + phone + "?text=" + encodeURIComponent(whatsappText)
    : null;

  if (!selected) return <p>Esta obra não tem formatos públicos disponíveis.</p>;
  const blocked = pending || Boolean(notice?.error && notice.offerCart);

  async function addToCart(variantId: number) {
    if (inFlight.current || blocked) return;
    inFlight.current = true;
    setPending(true);
    setNotice(null);
    const result = await fetchCart({ action: "add", variantId, quantity: 1 });
    const accepted = result.ok && result.cart.items.some((item) => item.id === variantId);
    setNotice({
      message: result.ok
        ? accepted ? "Formato adicionado ao carrinho." : "Não foi possível confirmar o formato no carrinho. Confira os itens."
        : result.message,
      error: !accepted,
      offerCart: result.ok || result.needsRefresh,
    });
    setPending(false);
    inFlight.current = false;
  }

  return (
    <section className={styles.selection} aria-label="Formatos disponíveis">
      <label htmlFor="work-variant">Formato</label>
      <select id="work-variant" value={selected.id} disabled={pending} onChange={(event) => {
        setSelectedId(Number(event.target.value));
        if (!notice?.error || !notice.offerCart) setNotice(null);
      }}>
        {variants.map((variant) => <option key={variant.id} value={variant.id}>{labelFor(variant)}</option>)}
      </select>
      {selected.commercialMode === "consulta" ? (
        whatsappHref ? (
          <a className={styles.whatsapp} href={whatsappHref} target="_blank" rel="noreferrer noopener">
            Consultar pelo WhatsApp
          </a>
        ) : (
          <p className={styles.unavailable} role="status">Consulta por WhatsApp indisponível. O número da galeria ainda não foi configurado.</p>
        )
      ) : canPurchase ? (
        <>
          <p className={styles.purchaseState} role="status">Disponível para compra · {labelFor(selected).split(" · ").at(-1)}</p>
          <button
            className={styles.purchase + " aria-disabled:cursor-not-allowed aria-disabled:opacity-60"}
            type="button"
            aria-disabled={blocked}
            onClick={() => void addToCart(selected.id)}
          >
            Adicionar ao carrinho
          </button>
        </>
      ) : (
        <p className={styles.unavailable} role="status">Este formato está indisponível para compra no momento.</p>
      )}
      <p className="empty:sr-only" role="status">{pending ? "Adicionando ao carrinho…" : notice?.error ? "" : notice?.message}</p>
      {notice?.error && <p className={styles.unavailable} role="alert">{notice.message}</p>}
      {notice?.offerCart && (
        <Link className="font-semibold text-gallery-terracotta underline underline-offset-4" href="/sacola">
          Ver carrinho
        </Link>
      )}
    </section>
  );
}

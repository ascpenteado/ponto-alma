import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/ui/site-chrome";
import { CartView } from "./cart-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Carrinho | Ponto e Alma Galeria" };

export default function CartPage() {
  return (
    <>
      <SiteHeader current="cart" />
      <main className="min-h-[65vh] px-[clamp(1.1rem,6vw,6rem)] pt-12 pb-20 md:pt-20">
        <CartView />
      </main>
      <SiteFooter />
    </>
  );
}

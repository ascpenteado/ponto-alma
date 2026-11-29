import Image from "next/image";
import Link from "next/link";
import styles from "./site-chrome.module.css";

type SiteHeaderProps = {
  current?: "home" | "store" | "gallery" | "cart";
};

export function SiteHeader({ current }: SiteHeaderProps) {
  return (
    <header className={styles.header + " bg-gallery-paper text-gallery-ink"}>
      <Link className={styles.wordmark} href="/" aria-label="Ponto e Alma, início">
        <Image
          src="/brand/ponto-e-alma.png"
          width={2959}
          height={1391}
          unoptimized
          alt=""
        />
      </Link>
      <nav aria-label="Navegação principal">
        <Link href="/loja" aria-current={current === "store" ? "page" : undefined}>
          Loja
        </Link>
        <Link href="/quem-somos" aria-current={current === "gallery" ? "page" : undefined}>
          A galeria
        </Link>
        <Link href="/sacola" aria-current={current === "cart" ? "page" : undefined}>
          Carrinho
        </Link>
      </nav>
    </header>
  );
}

const footerLinks = [
  { href: "/quem-somos", label: "Quem somos" },
  { href: "/contato", label: "Contato" },
  { href: "/trocas-e-devolucoes", label: "Trocas e devoluções" },
  { href: "/politica-de-privacidade", label: "Privacidade" },
];

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <Link className={styles.footerBrand} href="/">
        Ponto e Alma Galeria
      </Link>
      <nav aria-label="Informações da galeria">
        {footerLinks.map((item) => (
          <Link key={item.href} href={item.href}>
            {item.label}
          </Link>
        ))}
      </nav>
    </footer>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { getInstitutionalPage } from "@/content/institutional-pages";
import styles from "./page.module.css";

export default async function InstitutionalPage({
  params,
}: {
  params: Promise<{ pagina: string }>;
}) {
  const { pagina } = await params;
  const page = await getInstitutionalPage(pagina);

  if (!page) {
    notFound();
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.wordmark} href="/">
          Ponto e Alma
        </Link>
        <nav aria-label="Navegação principal">
          <Link href="/loja">Loja</Link>
          <Link
            href="/quem-somos"
            aria-current={pagina === "quem-somos" ? "page" : undefined}
          >
            A galeria
          </Link>
        </nav>
      </header>
      <article className={styles.article}>
        <p className={styles.eyebrow}>Ponto e Alma Galeria</p>
        <h1>{page.title}</h1>
        <div
          className={styles.content}
          dangerouslySetInnerHTML={{ __html: page.html }}
        />
      </article>
    </main>
  );
}

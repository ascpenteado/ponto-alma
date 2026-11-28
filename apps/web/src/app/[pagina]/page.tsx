import Link from "next/link";
import { notFound } from "next/navigation";
import { getInstitutionalPage } from "@/content/institutional-pages";
import { SiteFooter, SiteHeader } from "@/ui/site-chrome";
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
    <>
      <SiteHeader current="gallery" />
      <main className={styles.page}>
        <article className={styles.article}>
          <p className={styles.eyebrow}>Ponto e Alma Galeria</p>
          <h1>{page.title}</h1>
          <div
            className={styles.content}
            dangerouslySetInnerHTML={{ __html: page.html }}
          />
        </article>
      </main>
      <SiteFooter />
    </>
  );
}

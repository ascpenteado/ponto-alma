import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getInstitutionalPage } from "@/content/institutional-pages";
import { publicUrl } from "@/routing/public-url";
import { SiteFooter, SiteHeader } from "@/ui/site-chrome";
import styles from "./page.module.css";

export async function generateMetadata({ params }: { params: Promise<{ pagina: string }> }): Promise<Metadata> {
  const { pagina } = await params;
  return { alternates: { canonical: publicUrl("/" + encodeURIComponent(pagina)) } };
}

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

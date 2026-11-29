import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicVariantsForWork, getPublicWorkBySlug } from "@/catalog/query";
import { publicUrl } from "@/routing/public-url";
import { SiteFooter, SiteHeader } from "@/ui/site-chrome";
import { VariantSelector } from "./variant-selector";
import styles from "./product.module.css";

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { alternates: { canonical: publicUrl("/loja/" + encodeURIComponent(slug)) } };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const work = await getPublicWorkBySlug(slug);

  if (!work) {
    notFound();
  }

  const canonicalVariants = await getPublicVariantsForWork(work.id);
  const variants = work.variants.map((variant) => ({
    ...variant,
    canonical: canonicalVariants.get(variant.id) ?? null,
  }));
  const whatsappNumber = (process.env.WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
  const image = work.images[0];

  return (
    <>
      <SiteHeader current="store" />
      <main className={styles.page}>
        <p className={styles.breadcrumb}>
          <Link href="/loja">Loja</Link> / {work.categories[0]?.name ?? "Obra"}
        </p>
        <article className={styles.product}>
          <div className={styles.imageFrame}>
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={image.src}
                srcSet={image.srcset}
                sizes="(max-width: 720px) 92vw, 55vw"
                alt={image.alt || work.name}
              />
            ) : (
              <div
                className={styles.imageFallback}
                role="img"
                aria-label={"Imagem indisponível para " + work.name}
              >
                Ponto e Alma
              </div>
            )}
          </div>
          <div className={styles.details}>
            <p className={styles.eyebrow}>
              {work.categories.map((category) => category.name).join(" · ")}
            </p>
            <h1>{work.name}</h1>
            {work.author && <p className={styles.author}>Por {work.author}</p>}
            <p className={styles.description}>
              {plainText(work.description || work.shortDescription)}
            </p>
            <VariantSelector
              workName={work.name}
              variants={variants}
              whatsappNumber={whatsappNumber}
            />
          </div>
        </article>
        <Link className={styles.back} href="/loja">← Voltar à loja</Link>
      </main>
      <SiteFooter />
    </>
  );
}

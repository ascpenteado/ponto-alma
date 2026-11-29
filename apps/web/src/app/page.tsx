import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getEditorialHome } from "@/editorial/home";
import { EditorialMotion } from "@/editorial/motion";
import { publicUrl } from "@/routing/public-url";
import { SiteFooter, SiteHeader } from "@/ui/site-chrome";
import styles from "./home.module.css";

export const metadata: Metadata = { alternates: { canonical: publicUrl("/") } };

export default async function HomePage() {
  await connection();
  const home = await getEditorialHome();
  const featured = home.featuredWork;
  const title = featured?.name ?? "Ponto e Alma Galeria";
  const intro = home.intro || "Obras selecionadas em fotografia e caricatura.";

  return (
    <EditorialMotion>
      <SiteHeader current="home" />
      <main className={styles.main}>
        <section
          className={featured ? styles.hero : styles.heroCompact}
          aria-labelledby="home-title"
          data-editorial-motion
        >
          <div className={styles.editorial}>
            <p className={styles.eyebrow}>Galeria de fotografia e caricatura</p>
            <h1 id="home-title">{title}</h1>
            <p className={styles.intro}>{intro}</p>
            <Link className={styles.storeLink} href="/loja">
              Explorar obras
            </Link>
            {featured && (
              <Link
                className={styles.featuredLink}
                href={"/loja/" + encodeURIComponent(featured.slug)}
              >
                Ver obra em destaque <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
          {featured && (
            <figure className={styles.artwork}>
              {featured.images[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={featured.images[0].src}
                  srcSet={featured.images[0].srcset}
                  sizes="(max-width: 720px) 92vw, 54vw"
                  alt={featured.images[0].alt || featured.name}
                  fetchPriority="high"
                />
              ) : (
                <div
                  className={styles.artworkFallback}
                  role="img"
                  aria-label="Imagem da obra em destaque indisponível"
                >
                  Ponto e Alma
                </div>
              )}
              <figcaption className={styles.caption}>
                <span>{featured.name}</span>
                {featured.author && <span>{featured.author}</span>}
              </figcaption>
            </figure>
          )}
        </section>

        {home.highlightWorks.length > 0 && (
          <section className={styles.highlights} aria-labelledby="highlights-title" data-editorial-motion>
            <div className={styles.sectionHeading}>
              <p className={styles.eyebrow}>Seleção da galeria</p>
              <h2 id="highlights-title">Em destaque</h2>
            </div>
            <ul className={styles.grid}>
              {home.highlightWorks.map((work) => (
                <li key={work.id}>
                  <Link
                    className={styles.card}
                    href={"/loja/" + encodeURIComponent(work.slug)}
                  >
                    <span className={styles.cardArtwork}>
                      {work.images[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={work.images[0].src}
                          srcSet={work.images[0].srcset}
                          sizes="(max-width: 700px) 46vw, 30vw"
                          alt={work.images[0].alt || work.name}
                          loading="lazy"
                        />
                      ) : (
                        <span className={styles.artworkFallback} aria-hidden="true">
                          Ponto e Alma
                        </span>
                      )}
                    </span>
                    <span className={styles.cardTitle}>{work.name}</span>
                    {work.author && (
                      <span className={styles.cardAuthor}>{work.author}</span>
                    )}
                    <span className={styles.cardAction}>
                      Ver obra <span aria-hidden="true">↗</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <SiteFooter />
    </EditorialMotion>
  );
}

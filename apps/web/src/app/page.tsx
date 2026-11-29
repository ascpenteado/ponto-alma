import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getEditorialHome } from "@/editorial/home";
import { EditorialMotion } from "@/editorial/motion";
import { publicUrl } from "@/routing/public-url";
import { SiteFooter, SiteHeader } from "@/ui/site-chrome";
import styles from "./home.module.css";

export const metadata: Metadata = { alternates: { canonical: publicUrl("/") } };

const artworkUrl = (slug: string) => "/loja/" + encodeURIComponent(slug);

export default async function HomePage() {
  await connection();
  const home = await getEditorialHome();
  const featured = home.featuredWork;
  const cover = featured?.images[0];
  const title = home.heading || featured?.name || "Ponto e Alma Galeria";

  return (
    <EditorialMotion>
      <SiteHeader current="home" />
      <main className={styles.main}>
        <section className={styles.hero} aria-labelledby="home-title">
          <div className={cover ? styles.heroInner : styles.heroCompact} data-editorial-motion>
            <div className={styles.editorial}>
              <h1 id="home-title">{title}</h1>
              {home.intro && <p className={styles.intro}>{home.intro}</p>}
              <Link className={styles.storeLink} href="/loja">Explorar obras</Link>
            </div>
            {featured && cover && (
              <figure className={styles.artwork}>
                <Link href={artworkUrl(featured.slug)} className={styles.heroWork} aria-label={"Ver obra: " + featured.name}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cover.src}
                    srcSet={cover.srcset}
                    sizes="(max-width: 820px) 93vw, 57vw"
                    alt={cover.alt || featured.name}
                    fetchPriority="high"
                  />
                </Link>
                <figcaption className={styles.caption}>
                  <span>{featured.name}</span>
                  {featured.author && <span>{featured.author}</span>}
                </figcaption>
              </figure>
            )}
          </div>
        </section>

        {home.highlightWorks.length > 0 && (
          <section className={styles.highlights} aria-labelledby="highlights-title">
            <div className={styles.gallery} data-editorial-motion>
              <header className={styles.sectionHeading}>
                <h2 id="highlights-title">Em destaque</h2>
                <span className={styles.sectionRule} aria-hidden="true" />
              </header>
              <ul className={styles.grid}>
                {home.highlightWorks.map((work) => {
                  const image = work.images[0];

                  return (
                    <li key={work.id}>
                      <Link className={styles.card} href={artworkUrl(work.slug)}>
                        {image && (
                          <span className={styles.cardArtwork}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={image.src}
                              srcSet={image.srcset}
                              sizes="(max-width: 640px) 43vw, (max-width: 1024px) 42vw, 24vw"
                              alt=""
                              loading="lazy"
                            />
                          </span>
                        )}
                        <span className={styles.cardTitle}>{work.name}</span>
                        {work.author && <span className={styles.cardAuthor}>{work.author}</span>}
                        <span className={styles.cardCategory}>{work.categories[0]?.name}</span>
                        <span className={styles.arrow} aria-hidden="true">↗</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </EditorialMotion>
  );
}

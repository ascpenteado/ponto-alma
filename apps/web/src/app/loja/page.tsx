import Link from "next/link";
import { filterCatalog, getPublicCatalog } from "@/catalog/query";
import styles from "./loja.module.css";

type SearchParams = { q?: string | string[]; categoria?: string | string[] };
type LojaProps = { searchParams: Promise<SearchParams> };

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export default async function LojaPage({ searchParams }: LojaProps) {
  const params = await searchParams;
  const title = first(params.q);
  const category = first(params.categoria);
  const catalog = await getPublicCatalog();
  const works = filterCatalog(catalog, { title, category });
  const categories = [...new Map(
    catalog.flatMap((work) => work.categories).map((item) => [item.slug, item]),
  ).values()];

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.wordmark} href="/">Ponto e Alma</Link>
        <nav aria-label="Navegação principal">
          <Link href="/loja" aria-current="page">Loja</Link>
          <Link href="/quem-somos">A galeria</Link>
        </nav>
      </header>

      <section className={styles.intro} aria-labelledby="loja-title">
        <p className={styles.eyebrow}>Acervo da galeria</p>
        <h1 id="loja-title">Obras para viver com arte.</h1>
        <p>Explore fotografias e caricaturas selecionadas pela Ponto e Alma.</p>
      </section>

      <form className={styles.filters} action="/loja" method="get" role="search">
        <label>
          <span>Buscar por título</span>
          <input type="search" name="q" defaultValue={title} placeholder="Ex.: Paisagem" autoComplete="off" />
        </label>
        <label>
          <span>Categoria</span>
          <select name="categoria" defaultValue={category}>
            <option value="">Todas as categorias</option>
            {categories.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <button type="submit">Buscar obras</button>
      </form>

      <section className={styles.results} aria-live="polite" aria-labelledby="results-title">
        <div className={styles.resultsHeading}>
          <h2 id="results-title">{title || category ? "Resultados da busca" : "Obras em exposição"}</h2>
          <p>{works.length} {works.length === 1 ? "obra" : "obras"}</p>
        </div>
        {works.length ? (
          <ul className={styles.grid}>
            {works.map((work) => (
              <li key={work.id}>
                <Link className={styles.card} href={"/loja/" + encodeURIComponent(work.slug)}>
                  <span className={styles.artwork}>
                    {work.images[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={work.images[0].src} alt={work.images[0].alt || work.name} loading="lazy" />
                    ) : <span className={styles.noImage} aria-hidden="true">Ponto e Alma</span>}
                  </span>
                  <span className={styles.cardTitle}>{work.name}</span>
                  {work.author && <span className={styles.author}>{work.author}</span>}
                  <span className={styles.cardAction}>Ver obra <span aria-hidden="true">↗</span></span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className={styles.empty}>
            <h3>Nenhuma obra encontrada</h3>
            <p>Tente outro título ou escolha uma categoria diferente.</p>
            <Link href="/loja">Ver todas as obras</Link>
          </div>
        )}
      </section>
    </main>
  );
}

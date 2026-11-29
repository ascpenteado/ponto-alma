import { expect, test } from "vitest";
import { filterCatalog, getPublicCatalog, type CatalogWork } from "../../src/catalog/query";

test("[WEB-01] catálogo consulta somente os IDs editoriais quando a home informa obras", async () => {
  const previousUrl = process.env.WORDPRESS_INTERNAL_URL;
  process.env.WORDPRESS_INTERNAL_URL = "http://wordpress";
  const requests: URL[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    return new Response(JSON.stringify([]), { headers: { "X-WP-TotalPages": "1" } });
  };
  try {
    await getPublicCatalog({ includeIds: [19, 23] }, fetcher);
    expect(requests).toHaveLength(1);
    expect(requests[0].searchParams.getAll("include[]")).toEqual(["19", "23"]);
    expect(requests[0].searchParams.get("catalog_visibility")).toBe("catalog");
  } finally {
    if (previousUrl === undefined) delete process.env.WORDPRESS_INTERNAL_URL;
    else process.env.WORDPRESS_INTERNAL_URL = previousUrl;
  }
});


const works: CatalogWork[] = [
  {
    id: 17,
    slug: "paisagem-do-mar",
    name: "Paisagem do Mar",
    description: "Descrição editorial.",
    shortDescription: "",
    images: [{ id: 23, src: "http://localhost:8081/wp-content/uploads/mar.jpg", alt: "Mar ao entardecer" }],
    categories: [{ id: 5, name: "Fotografias", slug: "fotografias" }],
    author: "Autoria cadastrada",
    variants: [{ id: 29, attributes: { pa_formato: "40 × 60 cm" }, commercialMode: "consulta" }],
  },
  {
    id: 18,
    slug: "dedo-de-deus",
    name: "Dedo de Deus",
    description: "",
    shortDescription: "",
    images: [],
    categories: [{ id: 6, name: "Caricaturas", slug: "caricaturas" }],
    author: "",
    variants: [{ id: 30, attributes: { pa_formato: "30 × 40 cm" }, commercialMode: "venda" }],
  },
];

test("[WEB-05] título normalizado encontra obras publicadas sem diferenciar acento ou caixa", () => {
  expect(filterCatalog(works, { title: "PAISÁGEM DO MAR" }).map(({ id }) => id)).toEqual([17]);
  expect(filterCatalog(works, { title: "PAISAGEM DO MAR" }).map(({ slug }) => slug)).toEqual(["paisagem-do-mar"]);
});

test("[WEB-05] categoria e título são filtros simultâneos", () => {
  expect(filterCatalog(works, { title: "de", category: "fotografias" }).map(({ id }) => id)).toEqual([]);
  expect(filterCatalog(works, { title: "paisagem", category: "fotografias" }).map(({ id }) => id)).toEqual([17]);
});

test("[WEB-05] busca sem correspondência informa lista vazia", () => {
  expect(filterCatalog(works, { title: "obra inexistente" })).toEqual([]);
  expect(filterCatalog(works, { category: "nao-publicada" })).toEqual([]);
});

test("[WEB-05] Store API pagina todo o catálogo e normaliza somente obras variáveis públicas", async () => {
  const previousUrl = process.env.WORDPRESS_INTERNAL_URL;
  process.env.WORDPRESS_INTERNAL_URL = "http://wordpress";
  const requests: URL[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    const product = (id: number, name: string) => ({
      id: String(id),
      type: "variable",
      slug: "obra-" + id,
      name,
      categories: [{ id: "5", name: "Fotografias", slug: "fotografias" }],
      images: [{ id: "23", src: "http://localhost:8081/mar.jpg", alt: "" }],
      extensions: { ponto_e_alma: { author: "Artista", variants: [{ id: "29", attributes: { pa_formato: "40 × 60 cm" }, commercial_mode: "consulta" }] } },
    });
    const products = url.searchParams.get("page") === "1"
      ? [product(17, "Paisagem &#8211; Mar"), { ...product(99, "Item protegido"), is_password_protected: true }, { ...product(98, "Produto simples"), type: "simple" }]
      : [product(18, "Dedo de Deus")];
    return new Response(JSON.stringify(products), { headers: { "X-WP-TotalPages": "2" } });
  };
  try {
    const catalog = await getPublicCatalog({}, fetcher);
    expect(requests.map((url) => url.searchParams.get("page"))).toEqual(["1", "2"]);
    expect(requests.every((url) => url.origin === "http://wordpress" && url.searchParams.get("catalog_visibility") === "catalog")).toBe(true);
    expect(catalog.map(({ id }) => id)).toEqual([17, 18]);
    expect(catalog[0]).toMatchObject({ id: 17, name: "Paisagem – Mar", author: "Artista", variants: [{ id: 29, attributes: { pa_formato: "40 × 60 cm" }, commercialMode: "consulta" }] });
    expect(catalog[0].images[0]).toMatchObject({ id: 23, src: "http://localhost:8081/mar.jpg" });
  } finally {
    if (previousUrl === undefined) delete process.env.WORDPRESS_INTERNAL_URL;
    else process.env.WORDPRESS_INTERNAL_URL = previousUrl;
  }
});

test("[WEB-01] catálogo consulta somente os IDs editoriais quando a home informa obras", async () => {
  const previousUrl = process.env.WORDPRESS_INTERNAL_URL;
  process.env.WORDPRESS_INTERNAL_URL = "http://wordpress";
  const requests: URL[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    return new Response(JSON.stringify([]), { headers: { "X-WP-TotalPages": "1" } });
  };
  try {
    await getPublicCatalog({ includeIds: [19, 23] }, fetcher);
    expect(requests).toHaveLength(1);
    expect(requests[0].searchParams.getAll("include[]")).toEqual(["19", "23"]);
    expect(requests[0].searchParams.get("catalog_visibility")).toBe("catalog");
  } finally {
    if (previousUrl === undefined) delete process.env.WORDPRESS_INTERNAL_URL;
    else process.env.WORDPRESS_INTERNAL_URL = previousUrl;
  }
});

export type CatalogCategory = { id: number; name: string; slug: string };

export type CatalogVariant = {
  id: number;
  attributes: Record<string, string>;
  commercialMode: "venda" | "consulta";
};

export type CatalogWork = {
  id: number;
  slug: string;
  name: string;
  description: string;
  shortDescription: string;
  images: Array<{ id: number; src: string; alt: string }>;
  categories: CatalogCategory[];
  author: string;
  variants: CatalogVariant[];
};

type StoreProduct = {
  id: number | string;
  type: string;
  slug: string;
  name: string;
  description?: string;
  short_description?: string;
  images?: Array<{ id: number | string; src: string; alt?: string }>;
  categories?: Array<{ id: number | string; name: string; slug: string }>;
  is_password_protected?: boolean;
  extensions?: {
    ponto_e_alma?: {
      author?: string;
      variants?: Array<{
        id: number | string;
        attributes?: Record<string, string>;
        commercial_mode: "venda" | "consulta";
      }>;
    };
  };
};

function wordpressUrl(): string {
  const configured = process.env.WORDPRESS_INTERNAL_URL;
  return configured ? configured.replace(/\/$/, "") : "http://wordpress";
}

function normalizeProduct(product: StoreProduct): CatalogWork | null {
  const editorial = product.extensions?.ponto_e_alma;
  const id = Number(product.id);
  if (product.type !== "variable" || !Number.isInteger(id) || !product.slug || !product.name
    || product.is_password_protected || !editorial?.variants?.length) return null;
  return {
    id,
    slug: String(product.slug),
    name: String(product.name),
    description: product.description ?? "",
    shortDescription: product.short_description ?? "",
    images: (product.images ?? []).map(({ id: imageId, src, alt }) => ({ id: Number(imageId), src: String(src), alt: alt ?? "" })),
    categories: (product.categories ?? []).map(({ id: categoryId, name, slug }) => ({ id: Number(categoryId), name: String(name), slug: String(slug) })),
    author: editorial.author ?? "",
    variants: editorial.variants.map(({ id: variantId, attributes, commercial_mode }) => ({
      id: Number(variantId),
      attributes: attributes ?? {},
      commercialMode: commercial_mode,
    })),
  };
}

function normalizeTitle(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

export function filterCatalog(
  works: CatalogWork[],
  options: { title?: string; category?: string } = {},
): CatalogWork[] {
  const title = normalizeTitle(options.title ?? "");
  const category = (options.category ?? "").trim();
  return works.filter((work) => {
    const matchesTitle = !title || normalizeTitle(work.name).includes(title);
    const matchesCategory = !category || work.categories.some((item) => item.slug === category || String(item.id) === category);
    return matchesTitle && matchesCategory;
  });
}

export async function getPublicCatalog(
  options: { title?: string; category?: string } = {},
  fetcher: typeof fetch = fetch,
): Promise<CatalogWork[]> {
  const all: CatalogWork[] = [];
  for (let page = 1; ; page += 1) {
    const url = new URL("/wp-json/wc/store/v1/products", wordpressUrl());
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));
    url.searchParams.set("catalog_visibility", "catalog");
    const response = await fetcher(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Public catalog request failed with HTTP " + response.status + ".");
    const products = await response.json() as StoreProduct[];
    all.push(...products.map(normalizeProduct).filter((work): work is CatalogWork => work !== null));
    const totalPages = Number(response.headers.get("X-WP-TotalPages") ?? "1");
    if (page >= (Number.isFinite(totalPages) ? totalPages : 1)) break;
  }
  return filterCatalog(all, options);
}

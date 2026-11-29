import { decodeHTML } from "entities";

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
  images: Array<{ id: number; src: string; alt: string; srcset?: string; sizes?: string }>;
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
  images?: Array<{ id: number | string; src: string; alt?: string; srcset?: string; sizes?: string }>;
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
    name: decodeHTML(product.name),
    description: product.description ?? "",
    shortDescription: product.short_description ?? "",
    images: (product.images ?? []).map(({ id: imageId, src, alt, srcset, sizes }) => ({ id: Number(imageId), src: String(src), alt: alt ?? "", srcset, sizes })).filter((image) => image.id > 0 && image.src),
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
  options: { title?: string; category?: string; includeIds?: number[] } = {},
  fetcher: typeof fetch = fetch,
): Promise<CatalogWork[]> {
  const all: CatalogWork[] = [];
  for (let page = 1; ; page += 1) {
    const url = new URL("/wp-json/wc/store/v1/products", wordpressUrl());
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));
    url.searchParams.set("catalog_visibility", "catalog");
    for (const id of options.includeIds ?? []) url.searchParams.append("include[]", String(id));
    const response = await fetcher(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Public catalog request failed with HTTP " + response.status + ".");
    const products = await response.json() as StoreProduct[];
    all.push(...products.map(normalizeProduct).filter((work): work is CatalogWork => work !== null));
    const totalPages = Number(response.headers.get("X-WP-TotalPages") ?? "1");
    if (page >= (Number.isFinite(totalPages) ? totalPages : 1)) break;
  }
  return filterCatalog(all, { title: options.title, category: options.category });
}


export type StoreVariantDetails = {
  id: number;
  parentId: number;
  price: number | null;
  currency: string;
  purchasable: boolean;
  inStock: boolean;
};

type StoreVariation = {
  id: number | string;
  parent: number | string;
  type: string;
  is_password_protected?: boolean;
  is_purchasable?: boolean;
  is_in_stock?: boolean;
  prices?: { price?: string; currency_code?: string; currency_minor_unit?: number };
};

function normalizeStoreVariation(product: StoreVariation, expectedParent: number): StoreVariantDetails | null {
  const id = Number(product.id);
  const parentId = Number(product.parent);
  if (!Number.isInteger(id) || id < 1 || parentId !== expectedParent || product.type !== "variation" || product.is_password_protected) return null;
  const priceValue = Number(product.prices?.price);
  const minorUnit = Number(product.prices?.currency_minor_unit ?? 2);
  return {
    id,
    parentId,
    price: Number.isFinite(priceValue) && priceValue > 0 ? priceValue / (10 ** minorUnit) : null,
    currency: product.prices?.currency_code ?? "BRL",
    purchasable: product.is_purchasable === true,
    inStock: product.is_in_stock === true,
  };
}

export async function getPublicWorkBySlug(slug: string, fetcher: typeof fetch = fetch): Promise<CatalogWork | null> {
  const url = new URL("/wp-json/wc/store/v1/products", wordpressUrl());
  url.searchParams.set("slug", slug);
  url.searchParams.set("per_page", "100");
  url.searchParams.set("catalog_visibility", "catalog");
  const response = await fetcher(url, { cache: "no-store" });
  if (!response.ok) throw new Error("Public work request failed with HTTP " + response.status + ".");
  const products = await response.json() as StoreProduct[];
  return products.map(normalizeProduct).find((work): work is CatalogWork => work !== null && work.slug === slug) ?? null;
}

export async function getPublicVariantsForWork(workId: number, fetcher: typeof fetch = fetch): Promise<Map<number, StoreVariantDetails>> {
  const variants = new Map<number, StoreVariantDetails>();
  for (let page = 1; ; page += 1) {
    const url = new URL("/wp-json/wc/store/v1/products", wordpressUrl());
    url.searchParams.set("type", "variation");
    url.searchParams.set("parent", String(workId));
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));
    const response = await fetcher(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Public variant request failed with HTTP " + response.status + ".");
    const products = await response.json() as StoreVariation[];
    for (const product of products) {
      const variant = normalizeStoreVariation(product, workId);
      if (variant) variants.set(variant.id, variant);
    }
    const totalPages = Number(response.headers.get("X-WP-TotalPages") ?? "1");
    if (page >= (Number.isFinite(totalPages) ? totalPages : 1)) break;
  }
  return variants;
}

export async function isPublicCartVariant(id: number): Promise<boolean> {
  const url = new URL("/wp-json/wc/store/v1/products/" + id, wordpressUrl());
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
  if (response.status === 404) return false;
  if (!response.ok) throw new Error("Public variant request failed with HTTP " + response.status + ".");

  const variant = await response.json() as StoreVariation;
  const parent = Number(variant.parent);
  if (variant.type !== "variation" || Number(variant.id) !== id
    || variant.is_password_protected || !Number.isSafeInteger(parent) || parent < 1) return false;

  const works = await getPublicCatalog({ includeIds: [parent] }, (resource, init) =>
    fetch(resource, { ...init, redirect: "error", signal: AbortSignal.timeout(10000) }),
  );
  return works.some((work) => work.id === parent && work.variants.some((option) => option.id === id));
}

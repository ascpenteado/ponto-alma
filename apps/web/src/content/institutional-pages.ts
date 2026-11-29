import sanitizeHtml from "sanitize-html";

export const institutionalSlugs: readonly string[] = [
  "quem-somos",
  "contato",
  "trocas-e-devolucoes",
  "politica-de-privacidade",
];

type WordPressPage = {
  slug: string;
  title: { rendered: string };
  content: { rendered: string; protected: boolean };
};

export type InstitutionalPage = {
  slug: string;
  title: string;
  html: string;
};

const editorialHtmlOptions: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "strong",
    "em",
    "b",
    "i",
    "ul",
    "ol",
    "li",
    "h2",
    "h3",
    "h4",
    "blockquote",
    "hr",
    "a",
    "figure",
    "figcaption",
    "img",
  ],
  allowedAttributes: {
    a: ["href"],
    img: ["src", "alt"],
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowProtocolRelative: false,
};

export function sanitizeEditorialHtml(source: string): string {
  return sanitizeHtml(source, editorialHtmlOptions);
}

export async function getInstitutionalPage(
  slug: string,
  fetcher: typeof fetch = fetch,
): Promise<InstitutionalPage | null> {
  if (!institutionalSlugs.includes(slug)) {
    return null;
  }

  const baseUrl = new URL(process.env.WORDPRESS_INTERNAL_URL ?? "http://wordpress").origin;
  const url = new URL("/wp-json/wp/v2/pages", baseUrl);
  url.searchParams.set("slug", slug);
  url.searchParams.set("status", "publish");
  url.searchParams.set("_fields", "slug,title,content");

  const response = await fetcher(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Institutional page request failed with HTTP " + response.status + ".");
  }

  const pages = (await response.json()) as WordPressPage[];
  const page = pages.find((item) => item.slug === slug);
  if (!page || page.content.protected) {
    return null;
  }

  return {
    slug: page.slug,
    title: page.title.rendered,
    html: sanitizeEditorialHtml(page.content.rendered),
  };
}

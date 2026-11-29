import { getPublicCatalog, type CatalogWork } from "../catalog/query";

type WordPressIndex = {
  page_on_front?: number | string;
  show_on_front?: "posts" | "page";
};

type WordPressPage = {
  content?: { protected?: boolean };
  meta?: {
    pa_home_heading?: string;
    pa_home_intro?: string;
    pa_home_featured_work_id?: number | string;
    pa_home_highlight_work_ids?: Array<number | string>;
  };
};

export type EditorialHome = {
  heading: string;
  intro: string;
  featuredWork: CatalogWork | null;
  highlightWorks: CatalogWork[];
};

const emptyHome: EditorialHome = {
  heading: "",
  intro: "",
  featuredWork: null,
  highlightWorks: [],
};

export async function getEditorialHome(fetcher: typeof fetch = fetch): Promise<EditorialHome> {
  const baseUrl = new URL(process.env.WORDPRESS_INTERNAL_URL ?? "http://wordpress").origin;
  const indexUrl = new URL("/wp-json/", baseUrl);
  indexUrl.searchParams.set("_fields", "page_on_front,show_on_front");
  const indexResponse = await fetcher(indexUrl, {
    cache: "force-cache",
    redirect: "manual",
    next: { revalidate: 300, tags: ["editorial-home"] },
  });

  if (!indexResponse.ok) {
    return emptyHome;
  }

  const index = (await indexResponse.json()) as WordPressIndex;
  const pageId = Number(index.page_on_front);
  if (index.show_on_front !== "page" || !Number.isInteger(pageId) || pageId < 1) {
    return emptyHome;
  }

  const pageUrl = new URL("/wp-json/wp/v2/pages/" + pageId, baseUrl);
  pageUrl.searchParams.set("_fields", "content,meta");
  const pageResponse = await fetcher(pageUrl, {
    cache: "force-cache",
    redirect: "manual",
    next: { revalidate: 300, tags: ["editorial-home"] },
  });

  if (!pageResponse.ok) {
    return emptyHome;
  }

  const page = (await pageResponse.json()) as WordPressPage;
  if (page.content?.protected) {
    return emptyHome;
  }

  const meta = page.meta ?? {};
  const featuredId = Number(meta.pa_home_featured_work_id);
  const highlightIds = Array.isArray(meta.pa_home_highlight_work_ids)
    ? [...new Set(meta.pa_home_highlight_work_ids
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0))]
    : [];
  const requestedIds = [...new Set([
    ...(Number.isInteger(featuredId) && featuredId > 0 ? [featuredId] : []),
    ...highlightIds,
  ])];
  const catalog = requestedIds.length > 0
    ? await getPublicCatalog({ includeIds: requestedIds })
    : [];
  const worksById = new Map(catalog.map((work) => [work.id, work]));

  return {
    heading: typeof meta.pa_home_heading === "string" ? meta.pa_home_heading.trim() : "",
    intro: typeof meta.pa_home_intro === "string" ? meta.pa_home_intro : "",
    featuredWork: worksById.get(featuredId) ?? null,
    highlightWorks: highlightIds
      .map((id) => worksById.get(id))
      .filter((work): work is CatalogWork => work !== undefined),
  };
}

import type { MetadataRoute } from "next";
import { getPublicCatalog } from "@/catalog/query";
import { getInstitutionalPage, institutionalSlugs } from "@/content/institutional-pages";
import { publicUrl } from "@/routing/public-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!publicUrl("/")) return [];

  const [works, pages] = await Promise.all([
    getPublicCatalog(),
    Promise.all(institutionalSlugs.map((slug) => getInstitutionalPage(slug))),
  ]);
  const paths = [
    "/",
    "/loja",
    ...works.map(({ slug }) => "/loja/" + encodeURIComponent(slug)),
    ...pages.flatMap((page) => page ? ["/" + page.slug] : []),
  ];
  return paths.flatMap((path) => {
    const url = publicUrl(path);
    return url ? [{ url }] : [];
  });
}

// Add approved paths from the reconciled Galax export before the authorized cutover.
const approvedLegacyRoutes: Readonly<Record<string, string>> = {};

const syntheticLegacyRoutes: Readonly<Record<string, string>> = {
  "/galax-fixture/catalogo/obra": "/loja/pa-t11-work",
  "/galax-fixture/a-galeria": "/quem-somos",
};

const pathSegment = /^(?:[a-z0-9._~-]|%[a-f0-9]{2})+$/i;

function isLocalPath(path: string) {
  if (path === "/") return true;
  if (!path.startsWith("/")) return false;

  return path.slice(1).split("/").every((segment) => {
    if (!pathSegment.test(segment) || /%2f|%5c/i.test(segment)) return false;
    const dots = segment.replace(/%2e/gi, ".");
    return dots !== "." && dots !== "..";
  });
}

export function legacyRedirects(useSyntheticRoutes: boolean) {
  const routes = useSyntheticRoutes ? syntheticLegacyRoutes : approvedLegacyRoutes;

  return Object.entries(routes).map(([source, destination]) => {
    if (source === "/" || !isLocalPath(source) || !isLocalPath(destination) || Object.hasOwn(routes, destination)) {
      throw new Error(`Invalid legacy redirect for ${source}`);
    }
    return { source, destination, statusCode: 301 };
  });
}

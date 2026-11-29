export function publicUrl(path: string): string | undefined {
  const origin = process.env.PUBLIC_SITE_URL;
  return origin ? new URL(path, origin).href : undefined;
}

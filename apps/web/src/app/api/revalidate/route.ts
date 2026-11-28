import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";

function hasValidToken(request: Request, expected: string): boolean {
  const authorization = request.headers.get("authorization") ?? "";
  const [scheme, supplied, extra] = authorization.split(" ");
  if (scheme !== "Bearer" || !supplied || extra) return false;
  const suppliedBuffer = Buffer.from(supplied);
  const expectedBuffer = Buffer.from(expected);

  return suppliedBuffer.length === expectedBuffer.length
    && timingSafeEqual(suppliedBuffer, expectedBuffer);
}

export async function POST(request: Request) {
  const token = process.env.EDITORIAL_REVALIDATE_TOKEN;
  if (!token) {
    return Response.json({ error: "Revalidation is not configured." }, { status: 503 });
  }

  if (!hasValidToken(request, token)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  revalidateTag("editorial-home", { expire: 0 });
  return Response.json({ revalidated: true }, { status: 200 });
}

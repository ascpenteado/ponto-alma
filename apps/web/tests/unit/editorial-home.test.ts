import { expect, test, vi } from "vitest";
import { getEditorialHome } from "../../src/editorial/home";

test("a home mantém o acesso à loja enquanto o WordPress local aguarda instalação", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, {
    status: 302,
    headers: { Location: "/wp-admin/install.php" },
  }));

  const home = await getEditorialHome(fetcher);

  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]?.[0]).toBeInstanceOf(URL);
  expect(fetcher.mock.calls[0]?.[1]?.redirect).toBe("manual");
  expect(home).toEqual({ heading: "", intro: "", featuredWork: null, highlightWorks: [] });
});

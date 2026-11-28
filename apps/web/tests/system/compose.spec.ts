import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

const root = resolve(process.cwd(), "../..");
const wordpressPort = process.env.WORDPRESS_PORT ?? "8081";
const composeProject = process.env.PONTO_ALMA_TEST_PROJECT ?? "ponto-alma-test-t5";
const fetchWithRetry = async (url: string) => {
  let lastError: unknown;
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      return await fetch(url);
    } catch (error) {
      lastError = error;
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 1000));
    }
  }
  throw lastError;
};
const compose = (...args: string[]) =>
  execFileSync("docker", ["compose", "--project-name", composeProject, ...args], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

test.beforeAll(() => {
  compose("down", "--remove-orphans");
  compose("up", "--detach", "--wait", "--wait-timeout", "240");
});

test.afterAll(() => {
  compose("down", "--remove-orphans");
});

test("[OPS-01] disponibiliza Next.js, WordPress e MySQL pela composição local", async () => {
  const running = compose("ps", "--services", "--status", "running")
    .trim()
    .split(/\r?\n/)
    .sort();
  expect(running).toEqual(["db", "web", "wordpress"]);

  const responses = await Promise.all([
    fetch("http://127.0.0.1:3000"),
    fetch(`http://127.0.0.1:${wordpressPort}/wp-json/`),
  ]);
  expect(responses.map((response) => response.status)).toEqual([200, 200]);
});

test("[T3] provisiona WooCommerce local com configurações e fixture sintética", async () => {
  compose(
    "run",
    "--rm",
    "--no-deps",
    "--entrypoint",
    "sh",
    "wp-cli",
    "/workspace/infra/wp-local/setup.sh",
  );

  const query = String.raw`$zones = WC_Shipping_Zones::get_zones();
$zone = null;
foreach ($zones as $candidate) {
  if ($candidate['zone_name'] === 'Brasil - Homologação Local') {
    $zone = $candidate;
    break;
  }
}
$methods = $zone['shipping_methods'] ?? [];
$method = $methods ? reset($methods) : null;
$shippingSettings = $method ? get_option('woocommerce_flat_rate_' . $method->instance_id . '_settings', []) : [];
$zoneCountries = array_map(static fn($location) => $location->code, $zone['zone_locations'] ?? []);
$route = [];
foreach (rest_get_server()->get_routes()['/wc/store/v1/checkout'] ?? [] as $handler) {
  if (isset($handler['methods']['POST'])) {
    $route = $handler['args'] ?? [];
    break;
  }
}
$productId = wc_get_product_id_by_sku('PA-LOCAL-FIXTURE-001');
echo wp_json_encode([
  'wordpress' => get_bloginfo('version'),
  'woocommerce' => WC()->version,
  'currency' => get_option('woocommerce_currency'),
  'guestCheckout' => get_option('woocommerce_enable_guest_checkout'),
  'bacsEnabled' => get_option('woocommerce_bacs_settings')['enabled'] ?? null,
  'zoneCountries' => $zoneCountries,
  'shippingMethod' => $method ? $method->id : null,
  'shippingEnabled' => $method ? $method->enabled : null,
  'shippingCost' => $shippingSettings['cost'] ?? null,
  'fixtureProduct' => $productId ? wc_get_product($productId)->get_name() : null,
  'expectedTotal' => array_key_exists('expected_total', $route),
]);`;
  const output = compose(
    "run",
    "--rm",
    "--no-deps",
    "--entrypoint",
    "wp",
    "wp-cli",
    "--allow-root",
    "eval",
    query,
  );
  const state = JSON.parse(output.trim().split(/\r?\n/).at(-1) ?? "{}");
  const restResponse = await fetchWithRetry(`http://127.0.0.1:${wordpressPort}/wp-json/`);
  expect(restResponse.status).toBe(200);
  const restIndex = await restResponse.json();
  expect(restIndex.name).toBe("Ponto e Alma - Homologação Local");

  const productResponse = await fetchWithRetry(
    `http://127.0.0.1:${wordpressPort}/wp-json/wc/store/v1/products/?search=${encodeURIComponent("Obra fixture sintética de homologação")}`,
  );
  expect(productResponse.status).toBe(200);
  const products = await productResponse.json();
  expect(products).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: "Obra fixture sintética de homologação",
        slug: "obra-fixture-sintetica-homologacao",
        prices: expect.objectContaining({ currency_code: "BRL" }),
      }),
    ]),
  );

  expect(state).toEqual({
    wordpress: "7.1.5",
    woocommerce: "11.3.1",
    currency: "BRL",
    guestCheckout: "yes",
    bacsEnabled: "yes",
    zoneCountries: ["BR"],
    shippingMethod: "flat_rate",
    shippingEnabled: "yes",
    shippingCost: "25.00",
    fixtureProduct: "Obra fixture sintética de homologação",
    expectedTotal: true,
  });
});
test("[MIG-01][MIG-02][MIG-03][MIG-05][MIG-06] importa o piloto sintético duas vezes sem duplicar IDs ou anexos", async () => {
  test.setTimeout(180_000);
  compose(
    "run",
    "--rm",
    "--no-deps",
    "--entrypoint",
    "sh",
    "wp-cli",
    "/workspace/infra/wp-local/setup.sh",
  );
  const fixtureCsv = resolve(root, "wp/ponto-alma/import/fixtures/catalog-synthetic-pilot.csv");
  const manifestDirectory = resolve(root, "apps/web/test-results/t5-manifest");
  const manifestPath = "/workspace/apps/web/test-results/t5-manifest/manifest.approved.json";
  const mediaRoot = "/workspace/wp/ponto-alma/import/fixtures/media";

  execFileSync("node", ["tools/galax-manifest/cli.mjs", fixtureCsv, manifestDirectory], {
    cwd: root,
    encoding: "utf8",
  });

  const importManifest = (path = manifestPath) =>
    compose(
      "run",
      "--rm",
      "--no-deps",
      "wp-cli",
      "--allow-root",
      "ponto-alma",
      "import",
      path,
      `--media-root=${mediaRoot}`,
    );
  const snapshot = () => {
    const query = String.raw`global $wpdb;
$workIds = get_posts([
  'post_type' => 'product',
  'post_status' => ['publish', 'draft'],
  'numberposts' => -1,
  'fields' => 'ids',
  'meta_key' => '_ponto_alma_source_work_key',
]);
$works = [];
foreach ($workIds as $workId) {
  $product = wc_get_product($workId);
  $variants = [];
  foreach ($product->get_children() as $variantId) {
    $variant = wc_get_product($variantId);
    $variants[] = [
      'key' => $variant->get_meta('_ponto_alma_source_variant_key'),
      'id' => $variantId,
      'sku' => $variant->get_sku(),
      'status' => get_post_status($variantId),
      'attributes' => $variant->get_attributes(),
      'price' => $variant->get_regular_price(),
    ];
  }
  $imageId = $product->get_image_id();
  $categoryNames = array_map(static fn($categoryId) => get_term($categoryId, 'product_cat')->slug, $product->get_category_ids());
  $works[] = [
    'key' => $product->get_meta('_ponto_alma_source_work_key'),
    'id' => $workId,
    'slug' => $product->get_slug(),
    'url' => get_permalink($workId),
    'status' => get_post_status($workId),
    'categories' => $categoryNames,
      'imageId' => (int) $imageId,
    'imageUrl' => $imageId ? wp_get_attachment_image_url($imageId, 'full') : null,
    'imageExists' => $imageId ? file_exists(get_attached_file($imageId)) : false,
    'variants' => $variants,
  ];
}
$mapTable = $wpdb->prefix . 'ponto_alma_migration_map';
$map = $wpdb->get_results("SELECT source_type, source_key, source_id, source_sku, source_url, target_id, target_url FROM {$mapTable} ORDER BY source_type, source_key", ARRAY_A);
$attachmentIds = get_posts([
  'post_type' => 'attachment',
  'post_status' => 'inherit',
  'numberposts' => -1,
  'fields' => 'ids',
  'meta_key' => '_ponto_alma_source_checksum',
]);
echo wp_json_encode(['works' => $works, 'map' => $map, 'attachmentCount' => count($attachmentIds)]);`;
    const output = compose(
      "run",
      "--rm",
      "--no-deps",
      "wp-cli",
      "--allow-root",
      "eval",
      query,
    );
    return JSON.parse(output.trim().split(/\r?\n/).at(-1) ?? "{}");
  };

  importManifest();
  const first = snapshot();
  const manifest = JSON.parse(readFileSync(resolve(manifestDirectory, "manifest.approved.json"), "utf8"));
  const unsafeMediaManifest = resolve(manifestDirectory, "manifest-unsafe-media.json");
  manifest.works[0].media.path = "../../../../etc/passwd";
  writeFileSync(unsafeMediaManifest, JSON.stringify(manifest));
  expect(() => importManifest("/workspace/apps/web/test-results/t5-manifest/manifest-unsafe-media.json"))
    .toThrow(/inside the authorized media root/);
  manifest.works[0].media.path = "synthetic-cover-a.png";
  manifest.works[0].media.checksum = "0".repeat(64);
  const mismatchedMediaManifest = resolve(manifestDirectory, "manifest-mismatched-media.json");
  writeFileSync(mismatchedMediaManifest, JSON.stringify(manifest));
  expect(() => importManifest("/workspace/apps/web/test-results/t5-manifest/manifest-mismatched-media.json"))
    .toThrow(/checksum does not match/);
  importManifest();
  const second = snapshot();

  expect(second).toEqual(first);
  expect(first.works).toHaveLength(2);
  expect(first.works).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        key: "work-synthetic-t5-a",
        slug: "obra-fixture-sintetica-t5-a",
        status: "publish",
        imageId: expect.any(Number),
        imageUrl: expect.stringContaining("/wp-content/uploads/"),
        imageExists: true,
        variants: expect.arrayContaining([
          expect.objectContaining({
            key: "variant-synthetic-t5-a-small",
            sku: "SYNTH-T5-001",
            price: "125.00",
            attributes: { formato: "20 × 30 cm" },
          }),
          expect.objectContaining({
            key: "variant-synthetic-t5-a-large",
            sku: "SYNTH-T5-002",
            price: "225.00",
            attributes: { formato: "40 × 60 cm" },
          }),
        ]),
      }),
      expect.objectContaining({
        key: "work-synthetic-t5-b",
        slug: "obra-fixture-sintetica-t5-b",
        status: "draft",
        imageId: 0,
        variants: [expect.objectContaining({ key: "variant-synthetic-t5-b-unique", sku: "SYNTH-T5-003" })],
      }),
    ]),
  );
  expect(first.map).toHaveLength(5);
  for (const key of [
    "work-synthetic-t5-a",
    "work-synthetic-t5-b",
    "variant-synthetic-t5-a-small",
    "variant-synthetic-t5-a-large",
    "variant-synthetic-t5-b-unique",
  ]) {
    expect(first.map).toEqual(expect.arrayContaining([expect.objectContaining({ source_key: key })]));
  }
  expect(first.map).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        source_type: "variant",
        source_key: "variant-synthetic-t5-a-small",
        source_id: "old-variant-synthetic-t5-a-small",
        source_sku: "SYNTH-T5-001",
        source_url: "https://legacy.example.test/t5-work-a-small",
        target_url: expect.stringContaining("/product/obra-fixture-sintetica-t5-a/"),
      }),
    ]),
  );
  const publicProductResponse = await fetchWithRetry(
    `http://127.0.0.1:${wordpressPort}/wp-json/wc/store/v1/products?slug=obra-fixture-sintetica-t5-a`,
  );
  expect(publicProductResponse.status).toBe(200);
  const publicProducts = await publicProductResponse.json();
  expect(publicProducts).toHaveLength(1);
  const imageUrl = publicProducts[0].images[0].src as string;
  expect(imageUrl).toContain("/wp-content/uploads/");
  const imageResponse = await fetchWithRetry(imageUrl);
  expect(imageResponse.status).toBe(200);
  expect(imageResponse.headers.get("content-type")).toContain("image/");
  expect(first.attachmentCount).toBe(1);
});

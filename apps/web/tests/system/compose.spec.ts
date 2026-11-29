import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

const root = resolve(process.cwd(), "../..");
const wordpressPort = process.env.WORDPRESS_PORT ?? "8081";
const composeProject = process.env.PONTO_ALMA_TEST_PROJECT ?? "ponto-alma-test-integration";
if (!/^ponto-alma-test-[a-z0-9-]+$/i.test(composeProject)) {
  throw new Error("PONTO_ALMA_TEST_PROJECT must use the isolated ponto-alma-test- prefix.");
}
const fetchWithRetry = async (url: string, init?: RequestInit) => {
  let lastError: unknown;
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      return await fetch(url, init);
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
    env: { ...process.env, PUBLIC_SITE_URL: "http://localhost:3000", PONTO_ALMA_TEST_LEGACY_FIXTURE: "1" },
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


test("[WEB-06][CART-06] expõe opções públicas de venda e consulta sem preços privados", async () => {
  const query = String.raw`$workIds = get_posts([
  'post_type' => 'product',
  'post_status' => ['publish', 'draft'],
  'numberposts' => -1,
  'fields' => 'ids',
  'meta_key' => '_ponto_alma_source_work_key',
]);
$works = [];
foreach ($workIds as $workId) {
  $product = wc_get_product($workId);
  $works[$product->get_meta('_ponto_alma_source_work_key')] = $product;
}
$mixed = $works['work-synthetic-t5-a'];
$consultation = $works['work-synthetic-t5-b'];
$reviewId = 0;
foreach ($mixed->get_children() as $variantId) {
  $variant = wc_get_product($variantId);
  if ($variant->get_sku() === 'SYNTH-T5-001') {
    $variant->update_meta_data('_ponto_alma_commercial_mode', 'consulta');
    $variant->update_meta_data('_ponto_alma_price_approved', 'no');
    $variant->set_regular_price('');
    $variant->set_price('');
    $variant->set_status('publish');
    $variant->save();
  }
  if ($variant->get_sku() === 'SYNTH-T5-002') {
    $variant->set_status('publish');
    $variant->save();
  }
}
$reviewId = wc_get_product_id_by_sku('SYNTH-T6-REVIEW');
$review = $reviewId ? wc_get_product($reviewId) : new WC_Product_Variation();
$review->set_parent_id($mixed->get_id());
$review->set_status('draft');
$review->set_attributes(['formato' => '50 × 70 cm']);
$review->set_sku('SYNTH-T6-REVIEW');
$review->update_meta_data('_ponto_alma_source_variant_key', 'variant-synthetic-t6-review');
$review->update_meta_data('_ponto_alma_commercial_mode', 'consulta');
$reviewId = $review->save();
foreach ($consultation->get_children() as $variantId) {
  $variant = wc_get_product($variantId);
  $variant->set_status('publish');
  $variant->update_meta_data('_ponto_alma_commercial_mode', 'consulta');
  $variant->update_meta_data('_ponto_alma_price_approved', 'no');
  $variant->set_regular_price('');
  $variant->set_price('');
  $variant->save();
}
$consultation->set_image_id($mixed->get_image_id());
$consultation->set_status('publish');
$consultation->save();
echo wp_json_encode(['mixed' => $mixed->get_slug(), 'consultation' => $consultation->get_slug(), 'reviewId' => $reviewId]);`;
  compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", query);

  const response = await fetchWithRetry(
    `http://127.0.0.1:${wordpressPort}/wp-json/wc/store/v1/products?slug=obra-fixture-sintetica-t5-a,obra-fixture-sintetica-t5-b`,
  );
  expect(response.status).toBe(200);
  const products = await response.json();
  expect(products).toHaveLength(2);
  const mixed = products.find((product: { slug: string }) => product.slug === "obra-fixture-sintetica-t5-a");
  const consultation = products.find((product: { slug: string }) => product.slug === "obra-fixture-sintetica-t5-b");
  expect(mixed.extensions.ponto_e_alma.author).toBe("Autoria sintética T5");
  expect(mixed.extensions.ponto_e_alma.variants).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ commercial_mode: "consulta", attributes: { formato: "20 × 30 cm" } }),
      expect.objectContaining({ commercial_mode: "venda", attributes: { formato: "40 × 60 cm" } }),
    ]),
  );
  expect(mixed.extensions.ponto_e_alma.variants).toHaveLength(2);
  expect(consultation.extensions.ponto_e_alma.variants).toEqual([
    expect.objectContaining({ commercial_mode: "consulta", attributes: { formato: "30 × 40 cm" } }),
  ]);
  for (const product of [mixed, consultation]) {
    for (const variant of product.extensions.ponto_e_alma.variants) {
      expect(Object.keys(variant).sort()).toEqual(["attributes", "commercial_mode", "id"]);
      expect(variant).not.toHaveProperty("price");
    }
  }
});


test("[CART-05] rejeita pela Store API variantes sob consulta e sem preço aprovado", async () => {
  const setup = String.raw`$workId = get_posts([
  'post_type' => 'product',
  'post_status' => 'publish',
  'numberposts' => 1,
  'fields' => 'ids',
  'meta_key' => '_ponto_alma_source_work_key',
  'meta_value' => 'work-synthetic-t5-a',
])[0];
$product = wc_get_product($workId);
$variants = [];
foreach ($product->get_children() as $variantId) {
  $variant = wc_get_product($variantId);
  if ($variant->get_sku() === 'SYNTH-T5-001') {
    $variant->update_meta_data('_ponto_alma_commercial_mode', 'consulta');
    $variant->update_meta_data('_ponto_alma_price_approved', 'no');
    $variant->set_regular_price('');
    $variant->set_price('');
  } else {
    $variant->update_meta_data('_ponto_alma_commercial_mode', 'venda');
    $variant->update_meta_data('_ponto_alma_price_approved', 'no');
  }
  $variant->set_status('publish');
  $variant->save();
  $variants[$variant->get_sku()] = ['id' => $variantId, 'attributes' => $variant->get_attributes()];
}
$reviewId = wc_get_product_id_by_sku('SYNTH-T6-REVIEW');
$review = wc_get_product($reviewId);
$review->set_status('publish');
$review->update_meta_data('_ponto_alma_commercial_mode', 'venda');
$review->update_meta_data('_ponto_alma_price_approved', 'yes');
$review->set_regular_price('50.00');
$review->set_price('50.00');
$review->set_manage_stock(true);
$review->set_stock_quantity(0);
$review->set_stock_status('outofstock');
$review->save();
$variants['SYNTH-T6-REVIEW'] = ['id' => $reviewId, 'attributes' => $review->get_attributes()];
$baselineId = wc_get_product_id_by_sku('PA-LOCAL-FIXTURE-001');
echo wp_json_encode(['productId' => $workId, 'baselineId' => $baselineId, 'variants' => $variants]);`;
  const setupOutput = compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", setup);
  const fixture = JSON.parse(setupOutput.trim().split(/\r?\n/).at(-1) ?? "{}");

  const initialResponse = await fetchWithRetry(`http://127.0.0.1:${wordpressPort}/wp-json/wc/store/v1/cart`);
  expect(initialResponse.status).toBe(200);
  const cartToken = initialResponse.headers.get("Cart-Token");
  expect(cartToken).toBeTruthy();
  const initialCart = await initialResponse.json();
  expect(initialCart.items).toEqual([]);

  const acceptedResponse = await fetchWithRetry(`http://127.0.0.1:${wordpressPort}/wp-json/wc/store/v1/cart/add-item`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Cart-Token": cartToken! },
    body: JSON.stringify({ id: fixture.baselineId, quantity: 1 }),
  });
  expect(acceptedResponse.status).toBe(201);
  const acceptedCart = await acceptedResponse.json();
  expect(acceptedCart.items).toHaveLength(1);
  expect(acceptedCart.items[0]).toMatchObject({ id: fixture.baselineId, quantity: 1, sku: "PA-LOCAL-FIXTURE-001" });

  for (const [sku, expectedCode] of [["SYNTH-T5-001", "woocommerce_rest_product_not_purchasable"], ["SYNTH-T5-002", "woocommerce_rest_product_not_purchasable"], ["SYNTH-T6-REVIEW", "woocommerce_rest_product_out_of_stock"]] as const) {
    const variant = fixture.variants[sku];
    const attributes = Object.entries(variant.attributes).map(([attribute, value]) => ({ attribute, value }));
    const response = await fetchWithRetry(`http://127.0.0.1:${wordpressPort}/wp-json/wc/store/v1/cart/add-item`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cart-Token": cartToken! },
      body: JSON.stringify({ id: fixture.productId, quantity: 1, variation: attributes }),
    });
    expect(response.status).toBe(400);
    const error = await response.json();
    expect(error.code).toBe(expectedCode);

    const cartResponse = await fetchWithRetry(`http://127.0.0.1:${wordpressPort}/wp-json/wc/store/v1/cart`, {
      headers: { "Cart-Token": cartToken! },
    });
    expect(cartResponse.status).toBe(200);
    const cart = await cartResponse.json();
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({ id: fixture.baselineId, quantity: 1, sku: "PA-LOCAL-FIXTURE-001" });
  }
});


test("[T8] editor publica abertura e destaques válidos no WordPress", async ({ page }) => {
  const query = String.raw`$editorId = username_exists('local-home-editor');
if (!$editorId) {
  $editorId = wp_insert_user([
    'user_login' => 'local-home-editor',
    'user_pass' => 'local-home-editor-password',
    'user_email' => 'home-editor@ponto-alma.example.test',
    'role' => 'editor',
  ]);
}
$page = get_page_by_path('home-editor-fixture-t8', OBJECT, 'page');
$pageId = $page ? $page->ID : wp_insert_post([
  'post_type' => 'page',
  'post_status' => 'publish',
  'post_title' => 'Home fixture T8',
  'post_name' => 'home-editor-fixture-t8',
  'post_content' => 'Conteúdo inicial da página da home.',
]);
wp_update_post(['ID' => $pageId, 'post_content' => 'Conteúdo inicial da página da home.']);
update_option('show_on_front', 'page');
update_option('page_on_front', $pageId);
$draftIds = get_posts([
  'post_type' => 'product',
  'post_status' => 'draft',
  'numberposts' => 1,
  'fields' => 'ids',
  'meta_key' => '_ponto_alma_t8_draft_fixture',
]);
$draftId = $draftIds ? $draftIds[0] : wp_insert_post([
  'post_type' => 'product',
  'post_status' => 'draft',
  'post_title' => 'Obra em revisão T8',
  'meta_input' => ['_ponto_alma_t8_draft_fixture' => 'yes'],
]);
$workAId = get_posts(['post_type' => 'product', 'post_status' => 'publish', 'numberposts' => 1, 'fields' => 'ids', 'meta_key' => '_ponto_alma_source_work_key', 'meta_value' => 'work-synthetic-t5-a'])[0] ?? 0;
$variationIds = get_posts(['post_type' => 'product_variation', 'post_status' => 'publish', 'numberposts' => 1, 'fields' => 'ids', 'post_parent' => $workAId]);
wp_set_current_user($editorId);
$expires = time() + HOUR_IN_SECONDS;
$token = WP_Session_Tokens::get_instance($editorId)->create($expires);
$cookie = wp_generate_auth_cookie($editorId, $expires, 'logged_in', $token);
$_COOKIE[LOGGED_IN_COOKIE] = $cookie;
echo wp_json_encode([
  'pageId' => (int) $pageId,
  'editorRole' => get_userdata($editorId)->roles,
  'cookieName' => LOGGED_IN_COOKIE,
  'cookie' => $cookie,
  'nonce' => wp_create_nonce('wp_rest'),
  'publishedIds' => [
    get_posts(['post_type' => 'product', 'post_status' => 'publish', 'numberposts' => 1, 'fields' => 'ids', 'meta_key' => '_ponto_alma_source_work_key', 'meta_value' => 'work-synthetic-t5-a'])[0] ?? 0,
    get_posts(['post_type' => 'product', 'post_status' => 'publish', 'numberposts' => 1, 'fields' => 'ids', 'meta_key' => '_ponto_alma_source_work_key', 'meta_value' => 'work-synthetic-t5-b'])[0] ?? 0,
  ],
  'draftId' => (int) $draftId,
  'nonWorkId' => (int) ($variationIds[0] ?? 0),
]);`;
  const output = compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", query);
  const fixture = JSON.parse(output.trim().split(/\r?\n/).at(-1) ?? "{}");
  expect(fixture.editorRole).toContain("editor");
  expect(fixture.publishedIds).toHaveLength(2);
  expect(fixture.publishedIds.every((id: number) => id > 0)).toBe(true);
  const headers = {
    "Content-Type": "application/json",
    Cookie: `${fixture.cookieName}=${fixture.cookie}`,
    "X-WP-Nonce": fixture.nonce,
  };
  const baseUrl = `http://127.0.0.1:${wordpressPort}/wp-json/wp/v2/pages/${fixture.pageId}`;
  const values = {
    pa_home_intro: "Uma galeria feita para aproximar pessoas e obras.",
    pa_home_featured_work_id: fixture.publishedIds[0],
    pa_home_highlight_work_ids: [fixture.publishedIds[1], fixture.publishedIds[0]],
  };
  const update = await fetchWithRetry(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ meta: values }),
  });
  const updated = await update.json();
  expect(update.status, JSON.stringify(updated)).toBe(200);
  expect(updated.meta).toMatchObject(values);

  const read = await fetchWithRetry(baseUrl);
  expect(read.status).toBe(200);
  const revision = await read.json();
  expect(revision.meta.pa_home_intro).toBe(values.pa_home_intro);
  expect(revision.meta.pa_home_featured_work_id).toBe(fixture.publishedIds[0]);
  expect(revision.meta.pa_home_highlight_work_ids).toEqual(values.pa_home_highlight_work_ids);

  for (const invalidMeta of [
    { pa_home_featured_work_id: fixture.draftId },
    { pa_home_highlight_work_ids: [fixture.nonWorkId] },
  ]) {
    const invalid = await fetchWithRetry(baseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ meta: invalidMeta }),
    });
    expect(invalid.status).toBe(400);
    const error = await invalid.json();
    expect(error.message).toContain("public and published WooCommerce work");
  }
  const unchangedResponse = await fetchWithRetry(baseUrl);
  const unchanged = await unchangedResponse.json();
  expect(unchanged.meta).toMatchObject(values);

  page.setDefaultTimeout(5000);
  await page.goto(`http://localhost:${wordpressPort}/wp-login.php`);
  await page.getByLabel("Username or Email Address").fill("local-home-editor");
  await page.locator("#user_pass").fill("local-home-editor-password");
  await page.getByRole("button", { name: "Log In" }).click();
  await page.goto(`http://localhost:${wordpressPort}/wp-admin/post.php?post=${fixture.pageId}&action=edit`);
  const patternDialog = page.getByRole("dialog", { name: "Choose a pattern" });
  if (await patternDialog.isVisible()) {
    await patternDialog.getByRole("button", { name: "Close" }).click();
  }
  const metaBoxesToggle = page.getByRole("button", { name: "Meta Boxes" });
  await expect(metaBoxesToggle).toBeVisible();
  if ((await metaBoxesToggle.getAttribute("aria-expanded")) !== "true") {
    await metaBoxesToggle.press("Enter");
  }
  await expect(page.locator("#ponto-alma-home-content")).toBeVisible();
  await expect(page.locator("#ponto-alma-home-intro")).toHaveValue(values.pa_home_intro);
  await expect(page.locator("#ponto-alma-home-featured option").filter({ hasText: `(#${fixture.publishedIds[0]})` })).toHaveCount(1);
  await page.locator("#ponto-alma-home-intro").fill("Texto atualizado pela editora no painel.");
  await page.locator("#ponto-alma-home-featured").selectOption(String(fixture.publishedIds[1]));
  await page.locator("#ponto-alma-home-highlights").fill(`${fixture.publishedIds[0]}\n${fixture.publishedIds[1]}`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => {
    const response = await fetchWithRetry(baseUrl);
    const revision = await response.json();
    return revision.meta;
  }).toMatchObject({
    pa_home_intro: "Texto atualizado pela editora no painel.",
    pa_home_featured_work_id: fixture.publishedIds[1],
    pa_home_highlight_work_ids: [fixture.publishedIds[0], fixture.publishedIds[1]],
  });
  const publicRevisionResponse = await fetchWithRetry(baseUrl);
  const publicRevision = await publicRevisionResponse.json();
  expect(publicRevision.meta).toMatchObject({
    pa_home_intro: "Texto atualizado pela editora no painel.",
    pa_home_featured_work_id: fixture.publishedIds[1],
    pa_home_highlight_work_ids: [fixture.publishedIds[0], fixture.publishedIds[1]],
  });
});

test("[WEB-05] loja combina busca, categoria, estado vazio e navegação por teclado", async ({ page }) => {
  const setup = String.raw`$photo = term_exists('Fotografias', 'product_cat');
if (!$photo) $photo = wp_insert_term('Fotografias', 'product_cat', ['slug' => 'fotografias']);
$photoId = (int) (is_array($photo) ? $photo['term_id'] : $photo);
$cartoon = term_exists('Caricaturas', 'product_cat');
if (!$cartoon) $cartoon = wp_insert_term('Caricaturas', 'product_cat', ['slug' => 'caricaturas']);
$cartoonId = (int) (is_array($cartoon) ? $cartoon['term_id'] : $cartoon);
foreach ([
  ['PA-T10-PHOTO', 'Paisagem do Mar fixture sintética', $photoId],
  ['PA-T10-CARTOON', 'Dedo de Deus fixture sintética', $cartoonId],
] as [$sku, $name, $categoryId]) {
  $productId = wc_get_product_id_by_sku($sku);
  $product = $productId ? wc_get_product($productId) : new WC_Product_Variable();
  $product->set_name($name);
  $product->set_slug(strtolower(str_replace(' ', '-', $sku)));
  $product->set_sku($sku);
  $product->set_status('publish');
  $product->set_catalog_visibility('visible');
  $product->set_category_ids([$categoryId]);
  $product->update_meta_data('_ponto_alma_author', 'Autoria sintética');
  $attribute = new WC_Product_Attribute();
  $attribute->set_name('Formato');
  $attribute->set_options(['40 x 60 cm']);
  $attribute->set_visible(true);
  $attribute->set_variation(true);
  $product->set_attributes([$attribute]);
  $product->save();
  $variant = null;
  foreach ($product->get_children() as $childId) {
    $child = wc_get_product($childId);
    if ($child && $child->get_sku() === $sku . '-VAR') { $variant = $child; break; }
  }
  if (!$variant) $variant = new WC_Product_Variation();
  $variant->set_parent_id($product->get_id());
  $variant->set_sku($sku . '-VAR');
  $variant->set_attributes(['formato' => '40 x 60 cm']);
  $variant->set_regular_price('100.00');
  $variant->set_price('100.00');
  $variant->set_status('publish');
  $variant->update_meta_data('_ponto_alma_commercial_mode', 'venda');
  $variant->update_meta_data('_ponto_alma_price_approved', 'yes');
  $variant->save();
  WC_Product_Variable::sync($product->get_id());
}
`;
  compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", setup);

  await page.goto("http://127.0.0.1:3000/loja");
  await expect(page.getByRole("heading", { name: "Obras em exposição" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Paisagem do Mar fixture sintética/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Dedo de Deus fixture sintética/ })).toBeVisible();

  const search = page.getByRole("searchbox", { name: "Buscar por título" });
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Carrinho", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();
  expect(await search.evaluate((element) => getComputedStyle(element).outlineWidth)).toBe("3px");
  await page.keyboard.type("PAISÁGEM do mar");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/q=PAIS%C3%81GEM/);
  await expect(page.getByRole("link", { name: /Paisagem do Mar fixture sintética/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Dedo de Deus fixture sintética/ })).toHaveCount(0);

  await page.getByRole("searchbox", { name: "Buscar por título" }).fill("fixture sintética");
  await page.getByLabel("Categoria").selectOption("fotografias");
  await page.getByRole("button", { name: "Buscar obras" }).click();
  await expect(page.getByRole("link", { name: /Paisagem do Mar fixture sintética/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Dedo de Deus fixture sintética/ })).toHaveCount(0);

  await page.getByRole("searchbox", { name: "Buscar por título" }).fill("título que não existe");
  await page.getByRole("button", { name: "Buscar obras" }).click();
  await expect(page.getByRole("heading", { name: "Nenhuma obra encontrada" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver todas as obras" })).toHaveAttribute("href", "/loja");
});

test("[WEB-06][CART-06] ficha mostra tuplas exatas, elegibilidade canônica e consulta WhatsApp", async ({ page }) => {
  const setup = String.raw`$photo = term_exists('Fotografias', 'product_cat');
$photoId = (int) (is_array($photo) ? $photo['term_id'] : $photo);
$productId = wc_get_product_id_by_sku('PA-T11-WORK');
$product = $productId ? wc_get_product($productId) : new WC_Product_Variable();
$product->set_name('Matriz de formatos fixture sintética');
$product->set_slug('pa-t11-work');
$product->set_sku('PA-T11-WORK');
$product->set_status('publish');
$product->set_catalog_visibility('visible');
$product->set_category_ids([$photoId]);
$product->set_description('<p>Descrição aprovada da fixture.</p>');
$product->update_meta_data('_ponto_alma_author', 'Autoria sintética da ficha');
$attribute = new WC_Product_Attribute();
$attribute->set_name('Formato');
$attribute->set_options(['40 x 60 cm', '60 x 80 cm', '80 x 120 cm']);
$attribute->set_visible(true);
$attribute->set_variation(true);
$product->set_attributes([$attribute]);
$product->save();
foreach ([
  ['PA-T11-SALE', '40 x 60 cm', 'venda', '120.00', 5],
  ['PA-T11-QUOTE', '60 x 80 cm', 'consulta', '', 0],
  ['PA-T11-OUT', '80 x 120 cm', 'venda', '90.00', 0],
] as [$sku, $format, $mode, $price, $stock]) {
  $variant = null;
  foreach ($product->get_children() as $childId) {
    $child = wc_get_product($childId);
    if ($child && $child->get_sku() === $sku) { $variant = $child; break; }
  }
  if (!$variant) $variant = new WC_Product_Variation();
  $variant->set_parent_id($product->get_id());
  $variant->set_sku($sku);
  $variant->set_attributes(['formato' => $format]);
  if ($price !== '') { $variant->set_regular_price($price); $variant->set_price($price); }
  else { $variant->set_regular_price(''); $variant->set_price(''); }
  $variant->set_manage_stock(true);
  $variant->set_stock_quantity($stock);
  $variant->set_stock_status($stock > 0 ? 'instock' : 'outofstock');
  $variant->set_status('publish');
  $variant->update_meta_data('_ponto_alma_commercial_mode', $mode);
  $variant->update_meta_data('_ponto_alma_price_approved', $mode === 'venda' ? 'yes' : 'no');
  $variant->save();
}
WC_Product_Variable::sync($product->get_id());
`;
  compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", setup);

  page.setDefaultTimeout(10_000);
  await page.goto("http://localhost:3000/loja/pa-t11-work");
  await expect(page.getByRole("heading", { name: "Matriz de formatos fixture sintética" })).toBeVisible();
  await expect(page.getByText("Por Autoria sintética da ficha")).toBeVisible();
  await expect(page.getByText("Descrição aprovada da fixture.")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  const options = await page.locator("#work-variant option").allTextContents();
  expect(options).toEqual([
    "formato: 40 x 60 cm · R$\u00a0120,00",
    "formato: 60 x 80 cm · Sob consulta",
    "formato: 80 x 120 cm · Indisponível",
  ]);
  await expect(page.getByRole("status").filter({ hasText: "Disponível para compra · R$\u00a0120,00" })).toBeVisible();

  const consultation = page.locator("#work-variant option").filter({ hasText: "Sob consulta" });
  await page.locator("#work-variant").selectOption(await consultation.getAttribute("value") ?? "");
  const whatsapp = page.getByRole("link", { name: "Consultar pelo WhatsApp" });
  await expect(whatsapp).toBeVisible();
  const href = await whatsapp.getAttribute("href");
  expect(href).toBeTruthy();
  const whatsappUrl = new URL(href!);
  expect(whatsappUrl.pathname).toBe("/5500000000000");
  expect(whatsappUrl.searchParams.get("text")).toBe(
    "Olá, gostaria de saber mais sobre a obra: Matriz de formatos fixture sintética — formato: 60 x 80 cm.",
  );

  const outOfStock = page.locator("#work-variant option").filter({ hasText: "Indisponível" });
  await page.locator("#work-variant").selectOption(await outOfStock.getAttribute("value") ?? "");
  await expect(page.getByRole("status").filter({ hasText: "Este formato está indisponível para compra" })).toBeVisible();
});

test("[MIG-07] publica quatro páginas institucionais, sanitiza HTML e oculta conteúdo protegido", async ({ page }) => {
  const slugs = ["quem-somos", "contato", "trocas-e-devolucoes", "politica-de-privacidade"];
  const setup = String.raw`foreach ([
  'quem-somos' => ['Quem somos · fixture aprovada', 'A galeria de teste apresenta obras selecionadas.'],
  'contato' => ['Contato · fixture aprovada', 'Fale com a equipe de teste da galeria.'],
  'trocas-e-devolucoes' => ['Trocas e devoluções · fixture aprovada', 'Consulte as condições de teste para trocas.'],
  'politica-de-privacidade' => ['Política de privacidade · fixture aprovada', 'Leia como a fixture de teste trata dados.'],
] as $slug => [$title, $paragraph]) {
  $existing = get_page_by_path($slug, OBJECT, 'page');
  $content = '<h2>Conteúdo aprovado</h2><p>' . esc_html($paragraph) . '</p><p><a href="https://galeria.example.test/' . esc_attr($slug) . '" onclick="window.__unsafe = true">Acessar referência da galeria</a></p><ul><li>Informação editorial preservada</li></ul><script>window.__unsafe = true</script><a href="javascript:alert(1)">Link bloqueado</a>';
  $post = [
    'post_type' => 'page',
    'post_status' => 'publish',
    'post_title' => $title,
    'post_name' => $slug,
    'post_content' => $content,
    'post_password' => '',
  ];
  if ($existing) { $post['ID'] = $existing->ID; wp_update_post($post); }
  else { wp_insert_post($post); }
}
`;
  compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", setup);
  try {
    for (const slug of slugs) {
      const response = await page.goto("http://localhost:3000/" + slug);
      expect(response?.status(), slug).toBe(200);
      await expect(page.getByRole("heading", { name: /fixture aprovada/ })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Conteúdo aprovado" })).toBeVisible();
      await expect(page.getByText(/galeria de teste|equipe de teste|condições de teste|fixture de teste/)).toBeVisible();
      await expect(page.getByRole("link", { name: "Acessar referência da galeria" })).toHaveAttribute(
        "href",
        "https://galeria.example.test/" + slug,
      );
      await expect(page.locator("li")).toContainText("Informação editorial preservada");
      await expect(page.locator("article script")).toHaveCount(0);
      await expect(page.locator("[onclick]")).toHaveCount(0);
      await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
      expect(await page.evaluate(() => (window as Window & { __unsafe?: boolean }).__unsafe)).toBeUndefined();
    }

    compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", String.raw`
$page = get_page_by_path('contato', OBJECT, 'page');
wp_update_post(['ID' => $page->ID, 'post_password' => 'fixture-secret']);
`);
    const protectedResponse = await page.goto("http://localhost:3000/contato");
    expect(protectedResponse?.status()).toBe(404);

    const missingResponse = await page.goto("http://localhost:3000/pagina-inexistente");
    expect(missingResponse?.status()).toBe(404);
  } finally {
    compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", String.raw`
$page = get_page_by_path('contato', OBJECT, 'page');
if ($page) wp_update_post(['ID' => $page->ID, 'post_password' => '']);
`);
  }
});

test("[WEB-01][WEB-02][WEB-03] home abre a obra selecionada, CTA e destaques na ordem editorial", async ({ page }) => {
  const setup = String.raw`$sourceId = get_posts([
  'post_type' => 'product',
  'post_status' => 'publish',
  'numberposts' => 1,
  'fields' => 'ids',
  'meta_key' => '_ponto_alma_source_work_key',
  'meta_value' => 'work-synthetic-t5-a',
])[0] ?? 0;
$imageId = get_post_thumbnail_id($sourceId);
$category = term_exists('Fotografias', 'product_cat');
$categoryId = (int) (is_array($category) ? $category['term_id'] : $category);
$works = [];
foreach ([
  ['PA-T13-FEATURED', 'Abertura da mostra fixture sintética'],
  ['PA-T13-HIGHLIGHT', 'Destaque da mostra fixture sintética'],
] as [$sku, $title]) {
  $productId = wc_get_product_id_by_sku($sku);
  $product = $productId ? wc_get_product($productId) : new WC_Product_Variable();
  $product->set_name($title);
  $product->set_slug(strtolower(str_replace(' ', '-', $sku)));
  $product->set_sku($sku);
  $product->set_status('publish');
  $product->set_catalog_visibility('visible');
  $product->set_category_ids([$categoryId]);
  $product->set_image_id($imageId);
  $product->update_meta_data('_ponto_alma_author', 'Autoria sintética');
  $attribute = new WC_Product_Attribute();
  $attribute->set_name('Formato');
  $attribute->set_options(['40 x 60 cm']);
  $attribute->set_visible(true);
  $attribute->set_variation(true);
  $product->set_attributes([$attribute]);
  $product->save();
  $variantSku = $sku . '-VAR';
  $variant = null;
  foreach ($product->get_children() as $childId) {
    $child = wc_get_product($childId);
    if ($child && $child->get_sku() === $variantSku) { $variant = $child; break; }
  }
  if (!$variant) $variant = new WC_Product_Variation();
  $variant->set_parent_id($product->get_id());
  $variant->set_sku($variantSku);
  $variant->set_attributes(['formato' => '40 x 60 cm']);
  $variant->set_regular_price('150.00');
  $variant->set_price('150.00');
  $variant->set_status('publish');
  $variant->update_meta_data('_ponto_alma_commercial_mode', 'venda');
  $variant->update_meta_data('_ponto_alma_price_approved', 'yes');
  $variant->save();
  WC_Product_Variable::sync($product->get_id());
  $works[] = (int) $product->get_id();
}
$page = get_page_by_path('home-editorial-fixture-t13', OBJECT, 'page');
$pageId = $page ? (int) $page->ID : (int) wp_insert_post([
  'post_type' => 'page',
  'post_status' => 'publish',
  'post_title' => 'Home editorial fixture T13',
  'post_name' => 'home-editorial-fixture-t13',
]);
update_option('show_on_front', 'page');
update_option('page_on_front', $pageId);
update_post_meta($pageId, 'pa_home_intro', 'Texto editorial da exposição de teste.');
update_post_meta($pageId, 'pa_home_featured_work_id', $works[0]);
update_post_meta($pageId, 'pa_home_highlight_work_ids', [$works[1], $works[0], $works[1]]);
ponto_alma_schedule_home_revalidation($pageId);
echo wp_json_encode(['pageId' => $pageId, 'works' => $works, 'imageId' => $imageId]);
`;
  const output = compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", setup);
  const fixture = JSON.parse(output.trim().split(/\r?\n/).at(-1) ?? "{}");
  expect(fixture.works).toHaveLength(2);
  expect(fixture.imageId).toBeGreaterThan(0);

  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto("http://localhost:3000/");
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await expect(page.getByRole("heading", { name: "Abertura da mostra fixture sintética" })).toBeVisible();
    await expect(page.getByText("Texto editorial da exposição de teste.")).toBeVisible();
    if (viewport.width >= 720) {
      const headingSize = await page.getByRole("heading", { level: 1 }).evaluate(
        (heading) => Number.parseFloat(getComputedStyle(heading).fontSize),
      );
      expect(headingSize).toBeGreaterThan(40);
    }

    const storeLink = page.getByRole("link", { name: "Explorar obras" });
    await expect(storeLink).toBeVisible();
    const storeBox = await storeLink.boundingBox();
    expect(storeBox).not.toBeNull();
    expect(storeBox!.y + storeBox!.height).toBeLessThanOrEqual(viewport.height);

    const heroImage = page.locator("main > section").first().getByRole("img", { name: "Abertura da mostra fixture sintética" });
    await expect(heroImage).toBeVisible();
    await expect.poll(() => heroImage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

    const sections = page.locator("main > section");
    await expect(sections.nth(1).getByRole("heading", { name: "Em destaque" })).toBeVisible();
    const highlightHrefs = await sections.nth(1).getByRole("link").evaluateAll((links) =>
      links.map((link) => link.getAttribute("href")),
    );
    expect(highlightHrefs).toEqual([
      "/loja/pa-t13-highlight",
      "/loja/pa-t13-featured",
    ]);
  }

  await page.locator("main > section").nth(1).getByRole("link").first().click();
  await expect(page).toHaveURL("http://localhost:3000/loja/pa-t13-highlight");
  await expect(page.getByRole("heading", { name: "Destaque da mostra fixture sintética" })).toBeVisible();
});


test("[WEB-04] publicação REST invalida a home sem reiniciar Next", async () => {
  const setup = String.raw`$page = get_page_by_path('home-editorial-fixture-t13', OBJECT, 'page');
if (!$page) throw new Exception('T13 home fixture is missing.');
$editor = get_user_by('login', 'local-home-editor');
if (!$editor) throw new Exception('T8 editor fixture is missing.');
$pageId = (int) $page->ID;
update_option('show_on_front', 'page');
update_option('page_on_front', $pageId);
update_post_meta($pageId, 'pa_home_intro', 'Texto cacheado antes da publicacao.');
$publishedId = wc_get_product_id_by_sku('PA-T13-FEATURED');
update_post_meta($pageId, 'pa_home_featured_work_id', (int) $publishedId);
ponto_alma_schedule_home_revalidation($pageId);
wp_set_current_user($editor->ID);
$expires = time() + HOUR_IN_SECONDS;
$session = WP_Session_Tokens::get_instance($editor->ID)->create($expires);
$cookie = wp_generate_auth_cookie($editor->ID, $expires, 'logged_in', $session);
$_COOKIE[LOGGED_IN_COOKIE] = $cookie;
echo wp_json_encode([
  'pageId' => $pageId,
  'cookieName' => LOGGED_IN_COOKIE,
  'cookie' => $cookie,
  'nonce' => wp_create_nonce('wp_rest'),
]);`;
  const output = compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", setup);
  const fixture = JSON.parse(output.trim().split(/\r?\n/).at(-1) ?? "{}");
  const homeUrl = "http://localhost:3000/";

  const unauthorized = await fetchWithRetry("http://localhost:3000/api/revalidate", {
    method: "POST",
  });
  expect(unauthorized.status).toBe(401);

  const warmed = await fetchWithRetry(homeUrl);
  expect(warmed.status).toBe(200);
  expect(await warmed.text()).toContain("Texto cacheado antes da publicacao.");

  compose(
    "run",
    "--rm",
    "--no-deps",
    "wp-cli",
    "--allow-root",
    "eval",
    String.raw`update_post_meta(${fixture.pageId}, 'pa_home_intro', 'Alteracao direta ainda nao publicada.');`,
  );
  const stillCached = await fetchWithRetry(homeUrl);
  expect(await stillCached.text()).toContain("Texto cacheado antes da publicacao.");

  const headers = {
    "Content-Type": "application/json",
    Cookie: `${fixture.cookieName}=${fixture.cookie}`,
    "X-WP-Nonce": fixture.nonce,
  };
  const updated = await fetchWithRetry(
    `http://127.0.0.1:${wordpressPort}/wp-json/wp/v2/pages/${fixture.pageId}`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ meta: {
        pa_home_heading: "Título editorial da galeria",
        pa_home_intro: "Texto publicado pela REST e revalidado.",
      } }),
    },
  );
  const revision = await updated.json();
  expect(updated.status, JSON.stringify(revision)).toBe(200);
  expect(revision.meta.pa_home_heading).toBe("Título editorial da galeria");
  expect(revision.meta.pa_home_intro).toBe("Texto publicado pela REST e revalidado.");

  await expect.poll(async () => {
    const response = await fetchWithRetry(homeUrl);
    return response.text();
  }).toContain("Texto publicado pela REST e revalidado.");
  const rendered = await fetchWithRetry(homeUrl);
  expect(await rendered.text()).toMatch(/<h1[^>]*>Título editorial da galeria<\/h1>/);
});


test("[WEB-07][WEB-08] home respeita movimento reduzido e mantém CTA utilizável", async ({ page }) => {
  await page.addInitScript(() => {
    const observer = new MutationObserver((changes) => {
      for (const change of changes) {
        const target = change.target as HTMLElement;
        if (target.matches?.("[data-editorial-motion]") && target.style.transform) {
          document.documentElement.dataset.gsapMotionStarted = "true";
        }
      }
    });
    observer.observe(document, { attributes: true, attributeFilter: ["style"], subtree: true });
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("http://localhost:3000/");

  const hero = page.locator("main > section").first();
  const title = page.getByRole("heading", { level: 1 });
  const storeLink = page.getByRole("link", { name: "Explorar obras" });
  await expect(title).toBeVisible();
  await expect(storeLink).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-gsap-motion-started", "true");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => hero.evaluate((element) => {
    const style = getComputedStyle(element);
    return style.opacity === "1" && style.transform === "none";
  })).toBe(true);
  await expect(title).toBeVisible();
  await expect(storeLink).toBeVisible();

  let focusedLabel = "";
  for (let tab = 0; tab < 12 && focusedLabel !== "Explorar obras"; tab += 1) {
    await page.keyboard.press("Tab");
    focusedLabel = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
  }
  expect(focusedLabel).toBe("Explorar obras");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("http://localhost:3000/loja");
  await expect(page.getByRole("heading", { name: "Obras para viver com arte." })).toBeVisible();

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("http://localhost:3000/");
  await expect(title).toBeVisible();
  await expect(storeLink).toBeVisible();
  await expect.poll(() => hero.evaluate((element) => {
    const style = getComputedStyle(element);
    return style.opacity === "1" && style.transform === "none";
  })).toBe(true);
  await storeLink.click();
  await expect(page).toHaveURL("http://localhost:3000/loja");
});

test("[CART-03] [CART-04] recupera a sacola após recarregar e isola sessões do navegador", async ({ browser }) => {
  const firstContext = await browser.newContext();
  const secondContext = await browser.newContext();

  try {
    const firstPage = await firstContext.newPage();
    const initial = await firstPage.goto("http://localhost:3000/api/sacola");
    expect(initial?.status()).toBe(200);
    expect(initial?.headers()["cache-control"]).toContain("no-store");
    expect(initial?.headers()["cart-token"]).toBeUndefined();
    const empty = await initial!.json();
    expect(empty.items).toEqual([]);
    expect(empty.shipping_address).toBeUndefined();
    expect(empty.billing_address).toBeUndefined();

    const sessionToken = (await firstContext.cookies()).find((cookie) => cookie.name === "ponto_alma_cart");
    expect(sessionToken).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
    expect(await firstPage.evaluate(() => document.cookie)).not.toContain("ponto_alma_cart");
    expect(JSON.stringify(empty)).not.toContain(sessionToken!.value);

    // Seed the Woo session directly here so this proof does not depend on the Next mutation API.
    const wpOrigin = `http://127.0.0.1:${wordpressPort}`;
    const products = await fetchWithRetry(wpOrigin + "/wp-json/wc/store/v1/products?sku=PA-LOCAL-FIXTURE-001");
    const [fixture] = await products.json();
    expect(fixture?.sku).toBe("PA-LOCAL-FIXTURE-001");
    const add = await fetchWithRetry(wpOrigin + "/wp-json/wc/store/v1/cart/add-item", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cart-Token": sessionToken!.value },
      body: JSON.stringify({ id: fixture.id, quantity: 1 }),
    });
    expect(add.status).toBe(201);

    const reload = await firstPage.reload();
    expect(reload?.headers()["cache-control"]).toContain("no-store");
    const restored = await reload!.json();
    expect(restored.items).toEqual([expect.objectContaining({ id: fixture.id, quantity: 1 })]);
    expect(restored.totals).toMatchObject({ currency: "BRL", minorUnit: 2, subtotal: "15000" });

    const secondPage = await secondContext.newPage();
    const isolated = await secondPage.goto("http://localhost:3000/api/sacola");
    expect(isolated?.status()).toBe(200);
    expect(isolated?.headers()["cache-control"]).toContain("no-store");
    expect((await isolated!.json()).items).toEqual([]);
    const secondToken = (await secondContext.cookies()).find((cookie) => cookie.name === "ponto_alma_cart");
    expect(secondToken?.value).toBeTruthy();
    expect(secondToken?.value).not.toBe(sessionToken!.value);
  } finally {
    await Promise.all([firstContext.close(), secondContext.close()]);
  }
});

test("[CART-01] [CART-02] [CART-07] a API aplica ações no Woo e preserva a última seleção em caso de rejeição", async ({ request }) => {
  const origin = "http://localhost:3000";
  const url = origin + "/api/sacola";
  const result = compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", String.raw`echo wp_json_encode([
    'simple' => wc_get_product_id_by_sku('PA-LOCAL-FIXTURE-001'),
    'sale' => wc_get_product_id_by_sku('PA-T11-SALE'),
    'quote' => wc_get_product_id_by_sku('PA-T11-QUOTE'),
    'outOfStock' => wc_get_product_id_by_sku('PA-T11-OUT'),
    'unapproved' => wc_get_product_id_by_sku('SYNTH-T5-002'),
  ]);`);
  const ids = JSON.parse(result.trim().split(/\r?\n/).at(-1) ?? "{}");
  expect(Object.values(ids)).toHaveLength(5);
  for (const id of Object.values(ids)) expect(id).toBeGreaterThan(0);

  const mutate = (data: object) => request.post(url, { headers: { Origin: origin }, data });

  const foreign = await request.post(url, {
    headers: { Origin: "http://localhost:8081" },
    data: { action: "add", variantId: ids.sale, quantity: 1 },
  });
  expect(foreign.status()).toBe(403);
  expect(foreign.headers()["cache-control"]).toContain("no-store");
  expect(foreign.headers()["set-cookie"]).toBeUndefined();
  const missingOrigin = await request.post(url, { data: { action: "add", variantId: ids.sale, quantity: 1 } });
  expect(missingOrigin.status()).toBe(403);

  const malformed = await request.post(url, {
    headers: { Origin: origin, "Content-Type": "application/json" },
    data: "{",
  });
  expect(malformed.status()).toBe(400);
  expect((await mutate({ action: "add", variantId: ids.sale, quantity: -1 })).status()).toBe(400);
  expect((await mutate({ action: "update", key: "", quantity: "2" })).status()).toBe(400);
  expect((await mutate({ action: "clear" })).status()).toBe(400);

  // The first purchase can initialise a Woo session, even if the visitor never opened /sacola.
  const add = await mutate({ action: "add", variantId: ids.sale, quantity: 1 });
  expect(add.status()).toBe(200);
  expect(add.headers()["cache-control"]).toContain("no-store");
  expect(add.headers()["cart-token"]).toBeUndefined();
  const added = await add.json();
  expect(added.items).toEqual([expect.objectContaining({
    id: ids.sale,
    sku: "PA-T11-SALE",
    quantity: 1,
    variation: [expect.objectContaining({ value: "40 x 60 cm" })],
    quantityLimits: { minimum: 1, maximum: 5, multipleOf: 1, editable: true },
    total: "12000",
  })]);
  expect(added.totals).toMatchObject({ subtotal: "12000", currency: "BRL", minorUnit: 2 });

  const key = added.items[0].key;
  const update = await mutate({ action: "update", key, quantity: 2 });
  expect(update.status()).toBe(200);
  const updated = await update.json();
  expect(updated.items).toEqual([expect.objectContaining({ key, id: ids.sale, quantity: 2, total: "24000" })]);
  expect(updated.totals.subtotal).toBe("24000");

  const rejectedUpdate = await mutate({ action: "update", key, quantity: 6 });
  expect(rejectedUpdate.status()).toBe(400);
  expect(await rejectedUpdate.json()).toEqual({
    message: expect.stringContaining("limites de quantidade"),
  });
  for (const [id, reason] of [
    [ids.quote, "disponível para compra"],
    [ids.simple, "disponível para compra"],
    [ids.unapproved, "disponível para compra"],
    [ids.outOfStock, "estoque"],
  ]) {
    const rejected = await mutate({ action: "add", variantId: id, quantity: 1 });
    expect(rejected.status()).toBe(400);
    expect(await rejected.json()).toEqual({ message: expect.stringContaining(reason) });
  }
  const persisted = await request.get(url);
  expect(await persisted.json()).toEqual(updated);

  const remove = await mutate({ action: "remove", key });
  expect(remove.status()).toBe(200);
  const removed = await remove.json();
  expect(removed.items).toEqual([]);
  expect(removed.totals).toMatchObject({ subtotal: "0", total: "0" });
});

test("[CART-01] [CART-02] [CART-03] [CART-04] [CART-07] [WEB-08] ficha e sacola operam por teclado com recarga e recusa visível", async ({ page, browser }) => {
  const origin = "http://localhost:3000";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/loja/pa-t11-work");
  const add = page.getByRole("button", { name: "Adicionar à sacola" });
  await page.getByLabel("Formato", { exact: true }).press("Tab");
  await expect(add).toBeFocused();
  await expect(add).toHaveCSS("outline-style", "solid");
  await add.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Formato adicionado à sacola." })).toBeVisible();
  await page.getByRole("link", { name: "Ver sacola" }).press("Enter");
  await expect(page).toHaveURL(origin + "/sacola");
  const header = page.getByRole("banner");
  const navigation = header.getByRole("navigation", { name: "Navegação principal" });
  await expect(navigation.getByRole("link", { name: "Sacola" })).toHaveAttribute("aria-current", "page");
  for (const name of ["Loja", "A galeria", "Sacola"]) {
    await expect(navigation.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(header.getByRole("link", { name: "Ponto e Alma, início" })).toBeVisible();
  expect(await header.getByRole("link").evaluateAll((links) => links.every((link) => {
    const { left, right } = link.getBoundingClientRect();
    return left >= 0 && right <= window.innerWidth;
  }))).toBe(true);

  const row = page.getByRole("listitem").filter({ hasText: "Matriz de formatos fixture sintética" });
  await expect(row.getByText(/40 x 60 cm/).first()).toBeVisible();
  const quantity = row.getByRole("spinbutton", { name: /Quantidade de Matriz/ });
  const update = row.getByRole("button", { name: /Atualizar quantidade de Matriz/ });
  const summary = page.getByRole("region", { name: "Resumo da sacola" });
  await expect(quantity).toHaveValue("1");
  await expect(summary.getByText(/R\$\s*120,00/).first()).toBeVisible();

  await page.reload();
  await expect(quantity).toHaveValue("1");
  const other = await browser.newPage();
  try {
    await other.goto(origin + "/sacola");
    await expect(other.getByText("Sua sacola está vazia.")).toBeVisible();
    await expect(other.getByRole("link", { name: "Continuar para o checkout" })).toHaveCount(0);
  } finally {
    await other.close();
  }

  let releaseUpdate!: () => void;
  const updateReady = new Promise<void>((resolve) => { releaseUpdate = resolve; });
  await page.route("**/api/sacola", async (route) => {
    if (route.request().method() === "POST") await updateReady;
    await route.continue();
  });

  try {
    await quantity.fill("2");
    await quantity.press("Tab");
    await expect(update).toBeFocused();
    await expect(update).toHaveCSS("outline-style", "solid");
    await update.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Recalculando sacola…");
    await expect(summary.getByText(/R\$\s*120,00/).first()).toBeVisible();
  } finally {
    releaseUpdate();
    await page.unrouteAll({ behavior: "wait" });
  }
  await expect(page.getByRole("status")).toHaveText("Quantidade atualizada.");
  await expect(update).toBeFocused();
  await expect(quantity).toHaveValue("2");
  await expect(summary.getByText(/R\$\s*240,00/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Continuar para o checkout" })).toHaveAttribute("href", "/checkout");

  const setFixtureStock = (stock: number) => compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", `
    $variation = wc_get_product(wc_get_product_id_by_sku('PA-T11-SALE'));
    $variation->set_stock_quantity(${stock});
    $variation->save();
  `);

  setFixtureStock(2);
  try {
    await quantity.fill("3");
    await update.press("Enter");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(/fora dos limites de quantidade/);
    await expect(quantity).toHaveValue("2");
    await expect(update).toBeFocused();
    await expect(summary.getByText(/R\$\s*240,00/).first()).toBeVisible();
  } finally {
    setFixtureStock(5);
  }

  let attempts = 0;
  await page.route("**/api/sacola", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    attempts += 1;
    return route.abort();
  });
  try {
    await quantity.fill("3");
    await update.press("Enter");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(/Não foi possível confirmar a alteração/);
    await expect(quantity).toHaveValue("2");
    await expect(page.getByRole("link", { name: "Continuar para o checkout" })).toHaveCount(0);
    await page.getByRole("button", { name: "Atualizar sacola", exact: true }).press("Enter");
    await expect(page.getByRole("status")).toHaveText("Sacola atualizada.");
    await expect(quantity).toHaveValue("2");
    expect(attempts).toBe(1);
  } finally {
    await page.unrouteAll({ behavior: "wait" });
  }

  const remove = row.getByRole("button", { name: /Remover Matriz/ });
  await update.press("Tab");
  await expect(remove).toBeFocused();
  await remove.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Item removido da sacola.");
  await expect(page.getByRole("heading", { name: "Sacola", exact: true })).toBeFocused();
  await expect(page.getByText("Sua sacola está vazia.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Explorar a loja" })).toHaveAttribute("href", "/loja");
  await expect(page.getByRole("link", { name: "Continuar para o checkout" })).toHaveCount(0);
});

const site = "http://localhost:3000";
const visitor = {
  first_name: "Maria", last_name: "Exemplo", email: "maria@example.test",
  address_1: "Rua Fictícia, 10", address_2: "", city: "São Paulo",
  state: "SP", postcode: "01001-000", country: "BR",
};
function wooEval(php: string) {
  return compose("run", "--rm", "--no-deps", "wp-cli", "--allow-root", "eval", php).trim();
}
async function fillCart(request: import("@playwright/test").APIRequestContext) {
  const variantId = Number(wooEval("echo wc_get_product_id_by_sku('PA-T11-SALE');"));
  const response = await request.post(site + "/api/sacola", {
    headers: { Origin: site }, data: { action: "add", variantId, quantity: 1 },
  });
  expect(response.status()).toBe(200);
}
test("[CHK-02] [CHK-03] [CHK-04] altera o destino, seleciona entrega e exclui retirada", async ({ request }) => {
  await fillCart(request);
  const zone = Number(wooEval(`
    $zone = new WC_Shipping_Zone();
    $zone->set_zone_name('CEP sem entrega - T19');
    $zone->set_zone_order(0);
    $zone->add_location('BR', 'country');
    $zone->add_location('99999000', 'postcode');
    $zone->save();
    $zone->add_shipping_method('local_pickup');
    echo $zone->get_id();
  `));
  expect(zone).toBeGreaterThan(0);
  const post = (data: object) => request.post(site + "/api/checkout/entrega", { headers: { Origin: site }, data });
  try {
    const quote = await post({ address: visitor });
    expect(quote.status()).toBe(200);
    expect(quote.headers()["cache-control"]).toContain("no-store");
    const review = await quote.json();
    expect(review).toMatchObject({ currency: "BRL", total: "14500", packages: [{
      id: 0, rates: [{ id: expect.stringMatching(/^flat_rate:/), name: "Frete fixo Brasil – teste", price: "2500" }],
    }] });
    const selection = { packageId: 0, rateId: review.packages[0].rates[0].id };
    expect(await (await post({ selection })).json()).toMatchObject({ packages: [{ rates: [{ selected: true }] }] });
    expect((await post({ selection: { packageId: 0, rateId: "local_pickup:1" } })).status()).toBe(422);
    const uncovered = await post({ address: { ...visitor, postcode: "99999-000" } });
    expect(uncovered.status()).toBe(422);
    expect(await uncovered.json()).toMatchObject({ message: expect.stringMatching(/entrega/i) });
    const foreign = await post({ address: { ...visitor, country: "AR" } });
    expect(foreign.status()).toBe(422);
    expect(await foreign.json()).toMatchObject({ message: expect.stringContaining("Brasil") });
    expect((await post({ address: visitor })).status()).toBe(200);
  } finally {
    wooEval("WC_Shipping_Zones::delete_zone(" + zone + ");");
  }
});

const privateCheckout = "http://127.0.0.1:" + wordpressPort + "/wp-json/ponto-alma/v1/checkout";
const checkoutSecret = process.env.PONTO_ALMA_CHECKOUT_SECRET ?? "local-checkout-secret-synthetic";

test("[CHK-07] [CHK-10] reserva um pedido concorrente e recupera o recibo da resposta perdida", async ({ request }) => {
  await fillCart(request);
  const attempt = randomUUID();
  const { email, ...shipping } = { ...visitor, email: attempt + "@example.test" };
  const review = await request.post(site + "/api/checkout/entrega", {
    headers: { Origin: site }, data: { address: { ...shipping, email } },
  });
  expect(review.status()).toBe(200);
  const quote = await review.json();
  const snapshot = {
    items: quote.cart.items.map(({ key, quantity }: { key: string; quantity: number }) => ({ key, quantity })),
    rates: [{ packageId: quote.packages[0].id, rateId: quote.packages[0].rates[0].id }],
  };
  const { cookies } = await request.storageState();
  const session = cookies.find(({ name }) => name === "ponto_alma_session")!.value;
  const token = cookies.find(({ name }) => name === "ponto_alma_cart")!.value;
  const headers = {
    "X-Ponto-Alma-Checkout-Secret": checkoutSecret,
    "X-Ponto-Alma-Session": session,
    "Cart-Token": token,
    "Content-Type": "application/json",
  };
  const checkout = {
    billing_address: { ...shipping, email },
    shipping_address: shipping,
    payment_method: "bacs",
    expected_total: "14500",
  };
  const submit = (key: string) => fetch(privateCheckout, {
    method: "POST", headers, body: JSON.stringify({ attempt: key, checkout, review: snapshot }),
  });

  const [discarded, duplicate] = await Promise.all([
    submit(attempt).then(async (response) => {
      await response.body?.cancel();
      return response.status;
    }),
    submit(attempt),
  ]);
  expect([200, 202]).toContain(discarded);
  expect([200, 202]).toContain(duplicate.status);
  const second = await duplicate.json();
  expect(second.receipt).toMatch(/^[0-9a-f]{32}$/);

  const attemptUrl = privateCheckout + "?attempt=" + attempt;
  const receiptUrl = privateCheckout + "?receipt=" + second.receipt;
  const status = async (url: string, cartToken = "") => {
    const response = await fetch(url, { headers: { ...headers, "Cart-Token": cartToken } });
    expect(response.headers.get("cache-control")).toContain("no-store");
    return { status: response.status, data: await response.json() };
  };
  const expectedOrder = { state: "accepted", receipt: second.receipt, number: expect.stringMatching(/^\d+$/), status: "on-hold" };
  await expect.poll(async () => (await status(attemptUrl)).data).toEqual(expectedOrder);
  expect(await status(receiptUrl)).toEqual({ status: 200, data: expectedOrder });
  const replay = await submit(attempt);
  expect(replay.status).toBe(200);
  expect(await replay.json()).toEqual(expectedOrder);
  const otherAttempt = randomUUID();
  const otherTab = await submit(otherAttempt);
  expect(otherTab.status).toBe(200);
  expect(await otherTab.json()).toEqual(expectedOrder);
  expect(await status(privateCheckout + "?attempt=" + otherAttempt, token)).toEqual({ status: 200, data: expectedOrder });
  const { number } = (await status(receiptUrl)).data;
  const orders = JSON.parse(wooEval(
    "$orders = wc_get_orders(['billing_email' => '" + email + "', 'limit' => -1]); "
    + "echo wp_json_encode(array_map(fn($order) => $order->get_order_number(), $orders));",
  ));
  expect(orders).toEqual([number]);

  const stranger = await fetch(receiptUrl, {
    headers: { ...headers, "X-Ponto-Alma-Session": randomUUID() },
  });
  expect(stranger.status).toBe(404);
  expect(await stranger.json()).toEqual({ state: "missing" });
  expect((await fetch(receiptUrl, { headers: { ...headers, "X-Ponto-Alma-Checkout-Secret": "" } })).status).toBe(401);
});

function quoteDelivery(request: import("@playwright/test").APIRequestContext, address = visitor) {
  return request.post(site + "/api/checkout/entrega", { headers: { Origin: site }, data: { address } });
}

function submitCheckout(request: import("@playwright/test").APIRequestContext, data: object) {
  return request.post(site + "/api/checkout", { headers: { Origin: site }, data });
}

test("[CHK-08] recusa o pedido quando o WooCommerce bloqueia a compra como visitante", async ({ request }) => {
  await fillCart(request);
  const attempt = randomUUID();
  const address = { ...visitor, email: attempt + "@example.test" };
  const quote = await (await quoteDelivery(request, address)).json();
  expect(quote.paymentMethods).toEqual([{ id: "bacs", name: "Transferência bancária" }]);
  expect(quote.review).toEqual(expect.any(String));
  const before = await (await request.get(site + "/api/sacola")).json();

  wooEval("update_option('woocommerce_enable_guest_checkout', 'no');");
  try {
    const response = await submitCheckout(request, { attempt, address, review: quote.review, paymentMethod: "bacs" });
    expect(response.status()).toBe(422);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.json()).toEqual({ state: "rejected", message: expect.stringMatching(/WooCommerce recusou o pedido/) });
    expect(await (await request.get(site + "/api/sacola")).json()).toEqual(before);
    expect(wooEval("echo count(wc_get_orders(['billing_email' => '" + address.email + "']));")).toBe("0");
  } finally {
    wooEval("update_option('woocommerce_enable_guest_checkout', 'yes');");
  }
});

test("[CHK-11] [CHK-06] exige nova revisão após aumento ou redução no total do WooCommerce", async ({ request }) => {
  await fillCart(request);
  const address = { ...visitor, email: randomUUID() + "@example.test" };
  const response = await quoteDelivery(request, address);
  expect(response.status()).toBe(200);
  let quote = await response.json();
  expect(quote.total).toBe("14500");
  const setPrice = (price: string) => wooEval(
    "$p = wc_get_product(wc_get_product_id_by_sku('PA-T11-SALE')); "
    + "$p->set_regular_price('" + price + "'); $p->set_price('" + price + "'); $p->save();",
  );
  const orderCount = () => wooEval(
    "echo count(wc_get_orders(['status' => array_merge(array_keys(wc_get_order_statuses()), ['checkout-draft']), 'limit' => -1, 'return' => 'ids']));",
  );
  const before = orderCount();

  try {
    for (const [price, total] of [["130", "15500"], ["110", "13500"]]) {
      setPrice(price);
      const mismatch = await submitCheckout(request, {
        attempt: randomUUID(), address, review: quote.review, paymentMethod: "bacs",
      });
      expect(mismatch.status()).toBe(409);
      const changed = await mismatch.json();
      expect(changed).toMatchObject({ state: "review", message: expect.stringMatching(/total mudou/i), quote: { total, currency: "BRL" } });
      expect(changed.quote.review).not.toBe(quote.review);
      expect(changed.receipt).toBeUndefined();
      expect(orderCount()).toBe(before);
      quote = changed.quote;
    }

    const acceptedAttempt = randomUUID();
    const completed = await submitCheckout(request, {
      attempt: acceptedAttempt, address, review: quote.review, paymentMethod: "bacs",
    });
    expect(completed.status()).toBe(200);
    const order = await completed.json();
    expect(order).toEqual({
      state: "accepted", number: expect.stringMatching(/^\d+$/), status: "on-hold", receipt: expect.stringMatching(/^[0-9a-f]{32}$/),
    });
    expect(orderCount()).toBe(String(Number(before) + 1));
    expect((await request.storageState()).cookies.map(({ name }) => name)).not.toContain("ponto_alma_cart");
    const recovered = await request.get(site + "/api/checkout?attempt=" + acceptedAttempt);
    expect(recovered.status()).toBe(200);
    expect(await recovered.json()).toEqual(order);
    expect((await (await request.get(site + "/api/sacola")).json()).items).toEqual([]);
  } finally {
    setPrice("120");
  }
});

async function tabTo(page: import("@playwright/test").Page, control: import("@playwright/test").Locator) {
  for (let step = 0; step < 16; step++) {
    if (await control.evaluate((node) => node === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(control).toBeFocused();
  await expect(control).toHaveCSS("outline-style", "solid");
}

test("[CHK-01] [CHK-05] [WEB-08] conclui como visitante por teclado e recupera resposta perdida", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(site + "/loja");
  const work = page.getByRole("main").getByRole("link", { name: /Matriz de formatos fixture/ });
  await tabTo(page, work);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(site + "/loja/pa-t11-work");

  const add = page.getByRole("button", { name: "Adicionar à sacola" });
  await tabTo(page, add);
  await page.keyboard.press("Enter");
  const bag = page.getByRole("link", { name: "Ver sacola" });
  await expect(bag).toBeVisible();
  await tabTo(page, bag);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(site + "/sacola");

  const checkout = page.getByRole("link", { name: "Continuar para o checkout" });
  await expect(checkout).toBeVisible();
  await tabTo(page, checkout);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(site + "/checkout");
  await expect(page.getByRole("heading", { name: "Finalizar pedido" })).toBeVisible();

  const email = randomUUID() + "@example.test";
  for (const [label, value] of [
    ["Nome", visitor.first_name], ["Sobrenome", visitor.last_name], ["E-mail", email],
    ["CEP", visitor.postcode], ["Endereço e número", visitor.address_1], ["Cidade", visitor.city],
  ]) {
    const field = page.getByRole("textbox", { name: label, exact: true });
    await tabTo(page, field);
    await page.keyboard.insertText(value);
  }
  const state = page.getByRole("combobox", { name: "Estado" });
  await tabTo(page, state);
  await state.selectOption("SP");
  const calculate = page.getByRole("button", { name: "Consultar entrega" });
  await tabTo(page, calculate);
  await page.keyboard.press("Enter");

  const rate = page.getByRole("radio", { name: /Frete fixo Brasil/ });
  await expect(rate).toBeChecked();
  await tabTo(page, rate);
  const payment = page.getByRole("radio", { name: "Transferência bancária" });
  await tabTo(page, payment);
  await page.keyboard.press("Space");
  await expect(payment).toBeChecked();
  const summary = page.getByRole("region", { name: "Resumo do pedido" });
  await expect(summary.getByText(/R\$\s*145,00/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  let submissions = 0;
  await page.route("**/api/checkout", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    submissions++;
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    await route.abort();
  });

  const submit = page.getByRole("button", { name: "Fazer pedido" });
  await tabTo(page, submit);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: /consultando a situação/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pedido recebido" })).toBeVisible();
  await expect(page.getByText("Aguardando pagamento")).toBeVisible();
  expect(submissions).toBe(1);
  expect(wooEval("echo count(wc_get_orders(['billing_email' => '" + email + "']));")).toBe("1");
});

test("[CHK-06] [CHK-09] [CHK-10] traz a situação do Woo e protege a confirmação em outra sessão", async ({ page, browser }) => {
  await fillCart(page.request);
  const address = { ...visitor, email: randomUUID() + "@example.test" };
  const quote = await (await quoteDelivery(page.request, address)).json();
  const result = await submitCheckout(page.request, {
    attempt: randomUUID(), address, review: quote.review, paymentMethod: "bacs",
  });
  expect(result.status()).toBe(200);
  const checkout = await result.json();
  const query = "?recibo=" + checkout.receipt;
  const confirmation = site + "/checkout/confirmacao" + query;
  const confirmationApi = site + "/api/checkout/confirmacao" + query;
  const stored = JSON.parse(wooEval(
    "$orders = wc_get_orders(['billing_email' => '" + address.email + "', 'limit' => -1]); "
    + "$order = reset($orders); $items = $order->get_items(); $line = reset($items); "
    + "$shipping = $order->get_items('shipping'); $rate = reset($shipping); "
    + "echo wp_json_encode(["
    + "'number' => (string) $order->get_order_number(), 'status' => $order->get_status(), "
    + "'sku' => $line->get_product()->get_sku(), 'quantity' => $line->get_quantity(), "
    + "'shipping' => $rate->get_method_id(), 'shippingTotal' => wc_format_decimal($order->get_shipping_total(), 2), "
    + "'total' => wc_format_decimal($order->get_total(), 2), 'currency' => $order->get_currency(), 'paid' => $order->is_paid()]);",
  ));
  expect(stored).toEqual({
    number: checkout.number, status: "on-hold", sku: "PA-T11-SALE", quantity: 1,
    shipping: "flat_rate", shippingTotal: "25.00", total: "145.00", currency: "BRL", paid: false,
  });

  const response = await page.goto(confirmation);
  expect(response?.headers()["cache-control"]).toContain("no-store");
  await expect(page.getByRole("heading", { name: "Pedido recebido" })).toBeVisible();
  await expect(page.getByText(stored.number, { exact: true })).toBeVisible();
  await expect(page.getByText("Aguardando pagamento", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(stored.number, { exact: true })).toBeVisible();
  await expect(page.getByText("Aguardando pagamento", { exact: true })).toBeVisible();
  const read = await page.request.get(confirmationApi);
  expect(read.status()).toBe(200);
  expect(read.headers()["cache-control"]).toContain("no-store");
  expect(await read.json()).toEqual({ state: "accepted", number: stored.number, status: "on-hold" });
  await expect(page.getByText(address.email, { exact: true })).toHaveCount(0);

  const guest = await browser.newContext();
  try {
    const other = await guest.newPage();
    await other.request.get(site + "/api/sacola");
    await other.goto(confirmation);
    await expect(other.getByRole("heading", { name: "Confirmação indisponível" })).toBeVisible();
    await expect(other.getByText(stored.number, { exact: true })).toHaveCount(0);
    await expect(other.getByText(address.email, { exact: true })).toHaveCount(0);
    const denied = await other.request.get(confirmationApi);
    expect(denied.status()).toBe(404);
    expect(denied.headers()["cache-control"]).toContain("no-store");
    expect(await denied.json()).toEqual({ state: "missing" });
  } finally {
    await guest.close();
  }
});

test("[OPS-05] redireciona a fixture legada com 301 para os destinos canônicos", async ({ request }) => {
  const origin = "http://localhost:3000";
  const routes = [
    ["/galax-fixture/catalogo/obra", "/loja/pa-t11-work"],
    ["/galax-fixture/a-galeria", "/quem-somos"],
  ];

  for (const [source, destination] of routes) {
    const response = await request.get(origin + source, { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    expect(response.headers().location).toBe(destination);
  }

  const unlisted = await request.get(origin + "/galax-fixture/sem-mapa", { maxRedirects: 0 });
  expect(unlisted.status()).toBe(404);
  expect(unlisted.headers().location).toBeUndefined();

  const suppliedTarget = await request.get(
    origin + "/galax-fixture/a-galeria?destination=https%3A%2F%2Fexample.invalid%2F",
    { maxRedirects: 0 },
  );
  expect(suppliedTarget.status()).toBe(301);
  const location = new URL(suppliedTarget.headers().location, origin);
  expect(location.origin).toBe(origin);
  expect(location.pathname).toBe("/quem-somos");

  for (const [, destination] of routes) {
    const targetPage = await request.get(origin + destination);
    expect(targetPage.ok()).toBe(true);
    expect(await targetPage.text()).toContain(`<link rel="canonical" href="${origin + destination}"`);
  }
  const sitemap = await request.get(origin + "/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  expect(xml).toContain(`<loc>${origin}/loja/pa-t11-work</loc>`);
  expect(xml).toContain(`<loc>${origin}/quem-somos</loc>`);
  expect(xml).not.toContain(`${origin}/checkout`);
});

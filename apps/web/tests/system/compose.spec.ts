import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { afterAll, beforeAll, expect, test } from "@playwright/test";

const root = resolve(process.cwd(), "../..");
const wordpressPort = process.env.WORDPRESS_PORT ?? "8081";
const compose = (...args: string[]) =>
  execFileSync("docker", ["compose", "--project-name", "ponto-alma-test", ...args], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

beforeAll(() => {
  compose("down", "--remove-orphans");
  compose("up", "--detach", "--wait", "--wait-timeout", "240");
}, 240_000);

afterAll(() => {
  compose("down", "--remove-orphans");
}, 60_000);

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
}, 120_000);

test("[T3] provisiona WooCommerce local com configurações e fixture sintética", async () => {
  compose(
    "run",
    "--rm",
    "--no-deps",
    "--entrypoint",
    "sh",
    "wp-cli",
    "/workspace/wp-local/setup.sh",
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
  const restResponse = await fetch(`http://127.0.0.1:${wordpressPort}/wp-json/`);
  expect(restResponse.status).toBe(200);
  const restIndex = await restResponse.json();
  expect(restIndex.name).toBe("Ponto e Alma - Homologação Local");

  const productResponse = await fetch(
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
}, 180_000);

<?php

if (!defined('ABSPATH')) {
    exit;
}

add_action('woocommerce_blocks_loaded', static function () {
    if (!function_exists('woocommerce_store_api_register_endpoint_data')) {
        return;
    }

    woocommerce_store_api_register_endpoint_data([
        'endpoint' => \Automattic\WooCommerce\StoreApi\Schemas\V1\ProductSchema::IDENTIFIER,
        'namespace' => 'ponto_e_alma',
        'data_callback' => static function ($product) {
            if (!$product instanceof WC_Product_Variable) {
                return ['author' => '', 'variants' => []];
            }

            $variants = [];
            foreach ($product->get_children() as $variantId) {
                if (get_post_status($variantId) !== 'publish') {
                    continue;
                }
                $variant = wc_get_product($variantId);
                if (!$variant instanceof WC_Product_Variation) {
                    continue;
                }
                $mode = $variant->get_meta('_ponto_alma_commercial_mode');
                if (!in_array($mode, ['venda', 'consulta'], true)) {
                    continue;
                }

                $variants[] = [
                    'id' => $variantId,
                    'attributes' => $variant->get_attributes(),
                    'commercial_mode' => $mode,
                ];
            }

            return [
                'author' => sanitize_text_field($product->get_meta('_ponto_alma_author')),
                'variants' => $variants,
            ];
        },
        'schema_callback' => static function () {
            return [
                'properties' => [
                    'author' => ['type' => 'string'],
                    'variants' => [
                        'type' => 'array',
                        'items' => [
                            'type' => 'object',
                            'properties' => [
                                'id' => ['type' => 'integer'],
                                'attributes' => ['type' => 'object'],
                                'commercial_mode' => [
                                    'type' => 'string',
                                    'enum' => ['venda', 'consulta'],
                                ],
                            ],
                        ],
                    ],
                ],
            ];
        },
        'schema_type' => ARRAY_A,
    ]);
});

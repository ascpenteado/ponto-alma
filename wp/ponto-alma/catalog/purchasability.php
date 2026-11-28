<?php

if (!defined('ABSPATH')) {
    exit;
}

add_filter('woocommerce_is_purchasable', static function ($purchasable, $product) {
    if (!$purchasable || !$product instanceof WC_Product_Variation) {
        return $purchasable;
    }

    return $product->get_meta('_ponto_alma_commercial_mode') === 'venda'
        && $product->get_meta('_ponto_alma_price_approved') === 'yes';
}, 10, 2);

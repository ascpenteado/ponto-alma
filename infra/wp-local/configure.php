<?php

if ( ! class_exists( 'WC_Shipping_Zone' ) ) {
    throw new RuntimeException( 'WooCommerce is required before applying local settings.' );
}

update_option( 'woocommerce_currency', 'BRL' );
update_option( 'woocommerce_default_country', 'BR:SP' );
update_option( 'woocommerce_allowed_countries', 'specific' );
update_option( 'woocommerce_specific_allowed_countries', array( 'BR' ) );
update_option( 'woocommerce_ship_to_countries', 'specific' );
update_option( 'woocommerce_specific_ship_to_countries', array( 'BR' ) );
update_option( 'woocommerce_enable_guest_checkout', 'yes' );
update_option( 'woocommerce_enable_checkout_login_reminder', 'no' );

$bacs = get_option( 'woocommerce_bacs_settings', array() );
$bacs = array_merge(
    $bacs,
    array(
        'enabled'      => 'yes',
        'title'        => 'Transferência de teste',
        'description'  => 'Método fictício de homologação local.',
        'instructions' => 'Fixture sintética. Não transfira valores.',
        'account_details' => array(),
    )
);
update_option( 'woocommerce_bacs_settings', $bacs );

$zone_name = 'Brasil - Homologação Local';
$zone_id   = 0;
foreach ( WC_Shipping_Zones::get_zones() as $candidate ) {
    if ( $candidate['zone_name'] === $zone_name ) {
        $zone_id = (int) $candidate['id'];
        break;
    }
}

$zone = $zone_id ? new WC_Shipping_Zone( $zone_id ) : new WC_Shipping_Zone();
$zone->set_zone_name( $zone_name );
$zone->set_zone_order( 1 );
$zone->save();

$has_brazil = false;
foreach ( $zone->get_zone_locations() as $location ) {
    if ( $location->type === 'country' && $location->code === 'BR' ) {
        $has_brazil = true;
        break;
    }
}
if ( ! $has_brazil ) {
    $zone->add_location( 'BR', 'country' );
    $zone->save();
}

$flat_rate = null;
foreach ( $zone->get_shipping_methods( false ) as $method ) {
    if ( $method->id === 'flat_rate' ) {
        $flat_rate = $method;
        break;
    }
}
$instance_id = $flat_rate ? (int) $flat_rate->instance_id : (int) $zone->add_shipping_method( 'flat_rate' );
$rate_settings = get_option( 'woocommerce_flat_rate_' . $instance_id . '_settings', array() );
update_option(
    'woocommerce_flat_rate_' . $instance_id . '_settings',
    array_merge(
        $rate_settings,
        array(
            'enabled'   => 'yes',
            'title'     => 'Frete fixo Brasil - teste',
            'tax_status'=> 'none',
            'cost'      => '25.00',
        )
    )
);

if ( getenv( 'PONTO_ALMA_SKIP_PRODUCT_FIXTURE' ) === '1' ) {
    return;
}

$fixture_sku = 'PA-LOCAL-FIXTURE-001';
$product_id  = wc_get_product_id_by_sku( $fixture_sku );
$product     = $product_id ? wc_get_product( $product_id ) : new WC_Product_Simple();
$product->set_name( 'Obra fixture sintética de homologação' );
$product->set_slug( 'obra-fixture-sintetica-homologacao' );
$product->set_sku( $fixture_sku );
$product->set_regular_price( '150.00' );
$product->set_price( '150.00' );
$product->set_status( 'publish' );
$product->set_virtual( false );
$product->set_weight( '0.5' );
$product->set_manage_stock( true );
$product->set_stock_quantity( 5 );
$product->set_stock_status( 'instock' );
$product->save();

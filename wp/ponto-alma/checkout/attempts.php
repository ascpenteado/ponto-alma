<?php

namespace PontoAlma\Checkout;

use Automattic\WooCommerce\StoreApi\Utilities\CartTokenUtils;
use WP_REST_Request;
use WP_REST_Response;

const SCHEMA = '1';

add_action('rest_api_init', static function () {
    register_rest_route('ponto-alma/v1', '/checkout', [
        ['methods' => 'POST', 'permission_callback' => __NAMESPACE__ . '\\authorize', 'callback' => __NAMESPACE__ . '\\submit'],
        ['methods' => 'GET', 'permission_callback' => __NAMESPACE__ . '\\authorize', 'callback' => __NAMESPACE__ . '\\lookup'],
    ]);
});

function uuid($value): bool {
    return is_string($value) && preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/', $value);
}

function authorize(WP_REST_Request $request) {
    $secret = getenv('PONTO_ALMA_CHECKOUT_SECRET');
    $provided = $request->get_header('X-Ponto-Alma-Checkout-Secret');
    if (!$secret || !is_string($provided) || !hash_equals($secret, $provided)
        || !uuid($request->get_header('X-Ponto-Alma-Session'))) {
        return new \WP_Error('ponto_alma_checkout_auth', 'Acesso restrito.', ['status' => 401]);
    }
    return true;
}

function session_hash(WP_REST_Request $request): string {
    return hash('sha256', $request->get_header('X-Ponto-Alma-Session'));
}

function cart_hash(): ?string {
    $payload = CartTokenUtils::get_cart_token_payload(CartTokenUtils::get_request_cart_token());
    return empty($payload['user_id']) ? null : hash('sha256', $payload['user_id']);
}

function table(): string {
    global $wpdb;
    return $wpdb->prefix . 'ponto_alma_checkout_attempts';
}

function install_table(): bool {
    global $wpdb;
    if (get_option('ponto_alma_checkout_schema') === SCHEMA) {
        return true;
    }
    $table = table();
    $created = $wpdb->query("CREATE TABLE IF NOT EXISTS $table (
        id bigint unsigned NOT NULL AUTO_INCREMENT,
        session_hash char(64) NOT NULL,
        cart_hash char(64) NOT NULL,
        attempt char(36) NOT NULL,
        revision char(64) NOT NULL,
        receipt char(32) NOT NULL,
        state varchar(16) NOT NULL DEFAULT 'processing',
        active tinyint DEFAULT 1,
        order_id bigint unsigned DEFAULT NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY attempt (session_hash, attempt),
        UNIQUE KEY active_cart (session_hash, cart_hash, active),
        UNIQUE KEY receipt (receipt)
    ) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_bin");
    if ($created === false) {
        return false;
    }
    update_option('ponto_alma_checkout_schema', SCHEMA, false);
    return true;
}

function response(array $data, int $status = 200): WP_REST_Response {
    return new WP_REST_Response($data, $status, ['Cache-Control' => 'private, no-store']);
}

function find(string $session, string $column, string $value): ?object {
    global $wpdb;
    $table = table();
    $filter = [
        'attempt' => 'attempt = %s',
        'receipt' => 'receipt = %s',
        'active_cart' => 'cart_hash = %s AND active = 1',
    ][$column];
    return $wpdb->get_row($wpdb->prepare("SELECT * FROM $table WHERE session_hash = %s AND $filter", $session, $value));
}

function attempt_response(object $row): WP_REST_Response {
    if ($row->state === 'rejected') {
        return response(['state' => 'rejected'], 422);
    }
    $order = $row->order_id ? wc_get_order($row->order_id) : null;
    // Recover a gateway result even if PHP stopped after Woo persisted the order status.
    if ($order && ($row->state === 'accepted' || $order->has_status(['on-hold', 'processing', 'completed']))) {
        return response([
            'state' => 'accepted',
            'receipt' => $row->receipt,
            'number' => $order->get_order_number(),
            'status' => $order->get_status(),
        ]);
    }
    return response(['state' => 'processing', 'receipt' => $row->receipt], 202);
}

function lookup(WP_REST_Request $request): WP_REST_Response {
    $attempt = $request->get_param('attempt');
    $receipt = $request->get_param('receipt');
    if ($receipt === null && uuid($attempt)) {
        [$column, $value] = ['attempt', $attempt];
    } elseif ($attempt === null && is_string($receipt) && preg_match('/\A[0-9a-f]{32}\z/', $receipt)) {
        [$column, $value] = ['receipt', $receipt];
    } else {
        return response(['state' => 'missing'], 404);
    }

    if (get_option('ponto_alma_checkout_schema') !== SCHEMA) {
        return response(['state' => 'missing'], 404);
    }
    $session = session_hash($request);
    $row = find($session, $column, $value);
    // A second tab can have its own attempt UUID for the same active cart.
    if (!$row && $column === 'attempt' && ($cart = cart_hash())) {
        $row = find($session, 'active_cart', $cart);
    }
    return $row ? attempt_response($row) : response(['state' => 'missing'], 404);
}

function submit(WP_REST_Request $request): WP_REST_Response {
    global $wpdb;
    $input = $request->get_json_params();
    $attempt = $input['attempt'] ?? null;
    $checkout = $input['checkout'] ?? null;
    if (!uuid($attempt) || !is_array($checkout) || !is_array($checkout['billing_address'] ?? null)
        || !is_array($checkout['shipping_address'] ?? null) || ($checkout['payment_method'] ?? null) !== 'bacs'
        || !is_string($checkout['expected_total'] ?? null) || !preg_match('/\A[0-9]{1,12}\z/', $checkout['expected_total'])) {
        return response(['state' => 'invalid'], 400);
    }

    $cart = cart_hash();
    if (!$cart) {
        return response(['state' => 'expired'], 409);
    }
    if (!install_table()) {
        return response(['state' => 'unavailable'], 503);
    }

    $session = session_hash($request);
    $checkout = array_intersect_key($checkout, array_flip(['billing_address', 'shipping_address', 'payment_method', 'expected_total']));
    $revision = hash_hmac('sha256', wp_json_encode($checkout), wp_salt('auth'));
    $receipt = bin2hex(random_bytes(16));
    $table = table();
    $inserted = $wpdb->query($wpdb->prepare(
        "INSERT IGNORE INTO $table (session_hash, cart_hash, attempt, revision, receipt) VALUES (%s, %s, %s, %s, %s)",
        $session, $cart, $attempt, $revision, $receipt
    ));
    if ($inserted === false) {
        return response(['state' => 'unavailable'], 503);
    }
    if ($inserted === 0) {
        $existing = find($session, 'attempt', $attempt) ?? find($session, 'active_cart', $cart);
        if (!$existing || $existing->cart_hash !== $cart || $existing->revision !== $revision) {
            return response(['state' => 'busy'], 409);
        }
        return attempt_response($existing);
    }
    $id = $wpdb->insert_id;

    $bind = static function (\WC_Order $order) use ($wpdb, $table, $id) {
        $saved = $wpdb->update($table, ['order_id' => $order->get_id()], ['id' => $id, 'state' => 'processing', 'order_id' => null]);
        if ($saved !== 1) {
            throw new \RuntimeException('Could not bind checkout attempt before payment.');
        }
    };
    ignore_user_abort(true);
    add_action('woocommerce_store_api_checkout_order_processed', $bind, PHP_INT_MIN);
    try {
        $store_request = new WP_REST_Request('POST', '/wc/store/v1/checkout');
        foreach ($checkout as $field => $value) {
            $store_request->set_param($field, $value);
        }
        $result = rest_do_request($store_request);
    } finally {
        remove_action('woocommerce_store_api_checkout_order_processed', $bind, PHP_INT_MIN);
    }

    $row = find($session, 'attempt', $attempt);
    $data = $result->get_data();
    if ($row && $row->order_id && !$result->is_error() && (int) ($data['order_id'] ?? 0) === (int) $row->order_id
        && ($data['payment_result']['payment_status'] ?? '') === 'success') {
        $wpdb->update($table, ['state' => 'accepted'], ['id' => $id]);
        $row->state = 'accepted';
    } elseif ($row && !$row->order_id && $result->is_error() && $result->get_status() < 500) {
        if ($wpdb->update($table, ['state' => 'rejected', 'active' => null], ['id' => $id]) === 1) {
            $row->state = 'rejected';
        }
    }
    return $row ? attempt_response($row) : response(['state' => 'processing', 'receipt' => $receipt], 202);
}

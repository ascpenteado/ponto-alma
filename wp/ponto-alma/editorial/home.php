<?php

if (!defined('ABSPATH')) {
    exit;
}

function ponto_alma_home_meta_can_edit($allowed, $metaKey, $postId)
{
    return $postId && current_user_can('edit_post', $postId);
}

function ponto_alma_schedule_home_revalidation($pageId = 0)
{
    static $scheduled = false;

    $frontPageId = (int) get_option('page_on_front');
    if ($pageId && (int) $pageId !== $frontPageId) {
        return;
    }
    if ($scheduled) {
        return;
    }

    $scheduled = true;
    add_action('shutdown', static function () {
        $token = getenv('EDITORIAL_REVALIDATE_TOKEN');
        $url = getenv('EDITORIAL_REVALIDATE_URL');
        if (!$token || !$url) {
            return;
        }

        $response = wp_remote_post($url, [
            'timeout' => 3,
            'redirection' => 0,
            'headers' => [
                'Authorization' => 'Bearer ' . $token,
                'Content-Type' => 'application/json',
            ],
        ]);
        if (is_wp_error($response)) {
            error_log('Ponto Alma editorial revalidation failed.');
            return;
        }

        $status = (int) wp_remote_retrieve_response_code($response);
        if ($status < 200 || $status >= 300) {
            error_log('Ponto Alma editorial revalidation failed with HTTP ' . $status . '.');
        }
    }, 99);
}

add_action('rest_after_insert_page', static function ($page) {
    ponto_alma_schedule_home_revalidation($page->ID);
}, 10, 1);

add_action('update_option_page_on_front', static function () {
    ponto_alma_schedule_home_revalidation();
});

add_action('update_option_show_on_front', static function () {
    ponto_alma_schedule_home_revalidation();
});

function ponto_alma_is_public_work($workId)
{
    if (!is_numeric($workId) || (int) $workId < 1) {
        return false;
    }

    if (!function_exists('wc_get_product')) {
        return false;
    }

    $product = wc_get_product((int) $workId);
    return $product instanceof WC_Product_Variable
        && $product->get_status() === 'publish'
        && $product->get_image_id() > 0;
}

add_action('init', static function () {
    register_post_meta('page', 'pa_home_heading', [
        'type' => 'string',
        'single' => true,
        'show_in_rest' => true,
        'sanitize_callback' => 'sanitize_text_field',
        'auth_callback' => 'ponto_alma_home_meta_can_edit',
    ]);
    register_post_meta('page', 'pa_home_intro', [
        'type' => 'string',
        'single' => true,
        'show_in_rest' => true,
        'sanitize_callback' => 'sanitize_textarea_field',
        'auth_callback' => 'ponto_alma_home_meta_can_edit',
    ]);
    register_post_meta('page', 'pa_home_featured_work_id', [
        'type' => 'integer',
        'single' => true,
        'show_in_rest' => true,
        'sanitize_callback' => 'absint',
        'auth_callback' => 'ponto_alma_home_meta_can_edit',
    ]);
    register_post_meta('page', 'pa_home_highlight_work_ids', [
        'type' => 'array',
        'single' => true,
        'show_in_rest' => [
            'schema' => [
                'type' => 'array',
                'items' => ['type' => 'integer'],
            ],
        ],
        'sanitize_callback' => static fn($ids) => array_map('absint', $ids),
        'auth_callback' => 'ponto_alma_home_meta_can_edit',
    ]);
});

add_filter('rest_pre_insert_page', static function ($preparedPage, $request) {
    $meta = $request->get_param('meta');
    if (!is_array($meta)) {
        return $preparedPage;
    }

    if (array_key_exists('pa_home_featured_work_id', $meta)
        && !ponto_alma_is_public_work($meta['pa_home_featured_work_id'])) {
        return new WP_Error(
            'ponto_alma_invalid_home_work',
            'Home references must point to a public and published WooCommerce work.',
            ['status' => 400]
        );
    }

    if (array_key_exists('pa_home_highlight_work_ids', $meta)) {
        foreach ($meta['pa_home_highlight_work_ids'] as $workId) {
            if (!ponto_alma_is_public_work($workId)) {
                return new WP_Error(
                    'ponto_alma_invalid_home_work',
                    'Home references must point to a public and published WooCommerce work.',
                    ['status' => 400]
                );
            }
        }
    }

    return $preparedPage;
}, 10, 2);


add_action('add_meta_boxes_page', static function ($page) {
    if ((int) get_option('page_on_front') !== (int) $page->ID) {
        return;
    }

    add_meta_box(
        'ponto-alma-home-content',
        'Conteúdo da home',
        'ponto_alma_render_home_metabox',
        'page',
        'normal',
        'high'
    );
});

function ponto_alma_render_home_metabox($page)
{
    wp_nonce_field('ponto_alma_save_home', 'ponto_alma_home_nonce');
    $heading = get_post_meta($page->ID, 'pa_home_heading', true);
    $intro = get_post_meta($page->ID, 'pa_home_intro', true);
    $featuredId = (int) get_post_meta($page->ID, 'pa_home_featured_work_id', true);
    $highlightIds = get_post_meta($page->ID, 'pa_home_highlight_work_ids', true);
    if (!is_array($highlightIds)) {
        $highlightIds = [];
    }

    echo '<p><label for="ponto-alma-home-heading">Título da abertura</label></p>';
    echo '<input class="widefat" type="text" id="ponto-alma-home-heading" name="ponto_alma_home_heading" value="' . esc_attr($heading) . '">';
    echo '<p><label for="ponto-alma-home-intro">Texto de abertura</label></p>';
    echo '<textarea class="widefat" id="ponto-alma-home-intro" name="ponto_alma_home_intro" rows="4">' . esc_textarea($intro) . '</textarea>';
    echo '<p><label for="ponto-alma-home-featured">Obra de abertura</label></p>';
    echo '<select class="widefat" id="ponto-alma-home-featured" name="ponto_alma_home_featured_work_id">';
    echo '<option value="0">Selecione uma obra publicada</option>';
    $works = get_posts([
        'post_type' => 'product',
        'post_status' => 'publish',
        'numberposts' => -1,
        'orderby' => 'title',
        'order' => 'ASC',
    ]);
    foreach ($works as $work) {
        if (!ponto_alma_is_public_work($work->ID)) {
            continue;
        }
        echo '<option value="' . esc_attr((string) $work->ID) . '" ' . selected($featuredId, $work->ID, false) . '>'
            . esc_html($work->post_title . ' (#' . $work->ID . ')') . '</option>';
    }
    echo '</select>';
    echo '<p><label for="ponto-alma-home-highlights">IDs das obras em destaque, um por linha e na ordem desejada</label></p>';
    echo '<textarea class="widefat" id="ponto-alma-home-highlights" name="ponto_alma_home_highlight_work_ids" rows="5">'
        . esc_textarea(implode("\n", array_map('absint', $highlightIds))) . '</textarea>';
}

add_action('save_post_page', static function ($pageId) {
    if ((int) get_option('page_on_front') !== (int) $pageId) {
        return;
    }
    if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) {
        return;
    }
    if (!isset($_POST['ponto_alma_home_nonce'])
        || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['ponto_alma_home_nonce'])), 'ponto_alma_save_home')
        || !current_user_can('edit_post', $pageId)
        || !isset($_POST['ponto_alma_home_intro'], $_POST['ponto_alma_home_featured_work_id'], $_POST['ponto_alma_home_highlight_work_ids'])) {
        return;
    }

    $intro = sanitize_textarea_field(wp_unslash($_POST['ponto_alma_home_intro']));
    $featuredId = absint(wp_unslash($_POST['ponto_alma_home_featured_work_id']));
    $rawHighlights = sanitize_textarea_field(wp_unslash($_POST['ponto_alma_home_highlight_work_ids']));
    $highlightIds = array_values(array_filter(array_map('absint', preg_split('/[\r\n,]+/', $rawHighlights))));

    if (!ponto_alma_is_public_work($featuredId)) {
        return;
    }
    foreach ($highlightIds as $workId) {
        if (!ponto_alma_is_public_work($workId)) {
            return;
        }
    }

    if (isset($_POST['ponto_alma_home_heading'])) {
        $heading = sanitize_text_field(wp_unslash($_POST['ponto_alma_home_heading']));
        update_post_meta($pageId, 'pa_home_heading', $heading);
    }
    update_post_meta($pageId, 'pa_home_intro', $intro);
    update_post_meta($pageId, 'pa_home_featured_work_id', $featuredId);
    update_post_meta($pageId, 'pa_home_highlight_work_ids', $highlightIds);
    ponto_alma_schedule_home_revalidation($pageId);
});

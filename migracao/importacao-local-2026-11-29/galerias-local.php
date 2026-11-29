<?php
// Synchronize the additional recovered images for the local Galax import.
$site = wp_parse_url(get_option('siteurl'));
if (!in_array($site['host'] ?? '', ['localhost', '127.0.0.1', '[::1]'], true)) {
    WP_CLI::error('Este lote se destina exclusivamente ao WordPress local.');
}

$source = dirname(__DIR__) . '/galax-publico-2026-11-29';
$rows = json_decode(file_get_contents(__DIR__ . '/galerias-local.json'), true, 512, JSON_THROW_ON_ERROR);
if (!empty($args)) {
    $rows = array_filter($rows, static fn($row) => in_array($row['slug_obra'], $args, true));
}
$groups = [];
foreach ($rows as $row) {
    $groups[$row['slug_obra']][] = $row;
}

$verified = [];
foreach ($groups as $slug => $images) {
    $post = get_page_by_path($slug, OBJECT, 'product');
    $product = $post ? wc_get_product($post->ID) : false;
    if (!$product instanceof WC_Product_Variable || $product->get_status() !== 'publish'
        || $product->get_meta('_ponto_alma_source_work_key') !== 'galax:4810:obra:' . $slug) {
        WP_CLI::error("Obra importada não encontrada: $slug");
    }
    $gallery = [];
    foreach ($images as $row) {
        $filename = $source . '/' . $row['arquivo'];
        $hash = $row['sha256'];
        if (!is_file($filename) || !hash_equals($hash, hash_file('sha256', $filename))) {
            WP_CLI::error("Foto de origem não confere: $filename");
        }

        if ($row['posicao'] === '1') {
            $id = $product->get_image_id();
        } else {
            $id = 0;
            $matches = get_posts([
                'post_type' => 'attachment', 'post_status' => 'inherit', 'fields' => 'ids',
                'meta_key' => '_ponto_alma_source_checksum', 'meta_value' => $hash, 'numberposts' => -1,
            ]);
            foreach ($matches as $candidate) {
                $existing = get_attached_file($candidate);
                if ($existing && is_file($existing) && hash_equals($hash, hash_file('sha256', $existing))) {
                    $id = $candidate;
                    break;
                }
            }
            if (!$id) {
                $result = WP_CLI::runcommand('media import ' . escapeshellarg($filename) . ' --porcelain --allow-root', [
                    'launch' => true, 'exit_error' => true, 'return' => 'stdout',
                ]);
                $id = (int) trim($result);
                if ($id) {
                    update_post_meta($id, '_ponto_alma_source_checksum', $hash);
                }
            }
            $gallery[] = $id;
        }

        $attached_file = $id ? get_attached_file($id) : false;
        if (!$attached_file || !is_file($attached_file) || !hash_equals($hash, hash_file('sha256', $attached_file))) {
            WP_CLI::error("Anexo importado não confere: $filename");
        }
        $verified[] = $id;
        $alt = $product->get_name();
        if ($row['posicao'] !== '1') {
            $alt .= ' · Foto ' . $row['posicao'];
        }
        update_post_meta($id, '_wp_attachment_image_alt', $alt);
    }
    $product->set_gallery_image_ids($gallery);
    $product->save();
}

if (!$rows || count($verified) !== count($rows)) {
    WP_CLI::error('Total de fotos diferente do manifesto local.');
}
WP_CLI::success(sprintf('%d fotos conferidas em %d obras.', count($verified), count($groups)));
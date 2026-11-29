<?php

$site = wp_parse_url(get_option('siteurl'));
if (!in_array($site['host'] ?? '', ['localhost', '127.0.0.1', '[::1]'], true)) {
    WP_CLI::error('Este acervo de desenvolvimento precisa de um WordPress local.');
}

global $wpdb;
$lock = 'ponto-alma-dev-' . md5(DB_NAME . $wpdb->prefix);
if ((int) $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 120)', $lock)) !== 1) {
    WP_CLI::error('Outro processo ainda está preparando o acervo.');
}

try {
    if (get_option('ponto_alma_dev_seeded')) {
        WP_CLI::success('Acervo e home já preparados.');
        return;
    }

    $migration = dirname(__DIR__, 2) . '/migracao';
    $batch = $migration . '/importacao-local-2026-11-29';
    $mediaRoot = $migration . '/galax-publico-2026-11-29';

    if (!get_option('ponto_alma_dev_catalog_ready')) {
        $manifest = json_decode(file_get_contents($batch . '/manifest.approved.json'), true, 512, JSON_THROW_ON_ERROR);
        $pending = get_option('ponto_alma_dev_pending_works', null);
        if ($pending === null) {
            $pending = [];
            foreach ($manifest['works'] as $work) {
                $existing = get_posts([
                    'post_type' => 'product', 'post_status' => array_keys(get_post_stati()), 'fields' => 'ids', 'numberposts' => 1,
                    'meta_key' => '_ponto_alma_source_work_key', 'meta_value' => $work['key'],
                ]);
                if ($existing) {
                    continue;
                }
                if (get_page_by_path($work['slug'], OBJECT, 'product')) {
                    WP_CLI::error('Já existe um produto local com o slug ' . $work['slug'] . '.');
                }
                $pending[] = $work['slug'];
            }
            update_option('ponto_alma_dev_pending_works', $pending, false);
        }

        if ($pending) {
            $manifest['works'] = array_values(array_filter(
                $manifest['works'],
                static fn($work) => in_array($work['slug'], $pending, true)
            ));
            $manifestPath = tempnam(sys_get_temp_dir(), 'ponto-alma-dev-');
            if (!$manifestPath || file_put_contents($manifestPath, wp_json_encode($manifest)) === false) {
                WP_CLI::error('Não foi possível preparar o arquivo de importação local.');
            }
            try {
                Ponto_Alma_Manifest_Importer::run([$manifestPath], ['media-root' => $mediaRoot]);
                $slugs = implode(' ', array_map('escapeshellarg', $pending));
                WP_CLI::runcommand(
                    'eval-file ' . escapeshellarg($batch . '/galerias-local.php') . ' ' . $slugs . ' --allow-root',
                    ['launch' => true, 'exit_error' => true]
                );
            } finally {
                unlink($manifestPath);
            }
        }
        update_option('ponto_alma_dev_catalog_ready', true, false);
        delete_option('ponto_alma_dev_pending_works');
    }

    $front = get_post((int) get_option('page_on_front'));
    if (get_option('show_on_front') !== 'page' || !$front || $front->post_status !== 'publish') {
        $homeSlug = 'inicio';
        $home = get_page_by_path($homeSlug, OBJECT, 'page');
        if ($home && !get_post_meta($home->ID, '_ponto_alma_dev_home', true)) {
            $homeSlug = 'inicio-dev';
            $home = get_page_by_path($homeSlug, OBJECT, 'page');
        }

        if ($home && (!get_post_meta($home->ID, '_ponto_alma_dev_home', true) || $home->post_status !== 'publish')) {
            WP_CLI::error('O slug de abertura local já está em uso em Páginas.');
        }

        if (!$home) {
            $chosen = [
                'quadro-fineart-abraco-lagoa-rodrigo-de-freitas-e-cristo-redentor',
                'barco', 'leblon', 'alan-prost', 'saquarema',
            ];
            $ids = [];
            foreach ($chosen as $slug) {
                $work = get_page_by_path($slug, OBJECT, 'product');
                if ($work && ponto_alma_is_public_work($work->ID)) {
                    $ids[$slug] = (int) $work->ID;
                }
            }
            $featured = $ids[array_shift($chosen)] ?? 0;
            $homeId = wp_insert_post([
                'post_title' => 'Início',
                'post_type' => 'page',
                'post_name' => $homeSlug,
                'post_status' => 'publish',
                'meta_input' => [
                    '_ponto_alma_dev_home' => true,
                    'pa_home_heading' => 'O Rio em outros tons',
                    'pa_home_intro' => 'Fotografias do Rio de Janeiro e caricaturas em diferentes papéis e formatos.',
                    'pa_home_featured_work_id' => $featured,
                    'pa_home_highlight_work_ids' => array_values(array_intersect_key($ids, array_flip($chosen))),
                ],
            ], true);
            if (is_wp_error($homeId)) {
                WP_CLI::error($homeId->get_error_message());
            }
        } else {
            $homeId = $home->ID;
        }

        update_option('page_on_front', $homeId);
        update_option('show_on_front', 'page');
    }

    update_option('ponto_alma_dev_seeded', true, false);
    WP_CLI::success('Acervo e home preparados para desenvolvimento.');
} finally {
    $wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock));
}

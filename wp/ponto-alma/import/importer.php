<?php

if (!defined('ABSPATH')) {
    exit;
}

if (defined('WP_CLI') && WP_CLI) {
    WP_CLI::add_command('ponto-alma import', static function ($args, $assocArgs) {
        Ponto_Alma_Manifest_Importer::run($args, $assocArgs);
    });
}

final class Ponto_Alma_Manifest_Importer
{
    private static function fail($message)
    {
        WP_CLI::error($message);
    }

    private static function map_table()
    {
        global $wpdb;
        return $wpdb->prefix . 'ponto_alma_migration_map';
    }

    private static function ensure_map_table()
    {
        global $wpdb;
        require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        $table = self::map_table();
        $collate = $wpdb->get_charset_collate();
        dbDelta("CREATE TABLE {$table} (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            source_type varchar(20) NOT NULL,
            source_key varchar(191) NOT NULL,
            source_id varchar(191) NULL,
            source_sku varchar(191) NULL,
            source_url text NULL,
            target_id bigint(20) unsigned NOT NULL,
            target_url text NULL,
            updated_at datetime NOT NULL,
            PRIMARY KEY  (id),
            UNIQUE KEY source_identity (source_type,source_key)
        ) {$collate};");
    }

    private static function upsert_map($type, $key, $legacyId, $sku, $legacyUrl, $targetId)
    {
        global $wpdb;
        $wpdb->replace(self::map_table(), [
            'source_type' => $type,
            'source_key' => $key,
            'source_id' => $legacyId,
            'source_sku' => $sku,
            'source_url' => $legacyUrl,
            'target_id' => $targetId,
            'target_url' => $type === 'variant'
                ? get_permalink(wp_get_post_parent_id($targetId))
                : get_permalink($targetId),
            'updated_at' => current_time('mysql', true),
        ], ['%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s']);
        if ($wpdb->last_error) {
            self::fail('Could not write migration map: ' . $wpdb->last_error);
        }
    }

    private static function find_product($key, $type)
    {
        $query = new WP_Query([
            'post_type' => $type,
            'post_status' => ['publish', 'draft', 'pending', 'private'],
            'posts_per_page' => 2,
            'fields' => 'ids',
            'meta_key' => $type === 'product' ? '_ponto_alma_source_work_key' : '_ponto_alma_source_variant_key',
            'meta_value' => $key,
        ]);
        if (count($query->posts) > 1) {
            self::fail("Stable source key {$key} is not unique.");
        }
        return $query->posts ? (int) $query->posts[0] : 0;
    }

    private static function term_id($name, $taxonomy)
    {
        $term = term_exists($name, $taxonomy);
        if (!$term) {
            $term = wp_insert_term($name, $taxonomy);
        }
        if (is_wp_error($term)) {
            self::fail($term->get_error_message());
        }
        return (int) (is_array($term) ? $term['term_id'] : $term);
    }

    private static function approved_attachment($media, $mediaRoot)
    {
        if (!is_array($media) || empty($media['approved']) || empty($media['path']) || empty($media['checksum'])) {
            return 0;
        }
        $root = realpath($mediaRoot);
        $candidate = realpath($mediaRoot . DIRECTORY_SEPARATOR . $media['path']);
        if (!$root || !$candidate || !is_dir($root) || strpos($candidate, $root . DIRECTORY_SEPARATOR) !== 0 || !is_file($candidate)) {
            self::fail('Approved media path must resolve to a file inside the authorized media root.');
        }
        $checksum = hash_file('sha256', $candidate);
        if (!is_string($checksum) || !hash_equals(strtolower($media['checksum']), strtolower($checksum))) {
            self::fail('Approved media checksum does not match the manifest.');
        }

        $existing = get_posts([
            'post_type' => 'attachment',
            'post_status' => 'inherit',
            'numberposts' => 1,
            'fields' => 'ids',
            'meta_key' => '_ponto_alma_source_checksum',
            'meta_value' => $checksum,
        ]);
        if ($existing) {
            $file = get_attached_file((int) $existing[0]);
            if ($file && is_file($file) && hash_equals($checksum, hash_file('sha256', $file))) {
                return (int) $existing[0];
            }
        }

        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/image.php';
        $bits = wp_upload_bits(basename($candidate), null, file_get_contents($candidate));
        if (!empty($bits['error'])) {
            self::fail('Could not copy approved media: ' . $bits['error']);
        }
        $attachmentId = wp_insert_attachment([
            'post_mime_type' => wp_check_filetype($bits['file'])['type'],
            'post_title' => sanitize_text_field(pathinfo($candidate, PATHINFO_FILENAME)),
            'post_status' => 'inherit',
        ], $bits['file']);
        if (is_wp_error($attachmentId)) {
            self::fail($attachmentId->get_error_message());
        }
        update_post_meta($attachmentId, '_ponto_alma_source_checksum', $checksum);
        $metadata = wp_generate_attachment_metadata($attachmentId, $bits['file']);
        if (is_array($metadata)) {
            wp_update_attachment_metadata($attachmentId, $metadata);
        }
        if (function_exists('posix_getpwnam')) {
            $wwwData = posix_getpwnam('www-data');
            if ($wwwData) {
                @chown($bits['file'], 'www-data');
                @chgrp($bits['file'], 'www-data');
            }
        }
        return (int) $attachmentId;
    }

    private static function attributes($variants)
    {
        $attributes = [];
        $attributeNames = [];
        foreach ($variants as $variant) {
            foreach ($variant['attributes'] as $attribute) {
                $name = wc_clean($attribute['name']);
                $value = wc_clean($attribute['value']);
                $key = sanitize_title($name);
                if (isset($attributeNames[$key]) && $attributeNames[$key] !== $name) {
                    self::fail("Attribute names collide after sanitization: {$name}.");
                }
                $attributeNames[$key] = $name;
                $attributes[$name]['values'][$value] = true;
            }
        }
        $productAttributes = [];
        foreach ($attributes as $name => $definition) {
            $attribute = new WC_Product_Attribute();
            $attribute->set_id(0);
            $attribute->set_name($name);
            $attribute->set_options(array_keys($definition['values']));
            $attribute->set_position(count($productAttributes));
            $attribute->set_visible(true);
            $attribute->set_variation(true);
            $productAttributes[] = $attribute;
        }
        return $productAttributes;
    }

    public static function run($args, $assocArgs)
    {
        if (!class_exists('WooCommerce')) {
            self::fail('WooCommerce must be active before importing.');
        }
        $manifestPath = realpath($args[0] ?? '');
        if (!$manifestPath || !is_file($manifestPath) || !is_readable($manifestPath)) {
            self::fail('Manifest file is not readable.');
        }
        $mediaRoot = $assocArgs['media-root'] ?? '';
        if (!$mediaRoot || !realpath($mediaRoot)) {
            self::fail('Pass --media-root pointing to an authorized media directory.');
        }
        $manifest = json_decode(file_get_contents($manifestPath), true);
        if (!is_array($manifest) || ($manifest['schemaVersion'] ?? null) !== 1 || !is_array($manifest['works'] ?? null)) {
            self::fail('Unsupported or invalid approved manifest.');
        }
        foreach ($manifest['works'] as $work) {
            foreach ($work['variants'] ?? [] as $variant) {
                $mode = $variant['commercialMode'] ?? '';
                if (!in_array($mode, ['venda', 'consulta'], true)) {
                    self::fail('Every variant must have an approved commercial mode.');
                }
                if ($mode === 'venda' && !is_numeric($variant['approvedPrice'] ?? null)) {
                    self::fail('Every sellable variant must have an approved price.');
                }
            }
        }

        self::ensure_map_table();
        $importedVariants = 0;
        foreach ($manifest['works'] as $work) {
            if (empty($work['key']) || empty($work['title']) || empty($work['slug']) || empty($work['variants'])) {
                self::fail('Every work requires a stable key, title, slug and variants.');
            }
            $workId = self::find_product($work['key'], 'product');
            $existing = $workId ? wc_get_product($workId) : null;
            $product = $existing instanceof WC_Product_Variable ? $existing : new WC_Product_Variable($workId ?: 0);
            $product->set_name($work['title']);
            $product->set_slug($work['slug']);
            $product->set_description($work['description'] ?? '');
            $product->set_status('draft');
            $product->set_attributes(self::attributes($work['variants']));
            if (!empty($work['category'])) {
                $product->set_category_ids([self::term_id($work['category'], 'product_cat')]);
            }
            $product->update_meta_data('_ponto_alma_source_work_key', $work['key']);
            $product->update_meta_data('_ponto_alma_author', $work['author'] ?? '');
            $productId = $product->save();

            $mediaId = self::approved_attachment($work['media'] ?? null, $mediaRoot);
            $variantMappings = [];
            foreach ($work['variants'] as $variant) {
                if (empty($variant['key']) || empty($variant['sku'])) {
                    self::fail('Every variant requires a stable key and SKU.');
                }
                $variantId = self::find_product($variant['key'], 'product_variation');
                $variation = $variantId ? wc_get_product($variantId) : new WC_Product_Variation();
                $variation->set_parent_id($productId);
                $variation->set_status('publish');
                $variation->set_sku($variant['sku']);
                $variationAttributes = [];
                foreach ($variant['attributes'] as $attribute) {
                    $variationAttributes[sanitize_title($attribute['name'])] = wc_clean($attribute['value']);
                }
                $variation->set_attributes($variationAttributes);
                $sellable = ($variant['commercialMode'] ?? '') === 'venda' && is_numeric($variant['approvedPrice'] ?? null);
                if ($sellable) {
                    $variation->set_regular_price((string) $variant['approvedPrice']);
                    $variation->set_price((string) $variant['approvedPrice']);
                } else {
                    $variation->set_regular_price('');
                    $variation->set_price('');
                }
                $variation->update_meta_data('_ponto_alma_source_variant_key', $variant['key']);
                $variation->update_meta_data('_ponto_alma_commercial_mode', $variant['commercialMode']);
                $variation->update_meta_data('_ponto_alma_price_approved', $sellable ? 'yes' : 'no');
                $savedVariantId = $variation->save();
                $importedVariants++;
                $variantMappings[] = [$variant, $savedVariantId];
            }

            $product = wc_get_product($productId);
            WC_Product_Variable::sync($productId);
            $product->set_image_id($mediaId);
            $product->set_status($mediaId ? 'publish' : 'draft');
            $product->save();
            foreach ($variantMappings as [$variant, $savedVariantId]) {
                self::upsert_map('variant', $variant['key'], $variant['legacyId'] ?? null, $variant['sku'], $variant['legacyUrl'] ?? null, $savedVariantId);
            }
            self::upsert_map('work', $work['key'], $work['legacyId'] ?? null, null, $work['legacyUrl'] ?? null, $productId);
        }
        WP_CLI::success(sprintf('Imported %d works and %d variants.', count($manifest['works']), $importedVariants));
    }
}

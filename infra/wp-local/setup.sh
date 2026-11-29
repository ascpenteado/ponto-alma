#!/bin/sh
set -eu

: "${WORDPRESS_SITE_URL:=http://localhost:8081}"
: "${WP_LOCAL_ADMIN_USER:=local-admin}"
: "${WP_LOCAL_ADMIN_PASSWORD:=local-only-password}"
: "${WP_LOCAL_ADMIN_EMAIL:=editor@ponto-alma.example.test}"

mode="${1:-}"

if [ "$mode" = dev ]; then
  php -r '
    $url = parse_url(getenv("WORDPRESS_SITE_URL"));
    if (!$url || !in_array($url["scheme"] ?? "", ["http", "https"], true)
        || !in_array($url["host"] ?? "", ["localhost", "127.0.0.1", "[::1]"], true)
        || isset($url["user"]) || isset($url["pass"])) {
        fwrite(STDERR, "O setup de dev aceita apenas um endereço local do WordPress.\n");
        exit(1);
    }
  '
  if wp --allow-root core is-installed >/dev/null 2>&1; then
    installed_url=$(wp --allow-root option get siteurl)
    if [ "${installed_url%/}" != "${WORDPRESS_SITE_URL%/}" ]; then
      printf 'Este banco pertence a %s. Use as portas originais ou outro projeto Compose.\n' "$installed_url" >&2
      exit 1
    fi
  fi
fi

if ! wp --allow-root core is-installed >/dev/null 2>&1; then
  wp --allow-root core install \
    --url="$WORDPRESS_SITE_URL" \
    --title="Ponto e Alma - Homologação Local" \
    --skip-email \
    --admin_user="$WP_LOCAL_ADMIN_USER" \
    --admin_password="$WP_LOCAL_ADMIN_PASSWORD" \
    --admin_email="$WP_LOCAL_ADMIN_EMAIL"
fi

if [ "$mode" = dev ]; then
  state=$(wp --allow-root eval 'echo get_option("ponto_alma_dev_setup");')
  if [ "$state" != configuring ] && wp --allow-root plugin is-active woocommerce; then
    wp --allow-root eval-file /workspace/infra/wp-local/seed-dev.php
    exit
  fi
  wp --allow-root option update ponto_alma_dev_setup configuring
  export PONTO_ALMA_SKIP_PRODUCT_FIXTURE=1
fi

installed_version=$(wp --allow-root plugin get woocommerce --field=version 2>/dev/null || true)
if [ "$installed_version" != "11.3.1" ]; then
  wp --allow-root plugin install woocommerce --version=11.3.1 --force --activate
else
  wp --allow-root plugin activate woocommerce
fi

wp --allow-root rewrite structure '/%postname%/' --hard
wp --allow-root eval-file /workspace/infra/wp-local/configure.php
if [ "$mode" = dev ]; then
  wp --allow-root option update ponto_alma_dev_setup ready
  wp --allow-root eval-file /workspace/infra/wp-local/seed-dev.php
else
  chown -R www-data:www-data wp-content/uploads wp-content/plugins
fi

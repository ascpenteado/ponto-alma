#!/bin/sh
set -eu

: "${WORDPRESS_SITE_URL:=http://localhost:8081}"
: "${WP_LOCAL_ADMIN_USER:=local-admin}"
: "${WP_LOCAL_ADMIN_PASSWORD:=local-only-password}"
: "${WP_LOCAL_ADMIN_EMAIL:=editor@ponto-alma.example.test}"

if ! wp --allow-root core is-installed >/dev/null 2>&1; then
  wp --allow-root core install \
    --url="$WORDPRESS_SITE_URL" \
    --title="Ponto e Alma - Homologação Local" \
    --skip-email \
    --admin_user="$WP_LOCAL_ADMIN_USER" \
    --admin_password="$WP_LOCAL_ADMIN_PASSWORD" \
    --admin_email="$WP_LOCAL_ADMIN_EMAIL"
fi

installed_version=$(wp --allow-root plugin get woocommerce --field=version 2>/dev/null || true)
if [ "$installed_version" != "11.3.1" ]; then
  wp --allow-root plugin install woocommerce --version=11.3.1 --force --activate
else
  wp --allow-root plugin activate woocommerce
fi

wp --allow-root rewrite structure '/%postname%/' --hard
wp --allow-root eval-file /workspace/infra/wp-local/configure.php
chown -R www-data:www-data wp-content/uploads wp-content/plugins

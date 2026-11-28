FROM wordpress:7.1.5-php8.3-apache@sha256:9b46af6a41fd0dcb2e5cf85033a6350d05010356847ede1cfcac5cf94292eb26

# Use a separate document root so the base image's /var/www/html volume
# cannot mask application code on a replacement deployment.
WORKDIR /var/www/site
RUN cp -a /usr/src/wordpress/. . \
    && sed -i 's|DocumentRoot /var/www/html|DocumentRoot /var/www/site|' /etc/apache2/sites-available/000-default.conf \
    && mkdir -p wp-content/uploads wp-content/mu-plugins \
    && curl --fail --show-error --silent --location --output /tmp/woocommerce.zip https://downloads.wordpress.org/plugin/woocommerce.11.3.1.zip \
    && php -r '$zip = new ZipArchive(); if ($zip->open("/tmp/woocommerce.zip") !== true || !$zip->extractTo("wp-content/plugins")) exit(1);' \
    && rm /tmp/woocommerce.zip \
    && printf 'ok\n' > healthz.txt

COPY wp/ponto-alma/ wp-content/mu-plugins/ponto-alma/
COPY wp/ponto-alma/ponto-alma.php wp-content/mu-plugins/ponto-alma.php
COPY infra/railway/wordpress-start.sh /usr/local/bin/wordpress-start

ENTRYPOINT ["sh", "/usr/local/bin/wordpress-start"]
CMD ["apache2-foreground"]

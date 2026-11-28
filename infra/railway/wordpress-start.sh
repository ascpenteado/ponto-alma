#!/bin/sh
set -eu

# Railway monta o volume antes da entrada do contêiner.
chown www-data:www-data /var/www/site/wp-content/uploads
exec docker-entrypoint.sh "$@"

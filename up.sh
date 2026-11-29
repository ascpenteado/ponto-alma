#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

if ! docker compose version >/dev/null 2>&1; then
  printf 'Instale o Docker com o plugin Compose para usar ./up.sh.\n' >&2
  exit 1
fi

docker compose up --detach --wait db wordpress

cli_env=()
if [[ -z "$(docker compose ps --status running -q web)" ]]; then
  cli_env=(-e EDITORIAL_REVALIDATE_URL=)
fi
docker compose run --rm --no-deps -T "${cli_env[@]}" --entrypoint sh wp-cli /workspace/infra/wp-local/setup.sh dev
docker compose exec -T --user root wordpress chown -R www-data:www-data wp-content/uploads wp-content/plugins
docker compose up --detach --wait web

web_address="$(docker compose port web 3000)"
wordpress_address="$(docker compose port wordpress 80)"
printf '\nSite        http://localhost:%s/\nWordPress   http://localhost:%s/wp-admin/\n' \
  "${web_address##*:}" "${wordpress_address##*:}"

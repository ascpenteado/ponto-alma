# Backup e recuperação da loja

Cada ponto de recuperação combina o dump lógico completo do banco WordPress e o arquivo dos uploads do mesmo ambiente. Registre o horário, o commit das imagens, as versões de MySQL/WordPress/WooCommerce e a identificação do ambiente. Guarde o conjunto em armazenamento privado cifrado, com acesso limitado à equipe responsável. Mantenha os segredos de execução no ambiente autorizado.

Faça o backup antes da virada e antes de mudanças que possam alterar o banco ou a mídia. A periodicidade operacional, a retenção e o local de armazenamento ficam registrados no plano aprovado da galeria.

## Capturar banco e mídia

Confirme a origem com `docker compose -p "$source" ps` e verifique se o volume pertence ao projeto. Para um backup consistente, pause as escritas do checkout, painel, webhooks e tarefas agendadas enquanto exporta o banco e copia os uploads. Em Compose, pare `web` e `wordpress` e mantenha `db` em execução. Retome os serviços depois de validar os dois arquivos, inclusive se for preciso abortar uma tentativa.

Exemplo para uma origem de homologação local já provisionada. Use o mesmo nome de projeto e as mesmas variáveis de ambiente do início ao fim. Defina `source` com o nome do projeto Compose de origem antes de executar.

```bash
set -eu
set -o pipefail
umask 077
backup=$(mktemp -d)
image=$(docker compose config --images | sed -n '/^wordpress:.*-apache@/p')

trap 'docker compose -p "$source" start wordpress web' EXIT
docker compose -p "$source" stop web wordpress

docker compose -p "$source" exec -T db sh -ec '
  export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
  exec mysqldump --user=root --single-transaction \
    --quick --no-tablespaces --set-gtid-purged=OFF "$MYSQL_DATABASE"
' | gzip > "$backup/database.sql.gz"

docker volume inspect "${source}_wordpress_uploads" --format '{{ index .Labels "com.docker.compose.project" }}' |
  grep -Fx "$source"
docker run --rm --network none --entrypoint tar \
  --mount "type=volume,source=${source}_wordpress_uploads,target=/uploads,readonly" \
  "$image" -C /uploads -czf - . > "$backup/uploads.tar.gz"

(cd "$backup" && sha256sum database.sql.gz uploads.tar.gz > SHA256SUMS && sha256sum -c SHA256SUMS)
docker compose -p "$source" start wordpress web
trap - EXIT
```

Para uma origem Railway autorizada, execute o dump na rede privada e copie o volume por um processo autorizado junto ao serviço WordPress, usando as mesmas condições de consistência. A pasta persistente nesse ambiente é `/var/www/site/wp-content/uploads`. A restauração real exige uma janela e um destino autorizados.

## Restaurar em destino isolado

Escolha um nome de projeto novo, portas locais livres e credenciais próprias. Defina `dest` com o nome desse projeto e exporte `WEB_PORT` e `WORDPRESS_PORT` para as portas escolhidas. Verifique os checksums do backup e use as mesmas versões das imagens da origem. Em um ensaio local, use apenas dados sintéticos e mantenha o destino sem integrações reais de pagamento, webhooks e envio de e-mail. Suba o banco e o WordPress para criar o volume e o arquivo de configuração. Pare o WordPress antes da carga. Confirme que o banco e o volume de destino estão vazios. A restauração preserva os dados da origem.

```bash
set -eu
set -o pipefail
test "$dest" != "$source"
test -z "$(docker ps -aq --filter label=com.docker.compose.project="$dest")"
test -z "$(docker volume ls -q --filter label=com.docker.compose.project="$dest")"
(cd "$backup" && sha256sum -c SHA256SUMS)

docker compose -p "$dest" up --detach --wait db wordpress
docker compose -p "$dest" stop wordpress

test -z "$(docker compose -p "$dest" exec -T db sh -ec '
  export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
  mysql --batch --skip-column-names --user=root "$MYSQL_DATABASE" -e "SHOW TABLES"
')"
docker volume inspect "${dest}_wordpress_uploads" --format '{{ index .Labels "com.docker.compose.project" }}' |
  grep -Fx "$dest"

gzip -dc "$backup/database.sql.gz" | docker compose -p "$dest" exec -T db sh -ec '
  export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
  exec mysql --user=root "$MYSQL_DATABASE"
'
docker run --rm --interactive --network none --entrypoint tar \
  --mount "type=volume,source=${dest}_wordpress_uploads,target=/uploads" \
  "$image" -C /uploads -xzf - < "$backup/uploads.tar.gz"
docker compose -p "$dest" start wordpress
```

Instale no destino as mesmas versões dos plugins da origem, mantendo a ativação registrada no banco. O Compose local precisa instalar o WooCommerce. A imagem Railway já o inclui. Renove as regras de links permanentes.

```bash
docker compose -p "$dest" run --rm --no-deps -T wp-cli --allow-root \
  --skip-plugins --skip-themes plugin install woocommerce --version=11.3.1
docker compose -p "$dest" run --rm --no-deps -T wp-cli --allow-root rewrite flush --hard
```

Se a URL do WordPress mudou, substitua a origem somente no banco recuperado, preservando os GUIDs e dados serializados.

```bash
docker compose -p "$dest" run --rm --no-deps -T wp-cli --allow-root \
  search-replace "$source_url" "$dest_url" --all-tables-with-prefix --skip-columns=guid --precise
```

Compare os IDs de obras, anexos, variantes aplicáveis e pedidos na origem e no destino. Confira também estado, itens e total dos pedidos. Gere o manifesto de uploads abaixo sobre cada volume lido em modo somente leitura. Compare os manifestos e confira ao menos um arquivo servido por HTTP pelo destino. Verifique novamente os mesmos registros na origem depois do ensaio.

```bash
for project in "$source" "$dest"; do
  docker run --rm --network none --entrypoint sh \
    --mount "type=volume,source=${project}_wordpress_uploads,target=/uploads,readonly" \
    "$image" -ec 'cd /uploads && find . -type f -print0 | sort -z | xargs -0 -r sha256sum' \
    > "$backup/$project.sha"
done
diff -u "$backup/$source.sha" "$backup/$dest.sha"
```

Em caso de divergência, mantenha a origem disponível e preserve a cópia para diagnóstico. Faça uma nova tentativa em outro projeto vazio.

## Evidência OPS-04

Em 28/11/2026, a origem sintética `ponto-alma-release-coldboot-1128` (3012/8092) foi copiada para o projeto novo `ponto-alma-release-restore-proof-1128` (WordPress em 8095). Os checksums dos arquivos compactados foram conferidos e os 12 arquivos de uploads coincidiram por caminho e SHA-256. O WordPress de destino serviu a imagem por HTTP com o mesmo SHA-256 `ebdfe5e050e01db06ad88faa98efa48d347f6cf9c2022818e005e0494725a32d`.

| Registro | Origem e destino |
| --- | --- |
| Obra e anexo | Obra 10, anexo 11 |
| Pedido | 12, aguardando pagamento (`on-hold`) |
| Item e valor | Duas unidades da obra 10, R$ 300,00 em transferência sintética |

A leitura final na origem confirmou os mesmos dados. O ensaio inicial identificou a necessidade de reinstalar os arquivos do WooCommerce no Compose de destino. A segunda restauração incluiu esse passo e passou em um novo projeto vazio. Uma substituição local do contêiner da imagem de produção também confirmou que a API REST, a obra 10 e um upload persistido continuaram disponíveis com o mesmo banco e volume.

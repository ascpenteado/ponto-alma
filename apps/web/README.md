# Ponto e Alma Galeria

Na raiz do repositório, com o Docker e o Compose disponíveis, rode:

```sh
./up.sh
```

Na primeira execução, o comando prepara o WordPress e o WooCommerce, importa as 17 obras, as 360 variantes e as 22 fotos e ativa a home com a curadoria inicial. O WooCommerce usa entrega e transferência de teste. Quando o ambiente já estiver preparado, o comando reutiliza os volumes e preserva as edições locais.

Abra [a vitrine](http://localhost:3000/) ou [o painel WordPress](http://localhost:8081/wp-admin/). A conta local padrão é `local-admin` com senha `local-only-password`. Para parar os serviços e manter os dados, rode `docker compose stop`.

Para subir outra cópia em paralelo, use um nome de projeto e portas livres:

```sh
COMPOSE_PROJECT_NAME=ponto-alma-outro WEB_PORT=3012 WORDPRESS_PORT=8092 ./up.sh
```

## Catálogo de demonstração

Em uma instalação local de teste, importe o piloto sintético para experimentar a loja, a sacola e o checkout com uma obra variável. Rode os comandos na raiz do repositório depois do setup.

```sh
node tools/galax-manifest/cli.mjs \
  wp/ponto-alma/import/fixtures/catalog-synthetic-pilot.csv \
  apps/web/test-results/piloto-local
docker compose run --rm --no-deps wp-cli --allow-root ponto-alma import \
  /workspace/apps/web/test-results/piloto-local/manifest.approved.json \
  --media-root=/workspace/wp/ponto-alma/import/fixtures/media
```

Abra [a obra de demonstração](http://localhost:3000/loja/obra-fixture-sintetica-t5-a) e escolha uma das opções disponíveis.

## Verificação local

Para conferir os endereços canônicos e o sitemap, defina `PUBLIC_SITE_URL` com a origem em uso no navegador, como `http://localhost:3000`, antes de subir o serviço `web`.

Na raiz, rode `pnpm --dir apps/web test:unit` para os testes unitários. O Playwright usa o projeto Compose isolado `ponto-alma-test-integration` e requer as portas 3000 e 8081 livres.

Veja [a configuração dos serviços no Railway](../../infra/railway/README.md) para preparar um ambiente de homologação.

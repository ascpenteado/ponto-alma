# Ponto e Alma Galeria

Para rodar a partir da raiz do repositório, use Docker com Compose.

```sh
docker compose up --detach --wait db wordpress
docker compose run --rm --no-deps --entrypoint sh wp-cli /workspace/infra/wp-local/setup.sh
docker compose up --detach --wait web
```

Abra [a vitrine](http://localhost:3000) ou [o painel WordPress](http://localhost:8081/wp-admin/).
O setup prepara dados comerciais sintéticos e as credenciais locais definidas no Compose. Para executar outro projeto Compose em paralelo, escolha um nome novo com `-p` e portas livres com `WEB_PORT` e `WORDPRESS_PORT`. Use as mesmas opções nas três etapas.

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

# Ponto e Alma Galeria

Para rodar a partir da raiz do repositório, use Docker com Compose.

```sh
docker compose up --detach --wait db wordpress
docker compose run --rm --no-deps --entrypoint sh wp-cli /workspace/infra/wp-local/setup.sh
docker compose up --detach --wait web
```

Abra [a vitrine](http://localhost:3000) ou [o painel WordPress](http://localhost:8081/wp-admin/).
O setup prepara dados comerciais sintéticos e as credenciais locais definidas no Compose. Para executar outro projeto Compose em paralelo, escolha um nome novo com `-p` e portas livres com `WEB_PORT` e `WORDPRESS_PORT`. Use as mesmas opções nas três etapas.

Na raiz, rode `pnpm --dir apps/web test:unit` para os testes unitários. O Playwright usa o projeto Compose isolado `ponto-alma-test-integration` e requer as portas 3000 e 8081 livres.

Veja [a configuração dos serviços no Railway](../../infra/railway/README.md) para preparar um ambiente de homologação.

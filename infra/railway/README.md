# Serviços no Railway

Crie três serviços no mesmo ambiente Railway autorizado. Mantenha um ambiente de homologação separado, com domínios e segredos próprios. Configure os dois serviços de código com a raiz do repositório como contexto de build.

| Serviço | Fonte | Rede e porta | Volume | Healthcheck |
| --- | --- | --- | --- | --- |
| `web` | `RAILWAY_DOCKERFILE_PATH=infra/railway/web.Dockerfile` | Origem pública HTTPS, `PORT=3000`. Next escuta em IPv6 e IPv4. | | `/api/health` |
| `wordpress` | `RAILWAY_DOCKERFILE_PATH=infra/railway/wordpress.Dockerfile` | Subdomínio HTTPS do CMS para painel e mídia. HTTP privado entre serviços, `PORT=80`. | `/var/www/site/wp-content/uploads` | `/healthz.txt` |
| `db` | A imagem MySQL fixada em `compose.yaml` | TCP privado na porta 3306, sem domínio ou proxy público | `/var/lib/mysql` | Verifique `mysqladmin ping` e uma conexão autenticada na rede privada. |

Configure a porta-alvo dos domínios de acordo com a tabela. Os checks HTTP verificam se cada servidor está aceitando tráfego. Após a instalação do WordPress, também verifique o REST público, o acesso privado do Next ao CMS, a mídia e a jornada de checkout.

| Serviço | Variáveis de execução |
| --- | --- |
| `db` | `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` e `MYSQL_ROOT_PASSWORD`. Use credenciais distintas para a aplicação e a administração. |
| `wordpress` | `WORDPRESS_DB_HOST=${{db.RAILWAY_PRIVATE_DOMAIN}}:3306`, `WORDPRESS_DB_NAME=${{db.MYSQL_DATABASE}}`, `WORDPRESS_DB_USER=${{db.MYSQL_USER}}`, `WORDPRESS_DB_PASSWORD=${{db.MYSQL_PASSWORD}}`, `WORDPRESS_SITE_URL` com a origem pública HTTPS do CMS, `EDITORIAL_REVALIDATE_URL=http://${{web.RAILWAY_PRIVATE_DOMAIN}}:3000/api/revalidate`, `EDITORIAL_REVALIDATE_TOKEN`, `PONTO_ALMA_CHECKOUT_SECRET` e `WORDPRESS_CONFIG_EXTRA` conforme abaixo. Configure os oito valores persistentes de autenticação do WordPress `WORDPRESS_{AUTH_KEY,SECURE_AUTH_KEY,LOGGED_IN_KEY,NONCE_KEY,AUTH_SALT,SECURE_AUTH_SALT,LOGGED_IN_SALT,NONCE_SALT}`. |
| `web` | `PUBLIC_SITE_URL` com a origem pública HTTPS do frontend, `WORDPRESS_INTERNAL_URL=http://${{wordpress.RAILWAY_PRIVATE_DOMAIN}}:80`, `EDITORIAL_REVALIDATE_TOKEN`, `PONTO_ALMA_CHECKOUT_SECRET` e `WHATSAPP_NUMBER` quando houver número aprovado, com DDI e DDD. |

Use o mesmo valor de `EDITORIAL_REVALIDATE_TOKEN` nos serviços `web` e `wordpress`. Faça o mesmo para `PONTO_ALMA_CHECKOUT_SECRET`, com um valor independente. Cadastre os segredos no ambiente autorizado. Configure `WORDPRESS_CONFIG_EXTRA` para manter as URLs públicas do painel e da mídia e aplicar atualizações de código pelas imagens.

```php
define('WP_HOME', getenv('WORDPRESS_SITE_URL'));
define('WP_SITEURL', getenv('WORDPRESS_SITE_URL'));
define('DISALLOW_FILE_MODS', true);
```

Após os checks HTTP, instale o WordPress no subdomínio autorizado, ative o WooCommerce incluído na imagem e configure links permanentes em `/%postname%/`. Configure BRL, compra como visitante, entrega no Brasil sem retirada e somente os meios e condições comerciais homologados. Para um gateway adicional autorizado, inclua a versão aprovada do plugin na imagem e valide o checkout headless em homologação.

Para OPS-02, registre os três serviços prontos e prove a consulta ao CMS e ao banco pela rede privada. Para OPS-03, registre IDs de obra e pedido sintético mais o checksum de um upload, reimplante a mesma versão e repita a leitura. Ambas dependem de acesso ao Railway autorizado.

[Dockerfiles](https://docs.railway.com/builds/dockerfiles) · [Rede privada](https://docs.railway.com/networking/private-networking) · [Volumes](https://docs.railway.com/volumes) · [Healthchecks](https://docs.railway.com/deployments/healthchecks)

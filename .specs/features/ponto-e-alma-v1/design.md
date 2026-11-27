# Ponto e Alma Galeria v1 Design

**Spec**: `.specs/features/ponto-e-alma-v1/spec.md`
**Status**: Draft

## Architecture Overview

Next.js entrega o HTML público e as interações. WordPress administra conteúdo e mídia. WooCommerce é a fonte de produtos, variantes, estoque, frete, totais e pedidos. Um plugin de projeto reúne somente as extensões necessárias à migração, à edição da home e à compra headless. MySQL preserva os dados do WordPress e o estado das tentativas de checkout. O ambiente local reproduz essa divisão no Docker Compose.

```mermaid
flowchart LR
    Galax[CSV Galax e fotos] --> Import[Importador WP-CLI]
    Editor[Equipe da galeria] --> WP[Painel WordPress e WooCommerce]
    Import --> WP
    WP --> DB[(MySQL)]
    WP --> Media[Volume de uploads]
    WP --> Cache[Revalidação autenticada]
    Visitante --> Next[Site público Next.js]
    Next --> Content[WordPress REST API e Store API]
    Next --> Checkout[API privada de conclusão do pedido]
    Content --> WP
    Checkout --> WP
```

### Selected Approach

A decisão de manter toda a experiência pública em Next.js e usar o WooCommerce como motor foi confirmada na conversa. A opção de concluir a compra na tela nativa do WooCommerce foi avaliada por compatibilidade de plugins. A interface em Next.js dá continuidade à vitrine e fixa a homologação do fluxo headless como condição da virada. A comunicação de compra passa pelo servidor Next.js, que mantém a sessão e as credenciais da integração fora do JavaScript público.

## Code Reuse Analysis

O branch principal ainda não tem aplicação, testes ou convenções de qualidade versionados. Reaproveitar o REST e a biblioteca de mídia do WordPress, os objetos CRUD e os endpoints Store API do WooCommerce, as configurações nativas de zona de entrega e pagamento e o servidor do Next.js. Evitar duplicar validação de estoque, cálculo de total, motor de frete ou transição de status de pedido.

| Integração | Contrato |
| --- | --- |
| WordPress | `/wp-json/wp/v2/pages` e mídia para home e conteúdo institucional |
| WooCommerce | `/wp-json/wc/store/v1` para catálogo, sacola, endereço e tarifas |
| Conclusão | O plugin recebe a solicitação privada do Next.js e encaminha ao checkout da Store API após reservar a tentativa no MySQL |
| Importação | WP-CLI dentro do serviço WordPress e objetos CRUD WooCommerce |
| Revalidação | O WordPress notifica o Next.js após publicação usando segredo servidor a servidor, e o Next.js invalida o conjunto correspondente |

## Components

### Importação e identidade

- Construir um comando WP-CLI com dois passos. **Preparar** registra a correspondência entre o CSV e o manifesto editável, confere a mídia e lista divergências. **Aplicar** recebe o manifesto aprovado e usa WooCommerce CRUD para preservar uma ficha por obra e uma variante por combinação real. O formato original do CSV será calibrado contra uma amostra antes de importar dados reais.
- As chaves estáveis de obra e variante são distintas dos slugs. Guardar os IDs, SKUs e URLs legados quando fornecidos. Guardar o SKU final no WooCommerce e o vínculo legado no mapa de importação. Colisões, mídia principal sem associação aprovada e identidades conflitantes exigem revisão dos registros afetados. Importações não apagam registros por ausência no lote.
- Atualizar registros pelas chaves canônicas com execução serial. Reutilizar mídia por checksum. Gravar chaves também nos recursos criados para localizar registros após uma interrupção. A publicação do item acontece depois de confirmar que mídia e matriz de variantes estão completas. O piloto com as três obras valida o contrato com fixtures até chegar a exportação real.

### Contrato de catálogo

- Os produtos Woo guardam título, mídia, descrição, autoria e categorias. Variantes guardam atributos, SKU e modo comercial `venda` ou `consulta`. O campo que confirma preço é separado da publicação editorial.
- Estender o schema público de produtos da Store API para incluir as opções de consulta publicadas que o Woo omite da lista padrão quando a variante não tem preço. A extensão só publica identificador e atributos de apresentação. Unir essas opções às variantes vendáveis pela identidade Woo. A proteção do modo comercial atua no servidor e rejeita compra de variantes sem aprovação. Não preencher lacunas de preço com sentinelas.
- O adaptador server-side em Next.js devolve obras publicadas. Para a busca por título, usará correspondência normalizada por substring aplicada no servidor. A categoria é filtro simultâneo. A ficha renderiza apenas tuplas oferecidas pelo catálogo e gera a mensagem de consulta com obra e formato selecionados.

### Home e páginas

- Rotas públicas: `/`, `/loja`, `/loja/[slug]`, `/quem-somos`, `/contato`, `/trocas-e-devolucoes`, `/politica-de-privacidade`, `/sacola`, `/checkout` e confirmação do pedido.
- A home é uma página publicada no WordPress com texto da abertura, ID da obra de abertura e IDs ordenados de destaques. Validar no admin que os IDs referenciam obras publicáveis. O Next.js renderiza a composição editorial, link da abertura para a loja e a seção seguinte com os destaques. Se um destaque for retirado, a home mantém navegação e exclui o item da lista.
- Usar Server Components para catálogo, home e institucional. Interatividade do seletor, sacola, campos de checkout e GSAP em componentes client-side. Usar mídia aprovada da galeria, imagens responsivas preservando enquadramento e movimento dispensável sob `prefers-reduced-motion`.
- Publicações invalidam as tags de conteúdo e catálogo via rota autenticada de revalidação, com TTL de cinco minutos como recuperação se a notificação falhar. Não aplicar cache compartilhado a sacola, checkout ou confirmação.

### Sacola e checkout

| Interface de mesma origem | Responsabilidade |
| --- | --- |
| `GET /api/sacola` | Inicializar ou recuperar a sessão Woo e devolver itens, limites e totais. |
| `POST /api/sacola` | Aceitar as ações adicionar, alterar quantidade e remover. Encaminhar a ação pertinente à Store API e devolver a sacola canônica. |
| `POST /api/checkout/entrega` | Atualizar endereço de visitante e selecionar as tarifas de envio por pacote. Aceitar endereço brasileiro e modalidade de entrega válida. |
| `POST /api/checkout` | Validar sessão, revisão de total e método elegível. Solicitar conclusão ao plugin privado. |
| `GET /api/checkout/confirmacao` | Recuperar recibo restrito à sessão e o estado do pedido no WooCommerce. |

- O Next guarda o `Cart-Token` válido e um identificador opaco de sessão em cookies `HttpOnly`, `SameSite=Lax` e `Secure` em HTTPS. Mutações verificam a origem, validam sua entrada e usam `no-store`. IDs de itens, variantes, frete e meio de pagamento são conferidos contra o WooCommerce. Valores e totais ficam em unidades menores de BRL conforme a API. O frontend formata a moeda para pt-BR.
- A entrega atualiza o cliente pela Store API e usa as tarifas por pacote retornadas pelo WooCommerce. Sem tarifa aplicável para todos os pacotes ou com destino fora da área aprovada, o checkout mantém o pedido aberto e mostra o bloqueio. O conjunto de meios de pagamento públicos é a interseção entre os elegíveis do Woo e os integrados e homologados no Next. A instalação inicial de homologação usa `flat_rate` e `bacs`.
- Enviar `expected_total` igual ao total revisado pelo visitante. Fixar uma versão do WooCommerce que implemente esse contrato e provar que uma alteração de total devolve a nova revisão antes de qualquer processamento. O Woo cuida da criação do pedido e do estado de pagamento.
- Para evitar duplicata, o plugin privado mantém uma tentativa ativa por sessão e sacola no MySQL. Reserva e atualização são atômicas. Vincular a tentativa ao pedido pelo hook de checkout da Store API antes do processamento do pagamento. Uma repetição da mesma tentativa retorna o estado existente. Uma interrupção com resultado incerto inicia a reconciliação pelo vínculo gravado, sem repetir automaticamente o envio ao pagamento. Uma tentativa confirmada como falha antes da cobrança pode ser substituída por ação explícita.
- A confirmação usa um recibo opaco associado à sessão. Ler número e estado do pedido no Woo somente no servidor. A página pública exibe o estado retornado e não expõe chaves de pedido ou dados de terceiros. Um pedido `on-hold` pela transferência nativa aparece como aguardando pagamento. A integração com cada método real deve provar também sua instrução, redirecionamento e retorno aplicáveis.

## Data Models

| Modelo | Dados e invariantes |
| --- | --- |
| Manifesto de obra | Chave de origem estável, slug, título, autoria, descrição, categoria, referências legadas, mídia aprovada e checksum. Um registro aprovado por obra. |
| Manifesto de variante | Chave estável, chave da obra, SKU, ID e URL legados disponíveis, tupla exata, modo comercial, preço aprovado quando vendável e dados logísticos disponíveis. Uma combinação concreta por variante. |
| Mapa da migração | Identidade Galax ou chave reconciliada, ID Woo da obra ou variante, URL de origem e destino público. Uma URL controlada aponta para uma ficha canônica. |
| Conteúdo da home | Texto editorial, ID da obra de abertura e IDs ordenados de destaques. Pertence à página publicada no WordPress. |
| Tentativa de checkout | Sessão opaca, chave da tentativa, identidade da sacola, hash do pedido revisado, estado, ID do pedido Woo quando conhecido e recibo restrito. Uma tentativa ativa por sessão e sacola. |
| Operação | Banco WordPress e pedidos em MySQL, mídia em volume Woo. A sacola segue a expiração do WooCommerce. |

## Error Handling Strategy

| Cenário | Resultado |
| --- | --- |
| Identidade, SKU ou mídia ambígua | Relatar o registro pendente. Os itens sem revisão ficam fora da publicação. |
| Busca sem correspondência ou ficha indisponível | Exibir estado vazio no catálogo e 404 para ficha inexistente ou não publicada. |
| Falha de uma mutação de sacola | Mostrar a causa e manter a última resposta confirmada quando o Woo estiver indisponível. |
| Sacola alterada enquanto o cliente revisa | Atualizar itens e total com a resposta do Woo e aguardar revisão explícita. |
| Frete ausente ou pagamento indisponível | Exibir a razão e impedir conclusão até o visitante rever o endereço, a seleção ou o método. |
| Timeout depois de enviar o pedido | Mostrar processamento e recuperar o resultado da tentativa existente. |
| Recibo inválido ou fora da sessão | Resposta sem dados do pedido, sem cache. |
| Revalidação indisponível | Recuperar por expiração do cache e registrar falha sem dados pessoais. |

## Infrastructure and Release

- **Compose:** definir Next.js, WordPress e MySQL com volumes nomeados, healthchecks e configuração por ambiente. Usar instalação automatizada para fixtures locais, sem levar dados e credenciais de teste à produção.
- **Railway:** dois Dockerfiles no monorepo e serviço MySQL separado. Fixar as versões testadas, usar rede privada entre serviços e publicar a vitrine em `pontoealma.com.br`. O subdomínio do CMS e suas rotas de mídia e administração serão configurados no projeto Railway. Persistir uploads em volume próprio e compartilhar somente o acesso necessário. Decisão de rollback, backups e teste de restauração pertencem à homologação.
- **Virada:** preparar redirecionamentos 301 a partir do mapa aprovado e publicar canonicals e sitemap no Next. Preservar os registros de e-mail do domínio. URLs do host provisório dependem de redirecionamento concedido pelo fornecedor. Vitrine, catálogo e checkout fazem uma única virada após dados comerciais e métodos reais aprovados. Evidências de Railway, DNS e fluxo real são coletadas em ambiente autorizado.

## Risks & Concerns

| Concern | Impact | Mitigation |
| --- | --- | --- |
| CSV Galax e fotos originais ainda indisponíveis | A assinatura dos campos e a cobertura real são desconhecidas. | Implementar um manifesto reconciliado. Validar mapeamento e mídia na amostra real antes da carga. |
| Preço ausente reduz visibilidade padrão de variantes | Opções de consulta podem desaparecer ou ganhar preço fictício. | Extender a Store API, manter a regra de compra no Woo e testar obras mistas e integralmente sob consulta. |
| Certos plugins de pagamento dependem do frontend nativo | Pode faltar dado, callback ou redirecionamento no checkout headless. | Usar adaptador por meio habilitado e provar o fluxo no sandbox do provedor antes da virada. |
| Resposta de checkout perdida ou evento repetido | Pedido ou cobrança pode parecer pendente ou ser submetido novamente. | Reservar tentativa durável, reconciliar estado e verificar a idempotência de cada método real. |
| Volumes e DNS são externos ao Compose | Testes locais não provam rede privada, persistência no Railway ou controle de domínio. | Reservar verificações reais para o ambiente autorizado e manter a virada pendente até evidência. |

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Sessão | API de mesmo domínio no Next.js e Cart-Token do Woo no servidor | Evita depender de cookies cross-origin e mantém Woo como fonte da sacola. |
| Testes | Vitest para lógica TypeScript, Playwright para jornadas e integração com Compose, WP-CLI para fixtures e inspeção Woo | O repositório nasce sem testes e precisa provar comportamento real de WordPress, Woo e checkout. |
| Revalidação | Evento de publicação mais TTL de recuperação | Atualiza a edição da galeria sem redeploy. |
| Fonte visual | Mídia da galeria e composição editorial própria | A loja Galax foi aprovada como referência de conteúdo e URLs. |

## Sources

- [WordPress REST API](https://developer.wordpress.org/rest-api/)
- [WooCommerce Store API](https://developer.woocommerce.com/docs/apis/store-api/)
- [Extensão dos produtos](https://developer.woocommerce.com/docs/apis/store-api/extending-store-api/available-endpoints-to-extend/#products)
- [Sessões WooCommerce](https://developer.woocommerce.com/docs/apis/store-api/cart-tokens/)
- [Checkout WooCommerce](https://developer.woocommerce.com/docs/apis/store-api/resources-endpoints/checkout/)
- [Railway volumes](https://docs.railway.com/volumes)

# Ponto e Alma Galeria v1 Tasks

## Execution Protocol

Executar com `tlc-spec-driven`. O orquestrador valida as tarefas, despacha lotes inteiros na ordem das dependências, acompanha as provas e reserva a verificação independente para outro agente. Cada tarefa inclui seus testes e um commit atômico. A aprovação das tarefas autoriza trabalho local e commits. Homologação externa e virada dependem da autorização e dos insumos correspondentes.

**Design**: `.specs/features/ponto-e-alma-v1/design.md`
**Status**: In Progress
**Approved**: 2026-11-27 - user: "começa as tarefas. vc é o orquestrador e use modelos mais baratos para execucao, como o luna, por exemplo. dps revisa e me apresenta"
**Build**: `pnpm --dir apps/web build; pnpm --dir apps/web typecheck; pnpm --dir apps/web lint`
**Run unit**: `pnpm --dir apps/web test:unit --reporter=verbose`
**Run system**: `pnpm --dir apps/web test:system --reporter=list`

O branch ainda não tem commits nem código de aplicação. A linha Build verifica a formatação no primeiro gate. T1 substitui essa linha por `pnpm --dir apps/web build; pnpm --dir apps/web typecheck; pnpm --dir apps/web lint` no mesmo commit do scaffold e executa os três comandos. Os comandos de teste e títulos esperados são contratos de implementação. As provas só ganham evidência depois de uma execução real.

## Test Coverage Matrix

> O repositório contém a spec aprovada e não tem suíte ou diretrizes de qualidade prévias. A proposta usa Vitest para lógica TypeScript e Playwright para integração com WooCommerce real via Docker Compose e para as jornadas públicas. As fixtures usam WP-CLI. As verificações no Railway e na virada exigem ambiente autorizado.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Normalização, consulta e elegibilidade | Unit | Regras aprovadas e conflitos por ID de critério. | `apps/web/tests/unit/` | `pnpm --dir apps/web test:unit --reporter=verbose` |
| WordPress/Woo, Store API e API do Next | Integração | Rota normal, conflito, isolamento, restauração de estado e erro do provedor quando aplicável. | `apps/web/tests/system/` | `pnpm --dir apps/web test:system --reporter=list` |
| Experiência pública | E2E de navegador | Caminhos aprovados, teclado, viewport de celular e desktop, falhas visíveis. | `apps/web/tests/system/` | `pnpm --dir apps/web test:system --reporter=list` |
| Configuração local e infraestrutura | Build e ensaio | Compose válido e serviços disponíveis. Evidência própria para o Railway. | `infra/` | `docker compose config --quiet`, suíte de sistema e ensaios autorizados |

## Gate Check Commands

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | Lógica sem dependência externa | `pnpm --dir apps/web test:unit --reporter=verbose` |
| Full | Incorpora rota, plugin ou comportamento público | Quick e `pnpm --dir apps/web test:system --reporter=list`. Durante a construção, executar o subconjunto já introduzido na tarefa e as provas anteriores aplicáveis. |
| Build | T1 e fechamento de fases | Comandos indicados na linha Build. |
| Release | Configuração de infraestrutura e virada | `docker compose config --quiet`, validação de configuração Railway e walkthrough de homologação quando autorizado. |

O projeto de testes liga os serviços locais com uma base isolada de fixtures e encerra a execução em falha. Cada teste tem `[ID-DO-CRITÉRIO]` no título. Os arquivos que implementam cada comportamento trazem os testes da tarefa no mesmo commit.

## Execution Plan

As fases executam em sequência. Dentro de cada fase, a ordem de aparição resolve tarefas sem dependência direta. Lotes propostos: Foundation + Catalog e WordPress, Public Storefront, Cart, Checkout e Deployment + Release. O lote de checkout recebe o modelo mais capaz. O verificador será um agente novo.

### Phase 1: Foundation

Modelo proposto: GPT-6.2-Sol.

```text
T1 -> T2
T2 -> T3
```

### Phase 2: Catalog and WordPress

Modelo proposto: GPT-6.2-Sol.

```text
T4 -> T5
T5 -> T6
T5 -> T7
T6 -> T7
T5 -> T8
```

### Phase 3: Public Storefront

Modelo proposto: GPT-6.2-Sol.

```text
T9 -> T10
T10 -> T11
T9 -> T13
T11 -> T13
T13 -> T14
T13 -> T15
```

### Phase 4: Cart

Modelo proposto: GPT-6.2-Astra.

```text
T16 -> T17
T17 -> T18
```

### Phase 5: Checkout

Modelo proposto: GPT-6.2-Astra.

```text
T19 -> T20
T19 -> T21
T20 -> T22
T21 -> T22
T19 -> T23
T20 -> T23
T22 -> T23
T22 -> T24
T23 -> T24
```

### Phase 6: Deployment and Release

Modelo proposto: GPT-6.2-Sol.

```text
T25 -> T26
T25 -> T28
T26 -> T28
T27 -> T28
```

## Task Breakdown

### Phase 1: Foundation

### T1: Inicializar o frontend e os comandos de verificação

**Where**: `apps/web`
**Depends on**: None
**Requirement**: OPS-01

**What**: Gerar o app Next.js em TS, Tailwind e o lockfile. Registrar os comandos de lint, typecheck, build, Vitest e Playwright. Com o scaffold presente, atualizar a linha Build para o comando final aprovado abaixo.

**Done when**:

- [x] Compilação, lint e tipos do scaffold. Testes ainda ausentes podem dar saída zero somente durante T1.
- [x] Gate Build passa para o escopo da tarefa.

**Tests**: compilação, lint e tipos
**Gate**: Build

### T2: Subir a composição local

**Where**: `compose.yaml`
**Depends on**: T1
**Requirement**: OPS-01

**What**: Definir Next, WordPress e MySQL. Fixar imagens testadas, healthchecks e volumes. O comando de subida documentado funciona com os valores de exemplo.

**Done when**:

- [x] Integração [OPS-01] inicia a composição e verifica os três serviços.
- [x] Gate Full passa para o escopo da tarefa.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T3: Provisionar o WooCommerce local de homologação

**Where**: `infra/wp-local`
**Depends on**: T2
**Requirement**: OPS-01, CHK-01, CHK-02, CHK-05

**What**: Automatizar a instalação Woo com WP-CLI e dados sintéticos. Fixar uma versão que aceite expected_total e ativar checkout visitante, BRL, envio BR por tarifa fixa e transferência de teste.

**Done when**:

- [x] Integração verifica Woo ativo e as configurações publicadas, sem aproveitar credenciais de produção.
- [x] Gate Full passa para o escopo da tarefa.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### Phase 2: Catalog and WordPress

### T4: Normalizar o manifesto de migração

**Where**: `tools/galax-manifest`
**Depends on**: T3
**Requirement**: MIG-02, MIG-04, MIG-05

**What**: Ler CSV UTF-8 por mapeamento explícito de cabeçalhos e gerar o manifesto aprovado mais relatório. Preservar tuplas e bloquear chaves conflitantes, SKU duplicado e mídia sem vínculo.

**Done when**:

- [x] Vitest [MIG-04] com três conflitos isolados e um registro válido.
- [x] Gate Quick passa para o escopo da tarefa.

**Tests**: unit
**Gate**: Quick

### T5: Importar o manifesto aprovado via WooCommerce CRUD

**Where**: `wp/ponto-alma/import`
**Depends on**: T4
**Requirement**: MIG-01, MIG-02, MIG-03, MIG-05, MIG-06

**What**: Aplicar manifesto por chaves persistidas, anexos por checksum e rascunho até completar cada item. Registrar mapa de origem e destino.

**Done when**:

- [x] Integração [MIG-01], [MIG-02], [MIG-03], [MIG-05] e [MIG-06] importa o piloto 2× e compara IDs, variantes, URLs e imagem publicada; também rejeita paths fora da raiz autorizada e checksum divergente.
- [x] Gate Full passa para o escopo da tarefa. Playwright 3/3; Vitest 8/8; Build, typecheck e lint aprovados.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T6: Publicar variantes sob consulta na Store API

**Where**: `wp/ponto-alma/catalog/public-product.php`
**Depends on**: T5
**Requirement**: WEB-06, CART-06

**What**: Expor opções editoriais de consulta na extensão da Store API sem campo financeiro. Obras mistas e inteiramente sob consulta aparecem no catálogo.

**Done when**:

- [x] Contrato Woo verifica uma obra mista, uma integralmente sob consulta e uma variante em revisão; autoria pública consta no mesmo contrato e a extensão não expõe preço.
- [x] Gate Full passa para o escopo da tarefa. Playwright 4/4; Vitest 8/8; typecheck, lint e PHP lint aprovados.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T7: Bloquear a compra de variante sem aprovação

**Where**: `wp/ponto-alma/catalog/purchasability.php`
**Depends on**: T5, T6
**Requirement**: CART-05

**What**: Aplicar a regra comercial em WooCommerce e preservar indisponibilidade de estoque. Bloquear inclusão de preço não aprovado e modalidade consulta.

**Done when**:

- [x] Integração [CART-05] tenta incluir pela Store API uma variante sob consulta, uma com preço não aprovado e uma aprovada sem estoque; o erro deixa no carrinho o item previamente aprovado, sem alterar ID, SKU ou quantidade.
- [x] Gate Full passa para o escopo da tarefa. Playwright 5/5 no projeto padrão; Vitest 8/8; typecheck, lint e PHP lint aprovados.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T8: Expor a edição da home no WordPress

**Where**: `wp/ponto-alma/editorial/home.php`
**Depends on**: T5
**Requirement**: WEB-01, WEB-02, WEB-04

**What**: Adicionar campos autenticados de texto, obra de abertura e IDs ordenados de destaques. Publicar os campos no REST e rejeitar referências que não são obras publicáveis.

**Done when**:

- [x] Prova de sistema usa login de editor, altera campos pela metabox, lê a revisão pela REST pública, rejeita referências de rascunho e variante e preserva a seleção válida anterior.
- [x] Gate Full passa para o escopo da tarefa. Playwright 6/6 no projeto padrão; Vitest 8/8; typecheck, lint e PHP lint aprovados.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### Phase 3: Public Storefront

### T9: Implementar a consulta pública de catálogo

**Where**: `apps/web/src/catalog/query.ts`
**Depends on**: T5, T6
**Requirement**: WEB-05, WEB-06

**What**: Carregar apenas obras publicadas no servidor e combinar categoria e correspondência normalizada por título. Normalizar IDs e atributos da Store API.

**Done when**:

- [x] Vitest [WEB-05] verifica título, categoria e ausência de resultados; Quick 11/11 aprovado.
- [x] Gate Quick passa para o escopo da tarefa.

**Tests**: unit
**Gate**: Quick

### T10: Renderizar a página da loja

**Where**: `apps/web/src/app/loja/page.tsx`
**Depends on**: T9
**Requirement**: WEB-05, WEB-08

**What**: Renderizar grade, busca, controles de categoria e estado vazio, com links canônicos para fichas.

**Done when**:

- [x] E2E exercita busca com acento, filtro simultâneo, estado vazio e submissão por teclado; Playwright 7/7 aprovado.
- [x] Gate Full passa para o escopo da tarefa; Vitest 12/12 e Playwright 7/7.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T11: Renderizar a ficha e o seletor de formatos

**Where**: `apps/web/src/app/loja/[slug]`
**Depends on**: T10, T7
**Requirement**: WEB-06, CART-06

**What**: Renderizar dados e tuplas aprovadas. Cada seleção mostra o estado de compra ou abre a consulta com a obra e o formato. A ficha usa contrato de ação de compra até conectar a sacola.

**Done when**:

- [x] E2E [WEB-06] e [CART-06] verifica tuplas exatas, compra elegível, indisponibilidade de estoque e mensagem de consulta com formato selecionado; Playwright 8/8 aprovado.
- [x] Gate Full passa para o escopo da tarefa; Vitest 12/12 e Playwright 8/8.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T12: Renderizar as quatro páginas institucionais

**Where**: `apps/web/src/app/[pagina]/page.tsx`
**Depends on**: T1, T8
**Requirement**: MIG-07

**What**: Ler só os slugs institucionais previstos no WordPress, renderizar documento publicado e retornar 404 para ausências.

**Done when**:

- [x] E2E [MIG-07] abre as quatro URLs, compara textos/links/lista, remove conteúdo ativo e retorna 404 para páginas protegidas/fora da lista; Playwright 9/9 aprovado.
- [x] Gate Full passa para o escopo da tarefa; Vitest 13/13 e Playwright 9/9.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T13: Renderizar abertura e destaques da home

**Where**: `apps/web/src/app/page.tsx`
**Depends on**: T8, T9, T11
**Requirement**: WEB-01, WEB-02, WEB-03

**What**: Usar os campos editoriais, mostrar obra e CTA na abertura e destacar obras imediatamente depois.

**Done when**:

- [x] E2E [WEB-01], [WEB-02] e [WEB-03] em celular (390×844) e desktop confere conteúdo, CTA, ordem e destino.
- [x] Gate Full passa para o escopo da tarefa: Vitest 15/15, Playwright 10/10, typecheck, lint e Compose aprovados.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T14: Revalidar a home após publicação

**Where**: `apps/web/src/editorial/revalidation`
**Depends on**: T8, T13
**Requirement**: WEB-04

**What**: Conectar a publicação do WordPress ao token autenticado do Next, atualizar tags e manter o TTL de recuperação.

**Done when**:

- [x] E2E [WEB-04] aquece o cache, confirma que alteração direta ainda não publicada mantém o texto anterior e observa a home atualizar após publicação pela REST autenticada, sem reiniciar o Next.
- [x] Gate Full passa para o escopo da tarefa: Vitest 15/15, Playwright 11/11, typecheck, lint, PHP lint e Compose aprovados.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T15: Animar a home com movimento reduzido

**Where**: `apps/web/src/editorial/motion.tsx`
**Depends on**: T13
**Requirement**: WEB-07, WEB-08

**What**: Aplicar GSAP à abertura e aos destaques, com limpeza ao desmontar e conteúdo acessível sob preferência de movimento reduzido.

**Done when**:

- [x] E2E [WEB-07]/[WEB-08] observa animação GSAP sob preferência normal, alterna para movimento reduzido, confirma conteúdo visível e ativa a loja por Tab e Enter.
- [x] Gate Full passa para o escopo da tarefa: Vitest 15/15, Playwright 12/12, typecheck, lint, PHP lint e Compose aprovados.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### Phase 4: Cart

### T16: Manter uma sessão Woo por navegador

**Where**: `apps/web/src/commerce/session.ts`
**Depends on**: T3, T11
**Requirement**: CART-03, CART-04

**What**: Recuperar ou criar sessão usando Cart-Token e cookie de mesma origem. Isolar respostas privadas de cache.

**Done when**:

- [x] Integração [CART-03] e [CART-04] usa recarga e dois contextos de navegador e confere cookies privados e respostas sem cache.
- [x] Gate Full aprovado. Vitest 15/15 e Playwright 13/13.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T17: Expor mutações da sacola pela API Next

**Where**: `apps/web/src/app/api/sacola/route.ts`
**Depends on**: T7, T16
**Requirement**: CART-01, CART-02, CART-07

**What**: Validar ações de adicionar, alterar ou remover, chamar a Store API e devolver o estado canônico ou o erro apresentado pelo fluxo.

**Done when**:

- [x] Integração [CART-01], [CART-02] e [CART-07] verifica origem, formato da entrada, alterações permitidas e rejeições de compra e quantidade sem perda de itens.
- [x] Gate Full aprovado. Vitest 15/15, Playwright 14/14, verificação de tipos e lint.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T18: Conectar a sacola à ficha e à navegação

**Where**: `apps/web/src/app/sacola`
**Depends on**: T11, T17
**Requirement**: CART-01, CART-02, CART-07, WEB-08

**What**: Conectar os controles da ficha e da sacola à API. Renderizar recálculo, vazia, erro e o link para continuar ao checkout.

**Done when**:

- [x] E2E de 390 px percorre ficha e sacola por teclado, confirma isolamento, recálculo, rejeição do Woo, recuperação de falha de conexão, foco após remoção e estado vazio.
- [x] Gate Full aprovado. Vitest 15/15, Playwright 15/15, build, tipos, lint e Compose.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### Phase 5: Checkout

### T19: Atualizar o endereço e selecionar entrega

**Where**: `apps/web/src/app/api/checkout/entrega/route.ts`
**Depends on**: T18
**Requirement**: CHK-02, CHK-03, CHK-04

**What**: Persistir endereço brasileiro na sessão Woo, expor tarifas por pacote e exigir seleção aplicável antes de finalizar.

**Done when**:

- [x] E2E [CHK-02], [CHK-03] e [CHK-04] confirma tarifa em BRL, mudança de destino, CEP sem cobertura, rejeição de destino estrangeiro e ausência de retirada.
- [x] Full aprovado com 16/16 no Playwright, 15/15 no Vitest, verificação de tipos e lint.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T20: Selecionar meios de pagamento compatíveis

**Where**: `apps/web/src/commerce/payment-methods.ts`
**Depends on**: T19
**Requirement**: CHK-05

**What**: Expor somente a interseção entre métodos elegíveis do Woo e integrações habilitadas no Next. Usar transferência nativa na fixture.

**Done when**:

- [x] Vitest [CHK-05] prova a interseção e que um método indisponível não pode ser selecionado.
- [x] Gate Quick passou com Vitest 18/18. Playwright cumulativo 16/16, tipos e lint aprovados.

**Tests**: unit
**Gate**: Quick

### T21: Reservar e recuperar a tentativa de checkout

**Where**: `wp/ponto-alma/checkout/attempts.php`
**Depends on**: T3, T19
**Requirement**: CHK-07, CHK-10

**What**: Persistir versão atômica da tentativa ativa por sessão e sacola. Registrar hash da revisão e vínculo do pedido antes do gateway. Readquirir recibo sem abrir nova tentativa em resultado incerto.

**Done when**:

- [x] Integração [CHK-07] disputa duas submissões e perde a primeira resposta, observando um pedido e o mesmo recibo.
- [x] Gate Full passou com Playwright 17/17, Vitest 18/18, tipos, lint, PHP lint e Compose.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T22: Finalizar a compra pela Store API

**Where**: `apps/web/src/app/api/checkout/route.ts`
**Depends on**: T20, T21
**Requirement**: CHK-06, CHK-07, CHK-08, CHK-11

**What**: Ligar o pedido revisado ao plugin, enviar expected_total, tratar divergência e rejeição, e devolver a confirmação autorizada.

**Done when**:

- [x] Integração [CHK-08] e [CHK-11] força rejeição do Woo e alteração de total antes do pagamento.
- [x] Gate Full passou com Playwright 19/19, Vitest 18/18, tipos, lint, PHP lint e Compose. A prova focada confirmou recuperação por UUID após descarte do Cart-Token.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T23: Renderizar o checkout como visitante

**Where**: `apps/web/src/app/checkout/page.tsx`
**Depends on**: T18, T19, T20, T22
**Requirement**: CHK-01, CHK-02, CHK-03, CHK-05, WEB-08

**What**: Conectar endereço, tarifas, meio de pagamento, revisão e envio. Mostrar erro, processamento e link de retorno com elementos de formulário acessíveis.

**Done when**:

- [x] E2E [CHK-01] conclui o fluxo como visitante. [WEB-08] percorre vitrine, sacola e checkout por teclado.
- [x] Gate Full passou com Playwright 20/20, Vitest 18/18, tipos e lint. A jornada de 390 px efetuou a compra por teclado e recuperou a resposta perdida por leitura.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T24: Exibir a confirmação privada

**Where**: `apps/web/src/app/checkout/confirmacao`
**Depends on**: T22, T23
**Requirement**: CHK-06, CHK-09, CHK-10

**What**: Exibir número e situação obtidos do Woo com o recibo vinculado à sessão. Tratar transferência pendente e acesso sem autorização.

**Done when**:

- [x] E2E [CHK-06], [CHK-09] e [CHK-10] compara o painel, recarrega e tenta acesso em outra sessão.
- [x] Gate Full passou com Playwright 21/21 e Vitest 18/18. Build, tipos, lint, PHP lint e Compose aprovados.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### Phase 6: Deployment and Release

### T25: Definir os serviços e os volumes de produção

**Where**: `infra/railway`
**Depends on**: T2, T24
**Requirement**: OPS-02, OPS-03

**What**: Definir Dockerfiles e mapeamento dos serviços e volumes, rede privada e checks de saúde. Documentar o subdomínio do CMS e variáveis por ambiente.

**Done when**:

- [x] Validar configuração localmente. As provas [OPS-02] e [OPS-03] exigem acesso autorizado ao Railway.
- [x] Gate Release passa para o escopo local da tarefa.

**Evidência local**: Compose validado e primeiro boot dos três serviços em 3012/8092 com WooCommerce 11.3.1. Ambos os Dockerfiles construídos. Em 3013/8093, o frontend e o Apache responderam aos checks HTTP, Next acessou a Store API na rede privada local e o mesmo upload continuou legível após reiniciar o CMS (SHA-256 `6717084cc6c0449c8e584adde47b7bc3733e5a0348f387163b9d097df62a11d8`).

**Tests**: configuração e walkthrough com evidência
**Gate**: Release

### T26: Definir e ensaiar a recuperação

**Where**: `infra/backup`
**Depends on**: T25
**Requirement**: OPS-04

**What**: Documentar backup consistente e restauração isolada de banco e mídia. Ensaiar com registros de validação e comparar a mídia recuperada.

**Done when**:

- [x] Prova [OPS-04] registra o procedimento executado e a comparação por identificadores e checksums.
- [x] Gate Release passa para o escopo da tarefa.

**Evidência local**: [OPS-04 em Backup e recuperação](../../../infra/backup/README.md#evidência-ops-04).

**Tests**: configuração e walkthrough com evidência
**Gate**: Release

### T27: Servir os redirecionamentos legados

**Where**: `apps/web/src/routing/legacy.ts`
**Depends on**: T5, T10, T12
**Requirement**: OPS-05

**What**: Usar o mapa aprovado para responder 301 com URL canônica, incluindo obras e páginas. A lista real do host legado depende do domínio controlado.

**Done when**:

- [x] E2E [OPS-05] confirma HTTP 301, destinos canônicos e sitemap com a fixture. O mapa real continua pendente de aprovação.
- [x] Gate Full aprovado com Playwright 22/22, Vitest 18/18, tipos e lint.

**Tests**: integração ou E2E co-localizado
**Gate**: Full

### T28: Preparar a virada conjunta

**Where**: `docs/release`
**Depends on**: T25, T26, T27, T24
**Requirement**: OPS-06

**What**: Documentar catálogo e condições aprovadas, comprovação de cada método real, janela de DNS e rollback. A execução da virada depende de autorização.

**Done when**:

- [ ] A prova [OPS-06] reúne resultados do fluxo real em homologação e a evidência da virada autorizada.
- [x] A preparação local registra insumos, testes no Railway, janela conjunta e reversão em `docs/release/README.md`.

**Tests**: configuração e walkthrough com evidência
**Gate**: Release

## Checks

**C1** - WHEN o lote aprovado é importado THEN o WooCommerce SHALL criar uma ficha por obra com identidade aprovada na tabela de migração. (MIG-01, AC 1)
Proof: run system | ✓ [MIG-01]

**C2** - WHEN uma ficha é importada THEN o WooCommerce SHALL cadastrar exatamente as combinações de atributos aprovadas para essa obra. (MIG-02, AC 2)
Proof: run system | ✓ [MIG-02]

**C3** - WHEN o mesmo lote é importado novamente THEN o importador SHALL atualizar os registros vinculados pelos identificadores estáveis, com a mesma contagem de fichas e variantes. (MIG-03, AC 3)
Proof: run system | ✓ [MIG-03]

**C4** - IF um registro tem identidade ambígua, SKU duplicado ou mídia obrigatória sem associação aprovada THEN o importador SHALL manter o registro em revisão e indicar a divergência no relatório. (MIG-04, AC 4)
Proof: run unit | ✓ [MIG-04]

**C5** - WHEN um registro de origem é importado THEN a tabela de migração SHALL ligar o ID, SKU e URL legados disponíveis à obra ou variante correspondente no WooCommerce. (MIG-05, AC 5)
Proof: run system | ✓ [MIG-05]

**C6** - WHEN uma obra com imagem aprovada é publicada THEN a ficha pública SHALL carregar a cópia migrada da imagem pelo novo ambiente. (MIG-06, AC 6)
Proof: run system | ✓ [MIG-06]

**C7** - WHEN os textos institucionais são aprovados THEN o site SHALL publicar Quem Somos, Contato, Trocas e Devoluções e Privacidade a partir do WordPress. (MIG-07, AC 7)
Proof: run system | ✓ [MIG-07]
Proof: run unit | ✓ [MIG-07]

**C8** - WHEN a home com conteúdo publicado é aberta THEN o site SHALL mostrar a obra de abertura, o texto editorial publicado e um link visível para a loja. (WEB-01, AC 1)
Proof: run system | ✓ [WEB-01]

**C9** - WHEN a home com destaques publicados é aberta THEN o site SHALL apresentar as obras selecionadas na seção imediatamente seguinte à abertura. (WEB-02, AC 2)
Proof: run system | ✓ [WEB-02]

**C10** - WHEN o visitante aciona um destaque THEN o site SHALL abrir a ficha pública da obra correspondente. (WEB-03, AC 3)
Proof: run system | ✓ [WEB-03]

**C11** - WHEN a editora publica mudanças válidas na abertura ou nos destaques THEN o frontend SHALL exibir o conteúdo atualizado após a revalidação, sem redeploy. (WEB-04, AC 4)
Proof: run system | ✓ [WEB-04]

**C12** - WHEN o visitante busca pelo título ou navega por uma categoria THEN o catálogo SHALL mostrar as obras publicadas que correspondem à consulta ou informar que não há resultados. (WEB-05, AC 5)
Proof: run unit | ✓ [WEB-05]
Proof: run system | ✓ [WEB-05]

**C13** - WHEN o visitante abre uma ficha publicada THEN o site SHALL exibir título, mídia aprovada, descrição e autoria quando cadastradas, atributos aplicáveis e opções disponíveis da obra. (WEB-06, AC 6)
Proof: run system | ✓ [WEB-06]

**C14** - WHILE a preferência de movimento reduzido está ativa o site SHALL apresentar conteúdo e controles sem animações não essenciais. (WEB-07, AC 7)
Proof: run system | ✓ [WEB-07]

**C15** - WHEN o visitante navega por teclado THEN vitrine, sacola e checkout SHALL disponibilizar os controles interativos com foco visível e nomes acessíveis. (WEB-08, AC 8)
Proof: run system | ✓ [WEB-08]

**C16** - WHEN o visitante adiciona uma variante vendável THEN a sacola SHALL mostrar a variante e a quantidade aceitas pelo WooCommerce. (CART-01, AC 1)
Proof: run system | ✓ [CART-01]

**C17** - WHEN o visitante atualiza a quantidade ou remove um item THEN a sacola SHALL refletir o estado retornado pelo WooCommerce. (CART-02, AC 2)
Proof: run system | ✓ [CART-02]

**C18** - WHEN o visitante recarrega a sacola com a mesma sessão válida THEN o site SHALL recuperar os itens persistidos no WooCommerce. (CART-03, AC 3)
Proof: run system | ✓ [CART-03]

**C19** - WHEN uma segunda sessão de navegador abre a sacola pela primeira vez THEN o site SHALL apresentar uma sacola vazia para essa sessão. (CART-04, AC 4)
Proof: run system | ✓ [CART-04]

**C20** - WHILE uma variante não tem preço comercial aprovado o WooCommerce SHALL recusar sua inclusão na sacola. (CART-05, AC 5)
Proof: run system | ✓ [CART-05]

**C21** - WHEN o visitante aciona a consulta de uma variante sob orçamento THEN o site SHALL abrir o WhatsApp com obra e formato selecionado na mensagem. (CART-06, AC 6)
Proof: run system | ✓ [CART-06]

**C22** - IF o WooCommerce rejeita uma inclusão ou alteração de item THEN a sacola SHALL preservar o último estado confirmado e mostrar o motivo que impede a alteração. (CART-07, AC 7)
Proof: run system | ✓ [CART-07]

**C23** - WHEN um visitante com itens na sacola abre o checkout THEN o site SHALL permitir preencher o pedido como visitante em português do Brasil. (CHK-01, AC 1)
Proof: run system | ✓ [CHK-01]

**C24** - WHEN o visitante informa ou altera o endereço brasileiro THEN o checkout SHALL mostrar os métodos de entrega e valores devolvidos pelo WooCommerce em BRL. (CHK-02, AC 2)
Proof: run system | ✓ [CHK-02]

**C25** - IF o endereço está fora do Brasil ou não recebe uma modalidade configurada THEN o checkout SHALL explicar a indisponibilidade e bloquear o envio do pedido. (CHK-03, AC 3)
Proof: run system | ✓ [CHK-03]

**C26** - WHILE o visitante seleciona a entrega o checkout SHALL manter a opção de retirada indisponível. (CHK-04, AC 4)
Proof: run system | ✓ [CHK-04]

**C27** - WHEN o visitante chega ao pagamento THEN o checkout SHALL mostrar apenas meios habilitados, compatíveis e elegíveis para o pedido. (CHK-05, AC 5)
Proof: run unit | ✓ [CHK-05]

**C28** - WHEN o WooCommerce aceita a finalização THEN o site SHALL apresentar a confirmação com o número e a situação do pedido devolvidos pela integração. (CHK-06, AC 6)
Proof: run system | ✓ [CHK-06]

**C29** - IF o envio do mesmo checkout é acionado mais de uma vez enquanto a finalização está em andamento THEN a jornada SHALL resultar em no máximo um pedido para a mesma tentativa. (CHK-07, AC 7)
Proof: run system | ✓ [CHK-07]

**C30** - IF o WooCommerce rejeita a finalização THEN o checkout SHALL explicar a falha sem apresentar confirmação de pedido. (CHK-08, AC 8)
Proof: run system | ✓ [CHK-08]

**C31** - WHILE o WooCommerce informa pagamento pendente o site SHALL apresentar o pedido como aguardando pagamento. (CHK-09, AC 9)
Proof: run system | ✓ [CHK-09]

**C32** - IF alguém abre a confirmação sem comprovar acesso ao pedido THEN o site SHALL retornar uma resposta sem dados do cliente ou do pedido. (CHK-10, AC 10)
Proof: run system | ✓ [CHK-10]

**C33** - IF o WooCommerce devolve um total diferente do que o visitante revisou THEN o checkout SHALL mostrar o valor atualizado e aguardar nova confirmação. (CHK-11, AC 11)
Proof: run system | ✓ [CHK-11]

**C34** - WHEN a equipe inicia o ambiente local a partir de um checkout limpo do repositório THEN o fluxo documentado com Docker Compose SHALL disponibilizar o frontend, o WordPress e o MySQL. (OPS-01, AC 1)
Proof: run system | ✓ [OPS-01]

**C35** - WHEN a versão homologada é implantada no Railway THEN o ambiente SHALL executar frontend, WordPress e MySQL como serviços distintos e manter as conexões internas em rede privada. (OPS-02, AC 2)
Proof: walk - No ambiente Railway autorizado, conferir os três serviços ativos e a conexão interna da aplicação com o CMS e o banco.

**C36** - WHEN ocorre um redeploy no Railway THEN as obras, mídias e pedidos gravados antes do redeploy SHALL continuar disponíveis. (OPS-03, AC 3)
Proof: walk - No Railway autorizado, registrar obra, mídia e pedido de teste antes do redeploy e provar que os mesmos registros continuam acessíveis depois.

**C37** - WHEN a equipe restaura o backup no ambiente de validação THEN o ambiente SHALL recuperar os registros de banco e as mídias incluídos no backup. (OPS-04, AC 4)
Proof: walk - Restaurar o backup no ambiente de validação isolado, comparar os identificadores do banco e os checksums das mídias.
Restauração executada em ambiente local isolado, com conferência de registros e checksums de mídia. Evidências em [Backup e restauração](../../../infra/backup/README.md).

**C38** - WHEN um visitante abre uma URL antiga com redirecionamento acordado e sob controle da galeria THEN o novo ambiente SHALL responder com redirecionamento HTTP 301 para a ficha ou página correspondente. (OPS-05, AC 5)
Proof: run system | ✓ [OPS-05]
A prova local usa uma URL de teste. A homologação depende do mapa de URLs aprovado e executado no domínio sob controle da galeria.

**C39** - WHEN o domínio público é liberado THEN a vitrine e o checkout SHALL entrar no ar na mesma virada, após aprovação do catálogo, da configuração real de frete e de um pedido de homologação por meio real de pagamento escolhido. (OPS-06, AC 6)
Proof: walk - Conferir catálogo e regras aprovados, evidência de um pedido por meio de pagamento real, fretes configurados e vitrine mais checkout no mesmo evento de publicação autorizado.

## Handoff

**Settled mid-build**: nenhuma decisão de execução ainda.
**Dispatched**: exec_fundacao_catalogo para T1–T8, GPT-6-Luna, a partir da aprovação inicial no branch codex/ponto-e-alma-v1. Retornou após bloqueio de disco durante T5. Em 2026-11-28, exec_catalogo_retomada (GPT-6-Luna) retomou T5–T8 no HEAD 888a0c3 com a implementação parcial de T5 preservada; T5–T8 concluídas em commits atômicos e revisadas no HEAD 8da37fc. Em 2026-11-28, exec_vitrine (GPT-6-Luna) concluiu T9–T15 e a revisão independente confirmou o fechamento no HEAD 513a38d. Em 2026-11-28, exec_sacola (GPT-6.2-Sol) concluiu T16–T18 e a revisão independente confirmou o fechamento no HEAD 7440f27. Em 2026-11-28, exec_checkout (GPT-6.2-Astra) iniciou T19 e atingiu o limite de uso durante o teste. O orquestrador concluiu e revisou T19 no commit 1c8c007. exec_checkout_retomada (GPT-6.2-Sol) concluiu T20–T24 no HEAD 4817b00 e entregou o gate de checkout local. exec_operacao_local (GPT-6.2-Sol) concluiu T25 em 81fb9a0 e T26 em aeee123. O orquestrador retomou os arquivos preservados e revisou T27 em 2026-11-29.
**Walked**: o E2E de sacola percorreu a ficha sintética em `/loja/pa-t11-work` até `/sacola` a 390 px. Confirmou formato, recarga, isolamento, recálculo, recusa de estoque, recuperação por leitura e remoção até o estado vazio. O E2E de checkout partiu de /loja, adicionou a mesma variante e percorreu sacola e checkout por teclado em 390 px. A tarifa fixa brasileira e a transferência de teste produziram um pedido de R$ 145,00, com entrega de R$ 25,00, no estado aguardando pagamento. O recibo manteve número e situação na recarga da sessão original, e uma sessão separada recebeu confirmação indisponível. O ensaio local de recuperação conferiu banco, mídia e 12 checksums em destino isolado. A prova local dos redirecionamentos validou HTTP 301, canonicals e sitemap. As provas OPS-02, OPS-03 e OPS-06 aguardam homologação e virada autorizadas.

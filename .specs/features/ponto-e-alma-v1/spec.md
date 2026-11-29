# Ponto e Alma Galeria v1 Specification

**Approved**: 2026-11-23 - user: "aprovado"

## Problem Statement

A galeria precisa migrar seus produtos e conteúdo do Galax para um site novo. A vitrine atual mistura fichas e variantes no catálogo público e exibe preços que ainda precisam de confirmação. A v1 reúne uma experiência editorial, consulta por obra e uma jornada de compra operada pelo WooCommerce.

## Goals

- Publicar uma vitrine editorial com acesso direto à loja, conteúdo editável e uma ficha por obra aprovada.
- Validar uma jornada de compra como visitante, da seleção de uma variante até o pedido no painel WooCommerce.
- Publicar catálogo e checkout em uma única virada com redirecionamentos testados e dados persistentes.

## Out of Scope

| Item | Limite |
| --- | --- |
| Dados históricos | A migração cobre catálogo, mídia e conteúdo público. Clientes, pedidos anteriores e avaliações permanecem sob a guarda da galeria. |
| Contas | A v1 usa checkout como visitante. Autenticação de clientes e área de pedidos ficam fora desta entrega. |
| Operação comercial | A v1 cobre entregas no Brasil sem retirada. O processo fiscal continua com a galeria. |
| Serviços de terceiros | Provedores, credenciais e tabelas reais de frete são definidos pela galeria e homologados antes da virada. |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Direção visual | Exposição editorial. O Galax fornece conteúdo, catálogo e URLs. | O usuário escolheu uma experiência visual nova e o legado como referência de conteúdo. | y |
| Edição | Editar obra de abertura, texto e seleção de destaques no WordPress. | Decisão Conteúdo e destaques. | y |
| Frontend | Next.js App Router, TypeScript, Tailwind CSS e GSAP. Páginas, loja, sacola e checkout são públicos no Next.js. | Stack e checkout headless escolhidos pelo usuário. | y |
| Fonte dos dados | WordPress REST API para conteúdo e WooCommerce Store API para catálogo e compra. WooCommerce é a fonte de preços, estoque, totais e pedidos. | Mantém a operação no painel escolhido e renderiza a experiência no Next.js. | y |
| Compra ou consulta | Checkout para variantes vendáveis com preço aprovado. Consulta por WhatsApp para exceções. | Decisão Compra e consulta. | y |
| Virada | Publicar vitrine, catálogo e checkout na mesma data. | O usuário respondeu Publicar tudo junto. | y |
| Ambiente | Docker Compose local e Railway em produção. | A seed escolheu Compose entre as opções locais indicadas pelo usuário. | y |
| Tamanhos de referência | Verificar as telas públicas em 390 px e 1440 px, ambos com conteúdo navegável. | Os tamanhos são amostras de celular e desktop para a homologação da direção editorial. | n |

**Open questions:** none para a definição da v1. Os insumos da virada são o CSV do Galax, as fotos originais, a tabela comercial aprovada, a configuração real de frete e pagamento e o acesso autorizado ao domínio.

## User Stories

### P1: Migrar catálogo e conteúdo

**User Story**

Como editora, quero revisar os dados migrados para publicar o acervo com os formatos, imagens e preços corretos.

**Acceptance Criteria**
1. WHEN o lote aprovado é importado THEN o WooCommerce SHALL criar uma ficha por obra com identidade aprovada na tabela de migração. **MIG-01**
2. WHEN uma ficha é importada THEN o WooCommerce SHALL cadastrar exatamente as combinações de atributos aprovadas para essa obra. **MIG-02**
3. WHEN o mesmo lote é importado novamente THEN o importador SHALL atualizar os registros vinculados pelos identificadores estáveis, com a mesma contagem de fichas e variantes. **MIG-03**
4. IF um registro tem identidade ambígua, SKU duplicado ou mídia obrigatória sem associação aprovada THEN o importador SHALL manter o registro em revisão e indicar a divergência no relatório. **MIG-04**
5. WHEN um registro de origem é importado THEN a tabela de migração SHALL ligar o ID, SKU e URL legados disponíveis à obra ou variante correspondente no WooCommerce. **MIG-05**
6. WHEN uma obra com imagem aprovada é publicada THEN a ficha pública SHALL carregar a cópia migrada da imagem pelo novo ambiente. **MIG-06**
7. WHEN os textos institucionais são aprovados THEN o site SHALL publicar Quem Somos, Contato, Trocas e Devoluções e Privacidade a partir do WordPress. **MIG-07**

**Independent Test**

Importar duas vezes o lote aprovado de Lagoa, Paisagem Lagoa e Dedo de Deus. Comparar as fichas, SKUs e opções com a base de origem.

### P1: Explorar e editar a vitrine

**User Story**

Como visitante, quero descobrir obras e abrir fichas pelo catálogo. Como editora, quero destacar obras sem alterar o código.

**Acceptance Criteria**
1. WHEN a home com conteúdo publicado é aberta THEN o site SHALL mostrar a obra de abertura, o texto editorial publicado e um link visível para a loja. **WEB-01**
2. WHEN a home com destaques publicados é aberta THEN o site SHALL apresentar as obras selecionadas na seção imediatamente seguinte à abertura. **WEB-02**
3. WHEN o visitante aciona um destaque THEN o site SHALL abrir a ficha pública da obra correspondente. **WEB-03**
4. WHEN a editora publica mudanças válidas na abertura ou nos destaques THEN o frontend SHALL exibir o conteúdo atualizado após a revalidação, sem redeploy. **WEB-04**
5. WHEN o visitante busca pelo título ou navega por uma categoria THEN o catálogo SHALL mostrar as obras publicadas que correspondem à consulta ou informar que não há resultados. **WEB-05**
6. WHEN o visitante abre uma ficha publicada THEN o site SHALL exibir título, mídia aprovada, descrição e autoria quando cadastradas, atributos aplicáveis e opções disponíveis da obra. **WEB-06**
7. WHILE a preferência de movimento reduzido está ativa o site SHALL apresentar conteúdo e controles sem animações não essenciais. **WEB-07**
8. WHEN o visitante navega por teclado THEN vitrine, sacola e checkout SHALL disponibilizar os controles interativos com foco visível e nomes acessíveis. **WEB-08**

**Independent Test**

Publicar outra obra de abertura e outros destaques no WordPress. Abrir a home e seguir um destaque até sua ficha em celular e desktop.

### P1: Selecionar variantes e manter a sacola

**User Story**

Como visitante, quero escolher o formato disponível da obra e revisar minha seleção antes de comprar ou pedir orçamento.

**Acceptance Criteria**
1. WHEN o visitante adiciona uma variante vendável THEN a sacola SHALL mostrar a variante e a quantidade aceitas pelo WooCommerce. **CART-01**
2. WHEN o visitante atualiza a quantidade ou remove um item THEN a sacola SHALL refletir o estado retornado pelo WooCommerce. **CART-02**
3. WHEN o visitante recarrega a sacola com a mesma sessão válida THEN o site SHALL recuperar os itens persistidos no WooCommerce. **CART-03**
4. WHEN uma segunda sessão de navegador abre a sacola pela primeira vez THEN o site SHALL apresentar uma sacola vazia para essa sessão. **CART-04**
5. WHILE uma variante não tem preço comercial aprovado o WooCommerce SHALL recusar sua inclusão na sacola. **CART-05**
6. WHEN o visitante aciona a consulta de uma variante sob orçamento THEN o site SHALL abrir o WhatsApp com obra e formato selecionado na mensagem. **CART-06**
7. IF o WooCommerce rejeita uma inclusão ou alteração de item THEN a sacola SHALL preservar o último estado confirmado e mostrar o motivo que impede a alteração. **CART-07**

**Independent Test**

Adicionar duas variantes aprovadas, alterar a quantidade, remover uma e recarregar. Conferir que outra sessão não vê a sacola.

### P1: Fechar o pedido no site público

**User Story**

Como visitante no Brasil, quero informar a entrega, escolher um meio de pagamento disponível e receber a confirmação do pedido.

**Acceptance Criteria**
1. WHEN um visitante com itens na sacola abre o checkout THEN o site SHALL permitir preencher o pedido como visitante em português do Brasil. **CHK-01**
2. WHEN o visitante informa ou altera o endereço brasileiro THEN o checkout SHALL mostrar os métodos de entrega e valores devolvidos pelo WooCommerce em BRL. **CHK-02**
3. IF o endereço está fora do Brasil ou não recebe uma modalidade configurada THEN o checkout SHALL explicar a indisponibilidade e bloquear o envio do pedido. **CHK-03**
4. WHILE o visitante seleciona a entrega o checkout SHALL manter a opção de retirada indisponível. **CHK-04**
5. WHEN o visitante chega ao pagamento THEN o checkout SHALL mostrar apenas meios habilitados, compatíveis e elegíveis para o pedido. **CHK-05**
6. WHEN o WooCommerce aceita a finalização THEN o site SHALL apresentar a confirmação com o número e a situação do pedido devolvidos pela integração. **CHK-06**
7. IF o envio do mesmo checkout é acionado mais de uma vez enquanto a finalização está em andamento THEN a jornada SHALL resultar em no máximo um pedido para a mesma tentativa. **CHK-07**
8. IF o WooCommerce rejeita a finalização THEN o checkout SHALL explicar a falha sem apresentar confirmação de pedido. **CHK-08**
9. WHILE o WooCommerce informa pagamento pendente o site SHALL apresentar o pedido como aguardando pagamento. **CHK-09**
10. IF alguém abre a confirmação sem comprovar acesso ao pedido THEN o site SHALL retornar uma resposta sem dados do cliente ou do pedido. **CHK-10**
11. IF o WooCommerce devolve um total diferente do que o visitante revisou THEN o checkout SHALL mostrar o valor atualizado e aguardar nova confirmação. **CHK-11**

**Independent Test**

Concluir em homologação uma compra com tarifa fixa e transferência nativa. Conferir número, itens, valor de frete, total e situação do pedido no WooCommerce.

### P1: Homologar e publicar a nova loja

**User Story**

Como responsável pela galeria, quero validar a substituição da loja antes de apontar o domínio para a nova experiência.

**Acceptance Criteria**
1. WHEN a equipe inicia o ambiente local a partir de um checkout limpo do repositório THEN o fluxo documentado com Docker Compose SHALL disponibilizar o frontend, o WordPress e o MySQL. **OPS-01**
2. WHEN a versão homologada é implantada no Railway THEN o ambiente SHALL executar frontend, WordPress e MySQL como serviços distintos e manter as conexões internas em rede privada. **OPS-02**
3. WHEN ocorre um redeploy no Railway THEN as obras, mídias e pedidos gravados antes do redeploy SHALL continuar disponíveis. **OPS-03**
4. WHEN a equipe restaura o backup no ambiente de validação THEN o ambiente SHALL recuperar os registros de banco e as mídias incluídos no backup. **OPS-04**
5. WHEN um visitante abre uma URL antiga com redirecionamento acordado e sob controle da galeria THEN o novo ambiente SHALL responder com redirecionamento HTTP 301 para a ficha ou página correspondente. **OPS-05**
6. WHEN o domínio público é liberado THEN a vitrine e o checkout SHALL entrar no ar na mesma virada, após aprovação do catálogo, da configuração real de frete e de um pedido de homologação por meio real de pagamento escolhido. **OPS-06**

**Independent Test**

No ambiente de homologação, restaurar os dados de teste, conferir os redirecionamentos acordados e repetir a jornada para cada meio real escolhido antes da virada.

## Edge Cases

- **MIG-04** cobre colisões de identidade e dados pendentes. **MIG-03** cobre repetição da importação.
- **CART-03**, **CART-04** e **CART-07** cobrem persistência, isolamento e falha do WooCommerce.
- **CHK-03**, **CHK-07**, **CHK-08**, **CHK-10** e **CHK-11** cobrem entrega indisponível, submissão repetida, erro de finalização, consulta sem autorização e divergência de total.
- **OPS-03** e **OPS-04** cobrem persistência e recuperação após falha. O desenho detalhará a retenção de sessões conforme o WooCommerce e os sinais operacionais para investigar falhas sem expor dados do cliente.

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| MIG-01 | Migrar catálogo e conteúdo | Execute | Done |
| MIG-02 | Migrar catálogo e conteúdo | Execute | Done |
| MIG-03 | Migrar catálogo e conteúdo | Execute | Done |
| MIG-04 | Migrar catálogo e conteúdo | Execute | Done |
| MIG-05 | Migrar catálogo e conteúdo | Execute | Done |
| MIG-06 | Migrar catálogo e conteúdo | Execute | Done |
| MIG-07 | Migrar catálogo e conteúdo | Execute | Done |
| WEB-01 | Explorar e editar a vitrine | Execute | In Progress |
| WEB-02 | Explorar e editar a vitrine | Execute | In Progress |
| WEB-03 | Explorar e editar a vitrine | Specify | Pending |
| WEB-04 | Explorar e editar a vitrine | Execute | In Progress |
| WEB-05 | Explorar e editar a vitrine | Execute | Done |
| WEB-06 | Explorar e editar a vitrine | Execute | Done |
| WEB-07 | Explorar e editar a vitrine | Specify | Pending |
| WEB-08 | Explorar e editar a vitrine | Execute | In Progress |
| CART-01 | Selecionar variantes e manter a sacola | Execute | Done |
| CART-02 | Selecionar variantes e manter a sacola | Execute | Done |
| CART-03 | Selecionar variantes e manter a sacola | Execute | Done |
| CART-04 | Selecionar variantes e manter a sacola | Execute | Done |
| CART-05 | Selecionar variantes e manter a sacola | Execute | Done |
| CART-06 | Selecionar variantes e manter a sacola | Execute | Done |
| CART-07 | Selecionar variantes e manter a sacola | Execute | Done |
| CHK-01 | Fechar o pedido no site público | Execute | In Progress |
| CHK-02 | Fechar o pedido no site público | Execute | In Progress |
| CHK-03 | Fechar o pedido no site público | Execute | In Progress |
| CHK-04 | Fechar o pedido no site público | Execute | In Progress |
| CHK-05 | Fechar o pedido no site público | Execute | In Progress |
| CHK-06 | Fechar o pedido no site público | Execute | In Progress |
| CHK-07 | Fechar o pedido no site público | Execute | In Progress |
| CHK-08 | Fechar o pedido no site público | Execute | In Progress |
| CHK-09 | Fechar o pedido no site público | Execute | In Progress |
| CHK-10 | Fechar o pedido no site público | Execute | In Progress |
| CHK-11 | Fechar o pedido no site público | Execute | In Progress |
| OPS-01 | Homologar e publicar a nova loja | Execute | Done |
| OPS-02 | Homologar e publicar a nova loja | Execute | In Progress |
| OPS-03 | Homologar e publicar a nova loja | Execute | In Progress |
| OPS-04 | Homologar e publicar a nova loja | Execute | Done |
| OPS-05 | Homologar e publicar a nova loja | Execute | In Progress |
| OPS-06 | Homologar e publicar a nova loja | Execute | In Progress |

39 critérios identificados. O vínculo com as provas será preenchido em Tasks.

## Sources

- [Contexto e decisões da feature](context.md)
- [Vitrine Galax](https://prov.galaxcommerce.com.br/pontoealma.com.br/) como origem de catálogo, textos, mídias e URLs.
- [Fotografias](https://prov.galaxcommerce.com.br/pontoealma.com.br/fotografias) e [Caricaturas](https://prov.galaxcommerce.com.br/pontoealma.com.br/caricaturas) como evidências do inventário público.
- [WordPress REST API](https://developer.wordpress.org/rest-api/), [WooCommerce Store API](https://developer.woocommerce.com/docs/apis/store-api/) e [Railway](https://docs.railway.com/) como referências técnicas.

## Success Criteria

- O catálogo aprovado aparece na vitrine com as variantes e imagens esperadas.
- A galeria publica alterações editoriais pelo WordPress e opera os pedidos pelo WooCommerce.
- Cada meio real escolhido completa uma jornada em homologação antes da virada conjunta.

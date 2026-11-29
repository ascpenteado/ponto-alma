# Ponto e Alma Galeria State

## Decisions

| ID | Decision | Rationale |
| --- | --- | --- |
| AD-001 | WordPress e WooCommerce administram o conteúdo, o catálogo e a operação. Next.js com TypeScript renderiza a experiência pública, inclusive checkout. | Stack e fronteira do checkout escolhidas pelo usuário. |
| AD-002 | A home tem direção de exposição editorial. A galeria edita obra de abertura, textos e destaques no WordPress. | O usuário escolheu Exposição editorial e Conteúdo e destaques. |
| AD-003 | O Galax serve como referência de conteúdo e URLs legadas. | O usuário escolheu “Só referência de conteúdo”. |
| AD-004 | A produção faz uma virada conjunta de vitrine, catálogo e checkout. | O usuário escolheu “Publicar tudo junto”. A virada depende de validar as condições reais de venda. |
| AD-005 | O WooCommerce administra vendas nacionais, sem retirada. Variantes sob orçamento usam consulta. | Decisões Brasil sem retirada, Compra e consulta e Painel da própria loja. |
| AD-006 | Docker Compose é o fluxo local. Railway hospeda a produção. | Docker Compose atende à opção local indicada e sobe Next.js, WordPress e banco juntos. |

## Handoff

- **Feature**: `.specs/features/ponto-e-alma-v1/`.
- **Phase / Task**: Entregáveis locais T1–T28 registrados. Homologação real e virada pendentes.
- **Completed**: T1 `f9941b3`, T2 `7878403`, T3 `cb3b19b`, T4 `da17534`, correção de tipagem `888a0c3`. T5 `e6cc0b6` (importador e provas; Full e Build aprovados) e T6 `ecd08be` (Store API). T7 `7eea774` (regra de compra). T8 `8da37fc` (metabox, campos REST e provas; Full aprovado). T9 48b4a93 (consulta pública paginada do catálogo); T10 ba5fd89 (loja com busca, categoria, estado vazio e teclado); T11 a3a64e4 (ficha, matriz canônica e WhatsApp); T12 `e580537` (quatro páginas institucionais com sanitização); T13 `576b139` (home editorial com abertura e destaques responsivos); T14 `483d767` (revalidação autenticada com TTL de recuperação de cinco minutos); T15 `513a38d` (GSAP acessível sob movimento reduzido) e T16 `68a5afe` (sessões Woo isoladas), T17 `a84756a` (mutações validadas) e T18 `7440f27` (interface da sacola).
- **Verification**: T5 Playwright 3/3 e T6 Playwright 4/4 em `ponto-alma-test-resume-3`; T7 Playwright 5/5 e T8 Playwright 6/6 usando o nome padrão `ponto-alma-test-integration`; Vitest 8/8; typecheck, lint e PHP lint aprovados. Build, typecheck e lint de T5 passaram. A Store API devolve opções de venda e consulta, autoria aprovada, e exclui variante em revisão sem incluir preço na extensão. T7 rejeita consulta, preço não aprovado e estoque zerado preservando um item aceito. A metabox de Home permite editar a abertura e os destaques, rejeita IDs inválidos e expõe a revisão pública pela REST. T9 Vitest 11/11; T10 Vitest 12/12 e Playwright 7/7; T11 Vitest 12/12 e Playwright 8/8; T10 corrigiu seletor CSS Module após HTTP 500 no primeiro Full. T12 Vitest 13/13, Playwright 9/9, typecheck, lint e Compose aprovados. T13 Vitest 15/15, Playwright 10/10 (incluindo home em 390×844 e desktop), typecheck, lint e Compose aprovados. T14 Vitest 15/15, Playwright 11/11 (incluindo publicação REST após cache aquecido sem reinício), typecheck, lint, PHP lint e Compose aprovados. T15 Vitest 15/15, Playwright 12/12 (GSAP observado, redução de movimento e ativação por teclado), typecheck, lint, PHP lint e Compose aprovados. A revisão independente do fechamento da vitrine aprovou o build de produção, a estrutura do plano e a navegação do destaque à ficha em 390, 768 e 1440 px. A prévia usa o catálogo sintético isolado de teste.
- T16 recuperou a sacola após recarga e isolou contextos de navegador. Vitest 15/15 e Playwright 13/13 aprovados.
- T17 validou a origem, aceitou apenas variantes do catálogo e preservou a seleção nas rejeições do Woo. Vitest 15/15, Playwright 14/14, tipos e lint aprovados.
- T18 provou a jornada por teclado em 390 px, rejeição por estoque, recuperação de conexão por leitura e remoção com retorno de foco. Vitest 15/15, Playwright 15/15, build, tipos, lint e Compose aprovados. A revisão independente confirmou a mesma jornada em 768 px, sem rolagem horizontal ou erros de script.
- T19 confirmou endereço brasileiro, tarifa por pacote, bloqueio de entrega sem cobertura e exclusão de retirada. Playwright 16/16, Vitest 15/15, tipos e lint aprovados.
- T20 restringiu pagamento aos métodos integrados e elegíveis do Woo. Vitest 18/18, Playwright 16/16, tipos e lint aprovados.
- A correção independente de primeira instalação em 8a2fa78 verificou o fallback editorial com WordPress e MySQL novos.
- T21 reservou uma tentativa por sessão e sacola. Duas submissões concorrentes e uma resposta perdida recuperaram um recibo para o mesmo pedido. Playwright 17/17, Vitest 18/18, tipos, lint, PHP lint e Compose aprovados.
- T22 conferiu revisão assinada, frete, estoque, método e total no Woo antes do gateway. Aumento e redução exigiram nova confirmação sem criar pedido na revisão anterior. Playwright 19/19 e prova de recuperação sem Cart-Token 1/1, Vitest 18/18, tipos, lint, PHP lint e Compose aprovados.
- T23 concluiu o checkout de visitante por teclado em 390 px da loja à sacola e ao formulário. A perda da resposta foi recuperada pela leitura do pedido sem nova submissão. Playwright 20/20, Vitest 18/18, tipos e lint aprovados.
- T24 conferiu número, SKU, quantidade, frete de R$ 25,00, total de R$ 145,00 e pagamento pendente no WooCommerce. O recibo sobreviveu à recarga na sessão original e outra sessão recebeu 404 na API, sem dados. Playwright 21/21, Vitest 18/18, build, tipos, lint, PHP lint e Compose aprovados.
- T25 construiu as duas imagens Docker e validou os serviços, a rede privada de teste e a persistência de upload em Docker. A prova Railway permanece pendente.
- T26 restaurou obra, pedido sintético e mídia em Docker isolado. Os 12 uploads coincidiram por caminho e SHA-256.
- T27, commit `17d75aa`, provou 301 exato, canonicals e sitemap sem checkout, com 22/22 no Playwright e 18/18 no Vitest. O build inclui sitemap e exclui os redirecionamentos de teste.
- **Blockers**: A homologação Railway e a virada externa aguardam acesso autorizado. Frete, pagamento e instruções reais aguardam configuração e homologação. A importação real aguarda o CSV e as mídias originais aprovadas. A configuração de produção também aguarda o número de WhatsApp aprovado pela galeria; o ambiente de teste usa um número sintético não roteável.
- **Next step**: A galeria fornece acervo, mapa e dados comerciais aprovados. Depois da autorização do Railway, executar as provas OPS-02, OPS-03 e OPS-06 segundo `docs/release/README.md`.
- **Branch**: `codex/ponto-e-alma-v1`.

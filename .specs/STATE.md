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
- **Phase / Task**: Execute, T5 concluída; próxima T6.
- **Completed**: T1 `f9941b3`, T2 `7878403`, T3 `cb3b19b`, T4 `da17534`, correção de tipagem `888a0c3`. T5 `2e81ecb` (importador e provas; Full e Build aprovados).
- **Verification**: T5 Playwright 3/3 em `ponto-alma-test-resume-3`; Vitest 8/8; build, typecheck e lint aprovados; PHP lint e `git diff --check` aprovados. O Compose agora usa a rota REST compatível com WP não instalado e inicia o Next com pnpm 10.33.2 a partir de `apps/web`.
- **Blockers**: nenhum para T5. Volumes de ensaios anteriores preservados; nenhuma remoção com `--volumes` executada.
- **Next step**: iniciar T6. T6 deve registrar extensões Store API com `woocommerce_blocks_loaded` e expor apenas variantes publicáveis, preservando obras sob consulta publicadas.
- **Branch**: `codex/ponto-e-alma-v1`.

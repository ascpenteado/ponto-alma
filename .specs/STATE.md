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

- **Feature**: ponto-e-alma-v1.
- **Phase / Task**: Execute, lote T1–T8.
- **Completed**: spec e tasks aprovadas. Validador de Execute verde.
- **Next step**: executar o lote e revisar seus commits.
- **Branch**: codex/ponto-e-alma-v1.

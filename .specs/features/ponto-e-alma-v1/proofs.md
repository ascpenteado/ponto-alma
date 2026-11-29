# ponto-e-alma-v1 proofs

**HEAD**: 0c7f32e
**Tree**: clean
**Shell**: /bin/sh
**Result**: 40 pass, 4 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run system / ✓ [MIG-01]` | pass |
| C2 | `run system / ✓ [MIG-02]` | pass |
| C3 | `run system / ✓ [MIG-03]` | pass |
| C4 | `run unit / ✓ [MIG-04]` | pass |
| C5 | `run system / ✓ [MIG-05]` | pass |
| C6 | `run system / ✓ [MIG-06]` | pass |
| C7 | `run system / ✓ [MIG-07]` | pass |
| C7 | `run unit / ✓ [MIG-07]` | pass |
| C8 | `run system / ✓ [WEB-01]` | pass |
| C9 | `run system / ✓ [WEB-02]` | pass |
| C10 | `run system / ✓ [WEB-03]` | pass |
| C11 | `run system / ✓ [WEB-04]` | pass |
| C12 | `run unit / ✓ [WEB-05]` | pass |
| C12 | `run system / ✓ [WEB-05]` | pass |
| C13 | `run system / ✓ [WEB-06]` | pass |
| C14 | `run system / ✓ [WEB-07]` | pass |
| C15 | `run system / ✓ [WEB-08]` | pass |
| C16 | `run system / ✓ [CART-01]` | pass |
| C17 | `run system / ✓ [CART-02]` | pass |
| C18 | `run system / ✓ [CART-03]` | pass |
| C19 | `run system / ✓ [CART-04]` | pass |
| C20 | `run system / ✓ [CART-05]` | pass |
| C21 | `run system / ✓ [CART-06]` | pass |
| C22 | `run system / ✓ [CART-07]` | pass |
| C23 | `run system / ✓ [CHK-01]` | pass |
| C24 | `run system / ✓ [CHK-02]` | pass |
| C25 | `run system / ✓ [CHK-03]` | pass |
| C26 | `run system / ✓ [CHK-04]` | pass |
| C27 | `run unit / ✓ [CHK-05]` | pass |
| C28 | `run system / ✓ [CHK-06]` | pass |
| C29 | `run system / ✓ [CHK-07]` | pass |
| C30 | `run system / ✓ [CHK-08]` | pass |
| C31 | `run system / ✓ [CHK-09]` | pass |
| C32 | `run system / ✓ [CHK-10]` | pass |
| C33 | `run system / ✓ [CHK-11]` | pass |
| C34 | `run system / ✓ [OPS-01]` | pass |
| C35 | `walk - No ambiente Railway autorizado, conferir os três serviços ativos e a conexão interna da aplicação com o` | **no Walked line** |
| C36 | `walk - No Railway autorizado, registrar obra, mídia e pedido de teste antes do redeploy e provar que os mesmos` | **no Walked line** |
| C37 | `walk - Restaurar o backup no ambiente de validação isolado, comparar os identificadores do banco e os checksum` | **no Walked line** |
| C38 | `run system / ✓ [OPS-05]` | pass |
| C39 | `walk - Conferir catálogo e regras aprovados, evidência de um pedido por meio de pagamento real, fretes configu` | **no Walked line** |
| Build | `pnpm --dir apps/web build` | pass |
| Build | `pnpm --dir apps/web typecheck` | pass |
| Build | `pnpm --dir apps/web lint` | pass |

## Output

`Run system` - exit 0

```
  ✓  10 tests/system/compose.spec.ts:854:1 › [WEB-01][WEB-02][WEB-03] home abre a obra selecionada, CTA e destaques na ordem editorial (3.4s)
  ✓  11 tests/system/compose.spec.ts:967:1 › [WEB-04] publicação REST invalida a home sem reiniciar Next (4.3s)
  ✓  12 tests/system/compose.spec.ts:1039:1 › [WEB-07][WEB-08] home respeita movimento reduzido e mantém CTA utilizável (2.1s)
  ✓  13 tests/system/compose.spec.ts:1091:1 › [CART-03] [CART-04] recupera a sacola após recarregar e isola sessões do navegador (544ms)
  ✓  14 tests/system/compose.spec.ts:1142:1 › [CART-01] [CART-02] [CART-07] a API aplica ações no Woo e preserva a última seleção em caso de rejeição (3.0s)
  ✓  15 tests/system/compose.spec.ts:1225:1 › [CART-01] [CART-02] [CART-03] [CART-04] [CART-07] [WEB-08] ficha e sacola operam por teclado com recarga e recusa visível (6.0s)
  ✓  16 tests/system/compose.spec.ts:1358:1 › [CHK-02] [CHK-03] [CHK-04] altera o destino, seleciona entrega e exclui retirada (7.1s)
  ✓  17 tests/system/compose.spec.ts:1398:1 › [CHK-07] [CHK-10] reserva um pedido concorrente e recupera o recibo da resposta perdida (5.3s)
  ✓  18 tests/system/compose.spec.ts:1483:1 › [CHK-08] recusa o pedido quando o WooCommerce bloqueia a compra como visitante (8.2s)
  ✓  19 tests/system/compose.spec.ts:1505:1 › [CHK-11] [CHK-06] exige nova revisão após aumento ou redução no total do WooCommerce (22.8s)
  ✓  20 tests/system/compose.spec.ts:1565:1 › [CHK-01] [CHK-05] [WEB-08] conclui como visitante por teclado e recupera resposta perdida (13.8s)
  ✓  21 tests/system/compose.spec.ts:1635:1 › [CHK-06] [CHK-09] [CHK-10] traz a situação do Woo e protege a confirmação em outra sessão (11.4s)
  ✓  22 tests/system/compose.spec.ts:1693:1 › [OPS-05] redireciona a fixture legada com 301 para os destinos canônicos (3.0s)

  22 passed (2.9m)
```

`Run unit` - exit 0

```
 ✓ tests/unit/galax-manifest.test.ts > [MIG-04] synthetic fixture reviews conflicting legacy identity for one work 3ms
 ✓ tests/unit/galax-manifest.test.ts > [MIG-04] synthetic fixture reviews divergent approved main images for one work 1ms
 ✓ tests/unit/catalog-query.test.ts > [WEB-01] catálogo consulta somente os IDs editoriais quando a home informa obras 46ms
 ✓ tests/unit/catalog-query.test.ts > [WEB-05] título normalizado encontra obras publicadas sem diferenciar acento ou caixa 1ms
 ✓ tests/unit/catalog-query.test.ts > [WEB-05] categoria e título são filtros simultâneos 1ms
 ✓ tests/unit/catalog-query.test.ts > [WEB-05] busca sem correspondência informa lista vazia 1ms
 ✓ tests/unit/catalog-query.test.ts > [WEB-05] Store API pagina todo o catálogo e normaliza somente obras variáveis públicas 4ms
 ✓ tests/unit/catalog-query.test.ts > [WEB-01] catálogo consulta somente os IDs editoriais quando a home informa obras 1ms
 ✓ tests/unit/editorial-home.test.ts > a home mantém o acesso à loja enquanto o WordPress local aguarda instalação 45ms
 ✓ tests/unit/institutional-pages.test.ts > [MIG-07] sanitização preserva estruturas editoriais e remove scripts e atributos ativos 8ms

 Test Files  5 passed (5)
      Tests  18 passed (18)
   Start at  11:50:13
   Duration  362ms (import 40%, tests 33%, transform 18%, worker 8%, environment 1%)
```

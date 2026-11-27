# Ponto e Alma v1 Context

**Gathered** 2026-11-23

## Feature Boundary

Migrar produtos e conteúdo da galeria para WordPress e WooCommerce. Desenvolver a experiência pública em Next.js, da home à confirmação do pedido. Publicar a vitrine e o checkout na mesma virada.

## Implementation Decisions

| Tema | Decisão do usuário |
| --- | --- |
| Frontend | “vamos manter o wordpress + woocommerce , mas vamos usar o wp rest api para renderizacao das paginas, da loja, carrinho e tudo mais. usa nextjs, ts, tailwind, gsap para as animacoes.” |
| Checkout | “Checkout em Next.js”. Sobre as regras comerciais, “o checkout vai existir, só nao tenho os detalhes ainda. pode usar o padrao do woocommerce para frete e pagamentos”. |
| Vendas | “Compra e consulta”. Usar checkout para variantes com preço e entrega definidos. Tratar exceções por orçamento. |
| Catálogo | “Painel Galax”. O CSV, as fotos recuperadas e a aprovação da galeria orientam a migração. |
| Histórico | “Só o catálogo”. A guarda de pedidos e clientes antigos continua com a galeria. |
| Entrega | “Brasil sem retirada”. |
| Operação | “Painel da própria loja”. WooCommerce concentra pedidos e estoque. O processo fiscal continua com a galeria. |
| Home | “Exposição editorial”. A galeria quer “uma home bem artistica, mas com uma seçao que já leve aos produtos”. |
| Edição | “Conteúdo e destaques”. O painel edita obra de abertura, textos e seleção de destaques. A composição fica no Next.js. |
| Site de origem | “Só referência de conteúdo”. O Galax fornece conteúdo, mídia, catálogo e URLs. |
| Lançamento | “Publicar tudo junto”. A virada reúne vitrine, catálogo e checkout depois da validação de pagamento e frete reais. |
| Ambiente | “nos vamos deployar no railway, mas localmente criar com ddev ou docker”. A seed usa Docker Compose para subir os serviços em conjunto. |
| Orquestração | “vc será o agente orquestrador, rode multiplos agentes se possivel usando modelos mais baratos para tarefas simples e modelos competentes para tarefas mais complexas”. |

## Specific References

- [Vitrine Galax](https://prov.galaxcommerce.com.br/pontoealma.com.br/) como fonte de inventário e conteúdo.
- [Fotografias](https://prov.galaxcommerce.com.br/pontoealma.com.br/fotografias) e [Caricaturas](https://prov.galaxcommerce.com.br/pontoealma.com.br/caricaturas) como fontes dos caminhos legados e das amostras de variantes.
- O inventário público registrou 24 cards, 17 títulos distintos e 22 cards a R$ 1,00. São observações da vitrine provisória. O número real de variantes e os preços comerciais dependem da reconciliação com a base aprovada.

## Deferred Ideas

A galeria definirá os meios de pagamento, as tarifas, a cobertura por CEP e os prazos reais antes da homologação comercial. Enquanto isso, o fluxo técnico será verificado com os recursos nativos de tarifa fixa e transferência bancária em ambiente de teste.

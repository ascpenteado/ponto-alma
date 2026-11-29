# Virada da Ponto e Alma Galeria

A home, o catálogo, a sacola e o checkout entram no ar na mesma janela. A versão local usa o catálogo sintético. A virada depende da carga do acervo aprovado e das provas de homologação abaixo.

## Insumos da galeria

- Exportação CSV do Galax, fotos originais aprovadas e conferência de uma ficha por obra, com formatos, SKUs, autoria e mídia correspondentes.
- Preços, estoque e modo de venda ou consulta aprovados por variante. Número oficial de WhatsApp e textos institucionais aprovados.
- Regras reais de entrega no Brasil e métodos de pagamento escolhidos. Cada método precisa de integração compatível com o checkout headless e de um pedido de homologação.
- Acesso autorizado ao projeto Railway, ao domínio público e aos redirecionamentos que a galeria controla no host anterior. Registre os caminhos aprovados e seus destinos no [mapa de URLs legadas](../../apps/web/src/routing/legacy.ts).

## Provas antes da publicação

| Prova | Evidência a registrar | Situação |
| --- | --- | --- |
| Catálogo | Relatório de importação do lote real, comparação de contagem, variantes e imagens, e tratamento das divergências. | Aguardando insumos |
| OPS-02 | Frontend, CMS e banco em serviços distintos, com requisições internas verificadas na rede privada do Railway. | Aguardando homologação autorizada |
| OPS-03 | Mesmos IDs de obra e pedido de teste, e mesmo checksum de upload, antes e depois de uma nova implantação no Railway. | Aguardando homologação autorizada |
| OPS-04 | Backup de banco e mídia restaurado em destino isolado e conferido por IDs e checksums. | Ensaio local aprovado |
| OPS-05 | Mapa aprovado e respostas HTTP 301 dos endereços controlados até fichas e páginas publicadas. Canonicals e sitemap com o domínio definido em `PUBLIC_SITE_URL`. | Fixture local aprovada. Mapa real pendente |
| OPS-06 | Jornada em homologação com modalidade real de entrega e um pedido por método de pagamento escolhido. Conferir valores, retorno, estado do pedido, confirmação e recuperação após resposta interrompida. | Aguardando homologação autorizada |

Registre o commit homologado, os identificadores de teste do WooCommerce e a aprovação da galeria junto às evidências. [Serviços Railway](../../infra/railway/README.md) · [Backup e recuperação](../../infra/backup/README.md)

## Janela de virada

1. Combine data e horário em America/Sao_Paulo com as pessoas responsáveis por conteúdo, loja, Railway e DNS. Confirme que todas as provas acima foram aceitas.
2. Encerre ou suspenda novas alterações no catálogo legado para fazer a carga final. Reconcile a exportação, preserve as mídias aprovadas e confira a nova loja no endereço de homologação.
3. Guarde o ponto de recuperação consistente de banco e uploads. Registre os registros DNS atuais e a implantação anterior. Preserve os registros de e-mail do domínio.
4. Na janela autorizada, aponte o domínio para a versão homologada e aplique os redirecionamentos nos endereços controlados. Confira HTTPS, home, fichas, sitemap, sacola e checkout no domínio público.
5. Registre o horário efetivo, o commit publicado e as evidências de abertura da vitrine e do checkout. Acompanhe as primeiras tentativas de pedido e confira seus estados no WooCommerce.

## Reversão

Se a vitrine ou o checkout ficar indisponível, se o total divergir do WooCommerce ou se a confirmação expuser dados a outra sessão, suspenda novos pedidos e registre o incidente. Preserve pedidos, mídia e eventos recebidos durante a janela.

Retorne à implantação e aos registros DNS anteriores conforme a causa. Confira as tentativas em processamento, pedidos aceitos e retornos de pagamento antes de reabrir novas compras. Se a recuperação de dados for necessária, ensaie a restauração em um destino isolado e reconcilie os pedidos criados desde o backup antes de retomar a operação.

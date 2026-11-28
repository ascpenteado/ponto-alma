# Manifesto reconciliado do catálogo

Este utilitário lê um CSV reconciliado com cabeçalhos explícitos e grava `manifest.approved.json` e `manifest.report.json`. Ele **não define nem presume o formato de exportação do Galax**. O mapeamento só pode ser calibrado com uma amostra real aprovada; até lá, os arquivos de teste usam valores sintéticos.

Execute com:

```sh
node tools/galax-manifest/cli.mjs <catalogo-reconciliado.csv> <diretorio-de-saida>
```

O contrato de entrada usa `chave_obra`, `chave_variante`, `titulo`, `slug`, `categoria`, `autoria`, `descricao`, `id_legado_obra`, `id_legado_variante`, `url_legada_obra`, `url_legada_variante`, `sku`, `atributos`, `modo_comercial` (`venda` ou `consulta`), `preco_aprovado`, `midia_principal`, `midia_checksum`, `midia_chave_obra` e `midia_aprovada` (`sim` para aprovação). A ordem dos pares de atributos não altera a identidade da variante, mas os nomes e valores originais são preservados. A chave, o slug e o título da obra são obrigatórios; categoria e campos de referência podem ficar vazios quando ainda não existem. Um manifesto aprovado não autoriza publicação: a obra sem mídia principal aprovada deve permanecer em rascunho no importador. `atributos` deve conter um array JSON de pares `name`/`value`; os valores são preservados sem normalização. Preços usam decimal com ponto ou vírgula.

Registros com identidade conflitante, SKU duplicado, preço de venda sem aprovação ou mídia sem vínculo aprovado ficam em revisão. Se houver linhas em revisão, o CLI ainda grava o relatório e retorna status 1 para impedir que o manifesto parcial siga para importação sem revisão. Ele nunca lê credenciais de produção nem os dados de um export real.

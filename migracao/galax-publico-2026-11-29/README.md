# Catálogo público da Ponto e Alma Galeria

Coleta realizada em 29 de novembro de 2026. O menu público leva a Caricaturas e Fotografias. As duas categorias exibiam 24 fichas, agrupadas em 17 obras por slug. Foram registradas 360 variantes com preço e URL, incluindo as combinações que só aparecem depois de escolher papel, tamanho ou medida na ficha.

- `obras.csv` contém títulos, descrições publicadas, autoria quando identificada, categoria, URL de referência, opções exibidas e a foto principal.
- `variantes.csv` contém um registro por variante observada, com ID e URL do Galax, atributos, preço exibido, disponibilidade pública e origem da observação.
- `midias.csv` vincula as 22 fotos às obras e registra ordem, origem, dimensões, tamanho e SHA-256. A pasta `fotos/` contém os JPEGs recuperados.
- Os CSVs usam UTF-8 com BOM e ponto e vírgula como delimitador.

## Conferência antes da importação

- Valide a política comercial. As 326 variantes exibidas a R$ 1,00 estão com status `pendente_revisao`. As outras 34 estão com status `aguarda_aprovacao`. Os valores exibidos foram preservados como referência e o campo de preço aprovado está vazio em toda a coleta.
- Confirme os SKUs, o estoque real e a autoria quando ausente. `InStock` é o sinal exibido pela ficha pública e o site não informa quantidades de estoque. A descrição de Abraço credita Jorge Jardim.
- Confirme a capa de Montanhas. A ficha exibia um arquivo cujo nome começa com `paisagem-lagoa`. A ficha de Paisagem Lagoa aponta para um arquivo diferente.
- Confira as descrições e a aprovação de mídia. Os JPEGs são as versões ampliadas publicadas pela loja, com lados de até 1793 px. Arquivos-mestre eventualmente mantidos pela galeria podem ter resolução maior.
- A ficha de Dedo de Deus não oferecia 35 × 50 cm nos tamanhos P e M. Foram registradas as dez combinações disponíveis no seletor.

Fontes consultadas · [Loja antiga](https://prov.galaxcommerce.com.br/pontoealma.com.br/) · [Caricaturas](https://prov.galaxcommerce.com.br/pontoealma.com.br/caricaturas) · [Fotografias](https://prov.galaxcommerce.com.br/pontoealma.com.br/fotografias) · [Fotografias, página 2](https://prov.galaxcommerce.com.br/pontoealma.com.br/fotografias/por-nome/2/false/false/false/).

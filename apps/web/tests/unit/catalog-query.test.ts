import { expect, test } from "vitest";
import { filterCatalog, type CatalogWork } from "../../src/catalog/query";

const works: CatalogWork[] = [
  {
    id: 17,
    slug: "paisagem-do-mar",
    name: "Paisagem do Mar",
    description: "Descrição editorial.",
    shortDescription: "",
    images: [{ id: 23, src: "http://localhost:8081/wp-content/uploads/mar.jpg", alt: "Mar ao entardecer" }],
    categories: [{ id: 5, name: "Fotografias", slug: "fotografias" }],
    author: "Autoria cadastrada",
    variants: [{ id: 29, attributes: { pa_formato: "40 × 60 cm" }, commercialMode: "consulta" }],
  },
  {
    id: 18,
    slug: "dedo-de-deus",
    name: "Dedo de Deus",
    description: "",
    shortDescription: "",
    images: [],
    categories: [{ id: 6, name: "Caricaturas", slug: "caricaturas" }],
    author: "",
    variants: [{ id: 30, attributes: { pa_formato: "30 × 40 cm" }, commercialMode: "venda" }],
  },
];

test("[WEB-05] título normalizado encontra obras publicadas sem diferenciar acento ou caixa", () => {
  expect(filterCatalog(works, { title: "paisagem do MAR" }).map(({ id }) => id)).toEqual([17]);
  expect(filterCatalog(works, { title: "PAISAGEM DO MAR" }).map(({ slug }) => slug)).toEqual(["paisagem-do-mar"]);
});

test("[WEB-05] categoria e título são filtros simultâneos", () => {
  expect(filterCatalog(works, { title: "de", category: "fotografias" }).map(({ id }) => id)).toEqual([]);
  expect(filterCatalog(works, { title: "paisagem", category: "fotografias" }).map(({ id }) => id)).toEqual([17]);
});

test("[WEB-05] busca sem correspondência informa lista vazia", () => {
  expect(filterCatalog(works, { title: "obra inexistente" })).toEqual([]);
  expect(filterCatalog(works, { category: "nao-publicada" })).toEqual([]);
});

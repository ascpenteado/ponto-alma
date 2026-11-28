import { expect, test } from "vitest";
import { normalizeReconciledCsv } from "../../../../tools/galax-manifest/src/index.mjs";

const columns: string[] = [
  "chave_obra",
  "chave_variante",
  "titulo",
  "slug",
  "categoria",
  "autoria",
  "descricao",
  "id_legado_obra",
  "id_legado_variante",
  "url_legada_obra",
  "url_legada_variante",
  "sku",
  "atributos",
  "modo_comercial",
  "preco_aprovado",
  "midia_principal",
  "midia_checksum",
  "midia_chave_obra",
  "midia_aprovada",
];

const validRow: Record<string, string> = {
  chave_obra: "work-fixture-01",
  chave_variante: "variant-fixture-01-print",
  titulo: "Obra de fixture sintética 01",
  slug: "obra-fixture-sintetica-01",
  categoria: "fixture-sintética",
  autoria: "Autoria sintética",
  descricao: "Conteúdo inventado para teste unitário.",
  id_legado_obra: "old-work-fixture-01",
  id_legado_variante: "old-variant-fixture-01",
  url_legada_obra: "https://legacy.example.test/fake-work-01",
  url_legada_variante: "https://legacy.example.test/fake-variant-01",
  sku: "SYNTH-PA-001",
  atributos: JSON.stringify([
    { name: "Formato", value: "40 × 60 cm" },
    { name: "Papel", value: "algodão, cru" },
  ]),
  modo_comercial: "consulta",
  preco_aprovado: "",
  midia_principal: "",
  midia_checksum: "",
  midia_chave_obra: "",
  midia_aprovada: "",
};

function csv(rows: Array<Record<string, string>>): string {
  const encode = (value: string | undefined): string => `"${String(value ?? "").replaceAll('"', '""')}"`;
  return [
    columns.join(","),
    ...rows.map((row) => columns.map((column) => encode(row[column])).join(",")),
  ].join("\r\n").replace(/^/, "\uFEFF");
}

test("[MIG-04] synthetic fixture moves conflicting variant identities to review", () => {
  const conflicting = {
    ...validRow,
    atributos: JSON.stringify([{ name: "Formato", value: "50 × 70 cm" }]),
  };
  const result = normalizeReconciledCsv(csv([validRow, conflicting]));

  expect(result.manifest.works).toEqual([]);
  expect(result.report.approvedRows).toBe(0);
  expect(result.report.recordsInReview).toEqual([
    expect.objectContaining({ rowNumber: 2, reasons: ["identity_conflict"] }),
    expect.objectContaining({ rowNumber: 3, reasons: ["identity_conflict"] }),
  ]);
});

test("[MIG-04] synthetic fixture blocks both variants that reuse an SKU", () => {
  const second = {
    ...validRow,
    chave_obra: "work-fixture-02",
    chave_variante: "variant-fixture-02-print",
    titulo: "Obra de fixture sintética 02",
    slug: "obra-fixture-sintetica-02",
    id_legado_obra: "old-work-fixture-02",
    id_legado_variante: "old-variant-fixture-02",
    url_legada_obra: "https://legacy.example.test/fake-work-02",
    url_legada_variante: "https://legacy.example.test/fake-variant-02",
  };
  const result = normalizeReconciledCsv(csv([validRow, second]));

  expect(result.manifest.works).toEqual([]);
  expect(result.report.recordsInReview).toEqual([
    expect.objectContaining({ rowNumber: 2, reasons: ["duplicate_sku"] }),
    expect.objectContaining({ rowNumber: 3, reasons: ["duplicate_sku"] }),
  ]);
});

test("[MIG-04] synthetic fixture reviews media without an approved work association", () => {
  const row = {
    ...validRow,
    midia_principal: "fixtures/synthetic-cover.jpg",
    midia_checksum: "a".repeat(64),
    midia_aprovada: "sim",
  };
  const result = normalizeReconciledCsv(csv([row]));

  expect(result.manifest.works).toEqual([]);
  expect(result.report.recordsInReview).toEqual([
    expect.objectContaining({ rowNumber: 2, reasons: ["media_without_approved_link"] }),
  ]);
});

test("[MIG-04] synthetic valid fixture preserves the approved attribute tuple and legacy references", () => {
  const result = normalizeReconciledCsv(csv([validRow]));

  expect(result.report).toEqual({ sourceRows: 1, approvedRows: 1, recordsInReview: [] });
  expect(result.manifest.works).toEqual([
    {
      key: "work-fixture-01",
      slug: "obra-fixture-sintetica-01",
      title: "Obra de fixture sintética 01",
      category: "fixture-sintética",
      author: "Autoria sintética",
      description: "Conteúdo inventado para teste unitário.",
      legacyId: "old-work-fixture-01",
      legacyUrl: "https://legacy.example.test/fake-work-01",
      media: null,
      variants: [
        {
          key: "variant-fixture-01-print",
          sku: "SYNTH-PA-001",
          legacyId: "old-variant-fixture-01",
          legacyUrl: "https://legacy.example.test/fake-variant-01",
          attributes: [
            { name: "Formato", value: "40 × 60 cm" },
            { name: "Papel", value: "algodão, cru" },
          ],
          commercialMode: "consulta",
          approvedPrice: null,
        },
      ],
    },
  ]);
});


test("[MIG-04] synthetic fixture blocks two variant keys with the same tuple in a different order", () => {
  const second = {
    ...validRow,
    chave_variante: "variant-fixture-01-framed",
    sku: "SYNTH-PA-002",
    id_legado_variante: "old-variant-fixture-01-framed",
    url_legada_variante: "https://legacy.example.test/fake-variant-01-framed",
    atributos: JSON.stringify([
      { name: "Papel", value: "algodão, cru" },
      { name: "Formato", value: "40 × 60 cm" },
    ]),
  };
  const result = normalizeReconciledCsv(csv([validRow, second]));

  expect(result.manifest.works).toEqual([]);
  expect(result.report.recordsInReview).toEqual([
    expect.objectContaining({ rowNumber: 2, reasons: ["identity_conflict"] }),
    expect.objectContaining({ rowNumber: 3, reasons: ["identity_conflict"] }),
  ]);
});

test("[MIG-04] synthetic fixture keeps approved work metadata and media supplied by a later variant row", () => {
  const first = {
    ...validRow,
    autoria: "",
    descricao: "",
    categoria: "",
    id_legado_obra: "",
    url_legada_obra: "",
  };
  const second = {
    ...validRow,
    chave_variante: "variant-fixture-01-small",
    sku: "SYNTH-PA-003",
    id_legado_variante: "old-variant-fixture-01-small",
    url_legada_variante: "https://legacy.example.test/fake-variant-01-small",
    atributos: JSON.stringify([{ name: "Formato", value: "20 × 30 cm" }]),
    midia_principal: "fixtures/synthetic-cover.jpg",
    midia_checksum: "b".repeat(64),
    midia_chave_obra: validRow.chave_obra,
    midia_aprovada: "sim",
  };
  const result = normalizeReconciledCsv(csv([first, second]));

  expect(result.report).toEqual({ sourceRows: 2, approvedRows: 2, recordsInReview: [] });
  expect(result.manifest.works).toHaveLength(1);
  expect(result.manifest.works[0]).toMatchObject({
    category: "fixture-sintética",
    author: "Autoria sintética",
    description: "Conteúdo inventado para teste unitário.",
    legacyId: "old-work-fixture-01",
    legacyUrl: "https://legacy.example.test/fake-work-01",
    media: {
      path: "fixtures/synthetic-cover.jpg",
      checksum: "b".repeat(64),
      approved: true,
    },
    variants: [{ key: "variant-fixture-01-print" }, { key: "variant-fixture-01-small" }],
  });
});


test("[MIG-04] synthetic fixture reviews conflicting legacy identity for one work", () => {
  const second = {
    ...validRow,
    chave_variante: "variant-fixture-01-small",
    sku: "SYNTH-PA-004",
    id_legado_obra: "different-legacy-work-id",
    id_legado_variante: "old-variant-fixture-01-small",
    url_legada_obra: "https://legacy.example.test/another-work-url",
    url_legada_variante: "https://legacy.example.test/fake-variant-01-small",
    atributos: JSON.stringify([{ name: "Formato", value: "20 × 30 cm" }]),
  };
  const result = normalizeReconciledCsv(csv([validRow, second]));

  expect(result.manifest.works).toEqual([]);
  expect(result.report.recordsInReview).toEqual([
    expect.objectContaining({ rowNumber: 2, reasons: ["identity_conflict"] }),
    expect.objectContaining({ rowNumber: 3, reasons: ["identity_conflict"] }),
  ]);
});

test("[MIG-04] synthetic fixture reviews divergent approved main images for one work", () => {
  const first = {
    ...validRow,
    midia_principal: "fixtures/synthetic-cover-a.jpg",
    midia_checksum: "a".repeat(64),
    midia_chave_obra: validRow.chave_obra,
    midia_aprovada: "sim",
  };
  const second = {
    ...validRow,
    chave_variante: "variant-fixture-01-small",
    sku: "SYNTH-PA-005",
    id_legado_variante: "old-variant-fixture-01-small",
    url_legada_variante: "https://legacy.example.test/fake-variant-01-small",
    atributos: JSON.stringify([{ name: "Formato", value: "20 × 30 cm" }]),
    midia_principal: "fixtures/synthetic-cover-b.jpg",
    midia_checksum: "b".repeat(64),
    midia_chave_obra: validRow.chave_obra,
    midia_aprovada: "sim",
  };
  const result = normalizeReconciledCsv(csv([first, second]));

  expect(result.manifest.works).toEqual([]);
  expect(result.report.recordsInReview).toEqual([
    expect.objectContaining({ rowNumber: 2, reasons: ["media_without_approved_link"] }),
    expect.objectContaining({ rowNumber: 3, reasons: ["media_without_approved_link"] }),
  ]);
});

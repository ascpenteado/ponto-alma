export const RECONCILED_CSV_HEADERS = Object.freeze({
  workKey: "chave_obra",
  variantKey: "chave_variante",
  title: "titulo",
  slug: "slug",
  category: "categoria",
  author: "autoria",
  description: "descricao",
  legacyWorkId: "id_legado_obra",
  legacyVariantId: "id_legado_variante",
  legacyWorkUrl: "url_legada_obra",
  legacyVariantUrl: "url_legada_variante",
  sku: "sku",
  attributes: "atributos",
  commercialMode: "modo_comercial",
  approvedPrice: "preco_aprovado",
  mediaPath: "midia_principal",
  mediaChecksum: "midia_checksum",
  mediaWorkKey: "midia_chave_obra",
  mediaApproved: "midia_aprovada",
});

const REQUIRED_HEADERS = [
  "workKey",
  "variantKey",
  "title",
  "slug",
  "sku",
  "attributes",
  "commercialMode",
];

export function parseCsv(text) {
  const input = String(text).replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];

    if (quoted) {
      if (character === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"') {
      if (field.length > 0) throw new Error(`Unexpected quote at character ${index + 1}.`);
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      row.push(field);
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
      field = "";
      if (character === "\r" && input[index + 1] === "\n") index += 1;
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error("CSV ends inside a quoted field.");
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((value) => value.length > 0)) rows.push(row);
  }
  if (rows.length === 0) throw new Error("CSV has no header row.");
  return rows;
}

function trimmed(value) {
  return String(value ?? "").trim();
}

function addReason(record, reason) {
  record.reasons.add(reason);
}

function groupBy(records, getKey) {
  const groups = new Map();
  for (const record of records) {
    const key = getKey(record);
    if (!key) continue;
    const group = groups.get(key) ?? [];
    group.push(record);
    groups.set(key, group);
  }
  return groups;
}

function parseAttributes(value, rowNumber) {
  if (!value.trim()) return [];
  let attributes;
  try {
    attributes = JSON.parse(value);
  } catch {
    throw new Error(`Row ${rowNumber}: atributos must be a JSON array.`);
  }
  if (
    !Array.isArray(attributes) ||
    attributes.some(
      (attribute) =>
        !attribute ||
        typeof attribute.name !== "string" ||
        typeof attribute.value !== "string",
    )
  ) {
    throw new Error(`Row ${rowNumber}: atributos must contain string name/value pairs.`);
  }
  return attributes.map(({ name, value: attributeValue }) => ({
    name,
    value: attributeValue,
  }));
}

function mapRecord(values, rowNumber) {
  const get = (key) => trimmed(values[RECONCILED_CSV_HEADERS[key]]);
  const workKey = get("workKey");
  const variantKey = get("variantKey");
  const title = get("title");
  const slug = get("slug");
  const sku = get("sku");
  const commercialMode = get("commercialMode");
  const rawPrice = get("approvedPrice");
  const record = {
    rowNumber,
    workKey,
    variantKey,
    title,
    slug,
    category: get("category"),
    author: get("author"),
    description: get("description"),
    legacyWorkId: get("legacyWorkId") || null,
    legacyVariantId: get("legacyVariantId") || null,
    legacyWorkUrl: get("legacyWorkUrl") || null,
    legacyVariantUrl: get("legacyVariantUrl") || null,
    sku,
    attributes: parseAttributes(values[RECONCILED_CSV_HEADERS.attributes] ?? "", rowNumber),
    commercialMode,
    approvedPrice: null,
    mediaPath: get("mediaPath"),
    mediaChecksum: get("mediaChecksum"),
    mediaWorkKey: get("mediaWorkKey"),
    mediaApproved: get("mediaApproved").toLowerCase(),
    reasons: new Set(),
  };

  if (!workKey || !variantKey || !title || !slug || !sku) addReason(record, "ambiguous_identity");
  if (commercialMode !== "venda" && commercialMode !== "consulta") {
    addReason(record, "invalid_commercial_mode");
  }
  if (commercialMode === "venda") {
    if (!/^\d+(?:[.,]\d{1,2})?$/.test(rawPrice)) {
      addReason(record, "price_not_approved");
    } else {
      record.approvedPrice = rawPrice.replace(",", ".");
    }
  }

  const hasMediaFields = Boolean(
    record.mediaPath || record.mediaChecksum || record.mediaWorkKey || record.mediaApproved,
  );
  if (
    hasMediaFields &&
    (!record.mediaPath || !record.mediaChecksum || record.mediaWorkKey !== workKey || !["sim", "yes", "true"].includes(record.mediaApproved))
  ) {
    addReason(record, "media_without_approved_link");
  }

  return record;
}

function firstNonEmpty(records, field) {
  return records.map((record) => record[field]).find((value) => value !== null && value !== "") ?? null;
}

function approvedWork(records) {
  const mediaRecord = records.find((record) => record.mediaPath);
  return {
    key: records[0].workKey,
    slug: firstNonEmpty(records, "slug"),
    title: firstNonEmpty(records, "title"),
    category: firstNonEmpty(records, "category"),
    author: firstNonEmpty(records, "author"),
    description: firstNonEmpty(records, "description"),
    legacyId: firstNonEmpty(records, "legacyWorkId"),
    legacyUrl: firstNonEmpty(records, "legacyWorkUrl"),
    media: mediaRecord
      ? {
          path: mediaRecord.mediaPath,
          checksum: mediaRecord.mediaChecksum,
          approved: true,
        }
      : null,
    variants: records.map((record) => ({
      key: record.variantKey,
      sku: record.sku,
      legacyId: record.legacyVariantId,
      legacyUrl: record.legacyVariantUrl,
      attributes: record.attributes,
      commercialMode: record.commercialMode,
      approvedPrice: record.approvedPrice,
    })),
  };
}

export function normalizeReconciledCsv(text) {
  const rows = parseCsv(text);
  const headers = rows[0];
  const headerIndexes = new Map(headers.map((header, index) => [header, index]));
  if (headerIndexes.size !== headers.length) throw new Error("CSV contains duplicate headers.");

  const missingHeaders = REQUIRED_HEADERS
    .map((key) => RECONCILED_CSV_HEADERS[key])
    .filter((header) => !headerIndexes.has(header));
  if (missingHeaders.length > 0) {
    throw new Error(`CSV is missing required headers: ${missingHeaders.join(", ")}.`);
  }

  const records = rows.slice(1).map((cells, index) => {
    if (cells.length !== headers.length) {
      throw new Error(`Row ${index + 2} has ${cells.length} columns; expected ${headers.length}.`);
    }
    const values = Object.fromEntries(
      headers.map((header, columnIndex) => [header, cells[columnIndex]]),
    );
    return mapRecord(values, index + 2);
  });

  for (const workRecords of groupBy(records, (record) => record.workKey).values()) {
    for (const field of ["title", "slug", "category", "author", "description", "legacyWorkId", "legacyWorkUrl"]) {
      const distinctValues = new Set(workRecords.map((record) => record[field]).filter(Boolean));
      if (distinctValues.size > 1) {
        for (const record of workRecords) addReason(record, "identity_conflict");
      }
    }
  }

  for (const workRecords of groupBy(records, (record) => record.workKey).values()) {
    for (const field of ["mediaPath", "mediaChecksum", "mediaWorkKey", "mediaApproved"]) {
      const distinctValues = new Set(workRecords.map((record) => record[field]).filter(Boolean));
      if (distinctValues.size > 1) {
        for (const record of workRecords) addReason(record, "media_without_approved_link");
      }
    }
  }

  for (const variantRecords of groupBy(records, (record) => record.variantKey).values()) {
    if (variantRecords.length > 1) {
      for (const record of variantRecords) addReason(record, "identity_conflict");
    }
  }

  for (const tupleRecords of groupBy(
    records,
    (record) => JSON.stringify([
      record.workKey,
      record.attributes
        .map(({ name, value }) => [name, value])
        .sort(([leftName, leftValue], [rightName, rightValue]) =>
          leftName === rightName
            ? leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0
            : leftName < rightName ? -1 : 1,
        ),
    ]),
  ).values()) {
    const distinctVariants = new Set(tupleRecords.map((record) => record.variantKey));
    if (distinctVariants.size > 1) {
      for (const record of tupleRecords) addReason(record, "identity_conflict");
    }
  }

  for (const skuRecords of groupBy(records, (record) => record.sku.toLowerCase()).values()) {
    const distinctVariants = new Set(skuRecords.map((record) => record.variantKey));
    if (distinctVariants.size > 1) {
      for (const record of skuRecords) addReason(record, "duplicate_sku");
    }
  }

  for (const [referenceField, identityField] of [
    ["slug", "workKey"],
    ["legacyWorkId", "workKey"],
    ["legacyWorkUrl", "workKey"],
    ["legacyVariantId", "variantKey"],
    ["legacyVariantUrl", "variantKey"],
  ]) {
    for (const referenceRecords of groupBy(records, (record) => record[referenceField]).values()) {
      const identities = new Set(referenceRecords.map((record) => record[identityField]));
      if (identities.size > 1) {
        for (const record of referenceRecords) addReason(record, "identity_conflict");
      }
    }
  }

  const workGroups = groupBy(records, (record) => record.workKey);
  for (const workRecords of workGroups.values()) {
    if (workRecords.some((record) => record.reasons.size > 0)) {
      for (const record of workRecords) {
        if (record.reasons.size === 0) addReason(record, "work_has_reviewed_variant");
      }
    }
  }

  const approvedWorks = [...workGroups.values()]
    .filter((workRecords) => workRecords.every((record) => record.reasons.size === 0))
    .map(approvedWork);
  const recordsInReview = records
    .filter((record) => record.reasons.size > 0)
    .map((record) => ({
      rowNumber: record.rowNumber,
      workKey: record.workKey || null,
      variantKey: record.variantKey || null,
      reasons: [...record.reasons].sort(),
    }));

  return {
    manifest: {
      schemaVersion: 1,
      sourceFormat: "ponto-alma-reconciled-csv-v1",
      works: approvedWorks,
    },
    report: {
      sourceRows: records.length,
      approvedRows: records.length - recordsInReview.length,
      recordsInReview,
    },
  };
}

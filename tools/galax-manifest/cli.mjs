#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { normalizeReconciledCsv } from "./src/index.mjs";

export async function generateManifest(inputPath, outputDirectory) {
  const source = await readFile(inputPath, "utf8");
  const result = normalizeReconciledCsv(source);
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(
    resolve(outputDirectory, "manifest.approved.json"),
    `${JSON.stringify(result.manifest, null, 2)}\n`,
  );
  await writeFile(
    resolve(outputDirectory, "manifest.report.json"),
    `${JSON.stringify(result.report, null, 2)}\n`,
  );
  return result.report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [inputPath, outputDirectory] = process.argv.slice(2);
  if (!inputPath || !outputDirectory) {
    console.error("Usage: node tools/galax-manifest/cli.mjs <reconciled.csv> <output-directory>");
    process.exitCode = 2;
  } else {
    try {
      const report = await generateManifest(inputPath, outputDirectory);
      console.log(
        `Wrote approved manifest and report: ${report.approvedRows} approved rows, ${report.recordsInReview.length} in review.`,
      );
      if (report.recordsInReview.length > 0) process.exitCode = 1;
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 2;
    }
  }
}

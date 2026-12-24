#!/usr/bin/env node
/**
 * Importa o dataset produzido pelo app NEXORA (/estudar → nexora-study-dataset.jsonl).
 *
 *   node scripts/import-app-dataset.mjs /caminho/nexora-study-dataset.jsonl
 *   node scripts/import-app-dataset.mjs dataset.jsonl --out data/raw/app-import.jsonl
 *
 * Valida cada linha (schema, duplicata, segredo) e acumula em data/raw/.
 * Nunca sobrescreve registros bons: deduplica por file|task|at.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { datasetStats, validateRecord, validateLines } from "./validate-dataset.mjs";

const SECRET_PATTERNS = [
  /gh[pousr]_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /sk-[A-Za-z0-9]{20,}/,
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /nxr_[A-Za-z0-9]{16,}/
];

export function recordKey(record) {
  return `${record.file}|${record.task}|${record.at}`;
}

/** Filtra registros válidos e sem segredos, removendo duplicatas. */
export function importRecords(text, existing = []) {
  const byKey = new Map(existing.map(record => [recordKey(record), record]));
  const errors = [];
  let skipped = 0;

  for (const [index, rawLine] of text.split("\n").entries()) {
    const line = rawLine.trim();
    if (!line) continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      errors.push(`linha ${index + 1}: JSON inválido`);
      skipped++;
      continue;
    }
    const validation = validateRecord(record);
    if (validation.length > 0) {
      errors.push(`linha ${index + 1}: ${validation.join("; ")}`);
      skipped++;
      continue;
    }
    if (SECRET_PATTERNS.some(pattern => pattern.test(JSON.stringify(record)))) {
      errors.push(`linha ${index + 1}: possível segredo`);
      skipped++;
      continue;
    }
    byKey.set(recordKey(record), record);
  }

  return { records: [...byKey.values()], errors, skipped };
}

export function toJsonl(records) {
  return records.map(record => JSON.stringify(record)).join("\n") + (records.length ? "\n" : "");
}

if (process.argv[1] && process.argv[1].endsWith("import-app-dataset.mjs")) {
  const args = process.argv.slice(2);
  const input = args.find(arg => !arg.startsWith("--") && !arg.startsWith("="));
  const outIndex = args.indexOf("--out");
  const output = outIndex !== -1 ? args[outIndex + 1] : "data/raw/app-import.jsonl";

  if (!input) {
    console.error("Uso: node scripts/import-app-dataset.mjs <arquivo.jsonl> [--out data/raw/app-import.jsonl]");
    process.exit(2);
  }

  try {
    const existing = existsSync(output) ? validateLines(readFileSync(output, "utf8")).records : [];
    const { records, errors, skipped } = importRecords(readFileSync(input, "utf8"), existing);
    for (const error of errors) console.error("IGNORADO:", error);
    mkdirSync(path.dirname(output), { recursive: true });
    writeFileSync(output, toJsonl(records));
    const stats = datasetStats(records);
    console.log(`${output}: ${stats.total} registro(s), ${stats.ok} ok (${stats.rate}%), ${skipped} ignorado(s).`);
  } catch (error) {
    console.error(`Falha na importação: ${error.message}`);
    process.exit(1);
  }
}

#!/usr/bin/env node
/**
 * Validador do dataset JSONL da NEXORA.
 *   node scripts/validate-dataset.mjs data/sample.jsonl
 *   node scripts/validate-dataset.mjs --stats data/sample.jsonl
 *
 * Checa schema mínimo, duplicatas e possíveis segredos.
 */
import { readFileSync } from "node:fs";

const REQUIRED = { file: "string", task: "string", ok: "boolean", summary: "string", steps: "number", at: "number" };

const SECRET_PATTERNS = [
  /gh[pousr]_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /sk-[A-Za-z0-9]{20,}/,
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /nxr_[A-Za-z0-9]{16,}/
];

export function validateRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return ["registro não é um objeto"];
  const errors = [];
  for (const [key, type] of Object.entries(REQUIRED)) {
    if (typeof record[key] !== type) errors.push(`${key}: esperado ${type}`);
  }
  if (typeof record.file === "string" && record.file.trim() === "") errors.push("file vazio");
  if (typeof record.task === "string" && record.task.trim() === "") errors.push("task vazia");
  if (typeof record.steps === "number" && (!Number.isInteger(record.steps) || record.steps < 0)) errors.push("steps inválido");
  if (record.evidence !== undefined && typeof record.evidence !== "string") errors.push("evidence deve ser string");
  if (record.diff !== undefined && typeof record.diff !== "string") errors.push("diff deve ser string");
  if (record.verification !== undefined && typeof record.verification !== "string") errors.push("verification deve ser string");
  return errors;
}

export function validateLines(text) {
  const records = [];
  const errors = [];
  const seen = new Set();

  text.split("\n").forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let record;
    try {
      record = JSON.parse(trimmed);
    } catch {
      errors.push(`linha ${index + 1}: JSON inválido`);
      return;
    }
    for (const error of validateRecord(record)) errors.push(`linha ${index + 1}: ${error}`);

    const key = `${record.file}|${record.task}|${record.at}`;
    if (seen.has(key)) errors.push(`linha ${index + 1}: registro duplicado`);
    seen.add(key);

    const json = JSON.stringify(record);
    if (SECRET_PATTERNS.some(pattern => pattern.test(json))) {
      errors.push(`linha ${index + 1}: possível segredo no texto`);
    }
    records.push(record);
  });

  return { records, errors };
}

export function datasetStats(records) {
  const total = records.length;
  const ok = records.filter(record => record.ok).length;
  return { total, ok, failed: total - ok, rate: total === 0 ? 0 : Math.round((ok / total) * 100) };
}

if (process.argv[1] && process.argv[1].endsWith("validate-dataset.mjs")) {
  const args = process.argv.slice(2);
  const stats = args.includes("--stats");
  const files = args.filter(arg => !arg.startsWith("--"));

  if (files.length === 0) {
    console.error("Uso: node scripts/validate-dataset.mjs [--stats] <arquivo.jsonl> [...]");
    process.exit(2);
  }

  let failed = false;
  for (const file of files) {
    try {
      const { records, errors } = validateLines(readFileSync(file, "utf8"));
      for (const error of errors) console.error(`${file}: ${error}`);
      const summary = datasetStats(records);
      console.log(`${file}: ${summary.total} registro(s), ${summary.ok} ok (${summary.rate}%)${stats ? "" : ""}`);
      if (errors.length > 0) failed = true;
    } catch (error) {
      console.error(`${file}: não foi possível ler (${error.message})`);
      failed = true;
    }
  }
  process.exit(failed ? 1 : 0);
}

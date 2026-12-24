#!/usr/bin/env node
/**
 * Portão de qualidade ANTES do treino.
 *
 * Só libera fine-tuning quando:
 *  1. evals/baseline.md está preenchido (sem "(pendente)");
 *  2. há exemplos de conversa suficientes (padrão: mínimo 50).
 *
 *   node scripts/check-readiness.mjs [--dataset data/train/chat.jsonl] [--min 50]
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function checkBaseline(text) {
  const errors = [];
  if (!text || typeof text !== "string") return ["evals/baseline.md não encontrado."];
  if (text.includes("(pendente)")) errors.push("evals/baseline.md ainda tem linhas '(pendente)'.");
  const rows = text.split("\n").filter(line => /^\|\s*0\d\d-/.test(line));
  if (rows.length < 3) errors.push("evals/baseline.md precisa das 3 tarefas preenchidas.");
  for (const row of rows) {
    const cells = row.split("|").map(cell => cell.trim()).filter(Boolean);
    if (cells.length < 4 || !cells[2] || cells[2] === "(pendente)") {
      errors.push(`linha de baseline incompleta: ${row.slice(0, 80)}`);
    }
  }
  return errors;
}

export function checkDataset(text, minExamples = 50) {
  const errors = [];
  const examples = String(text ?? "").split("\n").filter(line => line.trim()).map(line => {
    try { return JSON.parse(line); } catch { return null; }
  });
  const valid = examples.filter(item =>
    item && Array.isArray(item.messages) && item.messages.length >= 2 &&
    item.messages.some(m => m.role === "user") && item.messages.some(m => m.role === "assistant")
  );
  if (valid.length < minExamples) {
    errors.push(`dataset tem ${valid.length} exemplo(s) válido(s); mínimo para treino é ${minExamples}.`);
  }
  return { errors, count: valid.length };
}

export function checkReadiness({ baselinePath, datasetPath, minExamples = 50 } = {}) {
  const base = baselinePath ?? path.join(ROOT, "evals", "baseline.md");
  const dataset = datasetPath ?? path.join(ROOT, "data", "train", "chat.jsonl");
  const errors = [];

  errors.push(...checkBaseline(existsSync(base) ? readFileSync(base, "utf8") : ""));
  const data = checkDataset(existsSync(dataset) ? readFileSync(dataset, "utf8") : "", minExamples);
  errors.push(...data.errors);

  return { ready: errors.length === 0, errors, examples: data.count };
}

if (process.argv[1] && process.argv[1].endsWith("check-readiness.mjs")) {
  const args = process.argv.slice(2);
  const datasetIndex = args.indexOf("--dataset");
  const minIndex = args.indexOf("--min");
  const result = checkReadiness({
    datasetPath: datasetIndex !== -1 ? args[datasetIndex + 1] : undefined,
    minExamples: minIndex !== -1 ? Number(args[minIndex + 1]) : 50
  });
  if (!result.ready) {
    for (const error of result.errors) console.error("BLOQUEADO:", error);
    console.error("Treino não iniciado. Preencha a linha de base e acumule exemplos verificados primeiro.");
    process.exit(1);
  }
  console.log(`PRONTO: ${result.examples} exemplo(s), linha de base preenchida.`);
}

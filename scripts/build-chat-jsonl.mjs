#!/usr/bin/env node
/**
 * Converte registros do estudo (file/task/ok/summary/evidence...) em exemplos
 * de conversa prontos para fine-tuning (formato messages OpenAI).
 *
 *   node scripts/build-chat-jsonl.mjs data/curated/dataset.jsonl
 *   node scripts/build-chat-jsonl.mjs data/splits/train.jsonl --out data/train/chat.jsonl
 *
 * Só entram registros bem-sucedidos com resumo não vazio e sem segredos.
 * O arquivo de saída é JSONL de {"messages":[...],"meta":{...}}.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { validateLines } from "./validate-dataset.mjs";
import { recordKey } from "./import-app-dataset.mjs";

export const TRAIN_SYSTEM_PROMPT = [
  "Você é a NEXORA, uma engenheira de software autônoma.",
  "Resolva a tarefa no arquivo indicado com passes curtos e verificáveis.",
  "Explique o que fez com clareza e apresente as evidências dos comandos executados.",
  "Não invente resultado: se algo falhou, diga o que falhou e como corrigiu."
].join(" ");

const MAX_CONTENT = 12000;

function clamp(text, max = MAX_CONTENT) {
  const clean = String(text ?? "").trim();
  return clean.length > max ? clean.slice(0, max) + "\n…(truncado)" : clean;
}

/** Converte um registro validado em exemplo de conversa, ou null se não servir. */
export function toChatExample(record) {
  if (!record.ok || typeof record.summary !== "string" || record.summary.trim().length < 3) {
    return null;
  }

  const user = `Arquivo: ${record.file}\nTarefa: ${record.task}`;
  const parts = [clamp(record.summary, 4000)];
  if (record.evidence?.trim()) parts.push(`Evidência:\n${clamp(record.evidence, 6000)}`);
  if (record.verification?.trim()) parts.push(`Verificação:\n${clamp(record.verification, 3000)}`);
  if (record.diff?.trim()) parts.push(`Diff:\n${clamp(record.diff, 6000)}`);

  return {
    messages: [
      { role: "system", content: TRAIN_SYSTEM_PROMPT },
      { role: "user", content: user },
      { role: "assistant", content: parts.join("\n\n") }
    ],
    meta: { file: record.file, task: record.task, at: record.at }
  };
}

export function buildChatExamples(text) {
  const { records, errors } = validateLines(text);
  const seen = new Set();
  const examples = [];
  let skipped = 0;

  for (const record of records) {
    const key = recordKey(record);
    if (seen.has(key)) { skipped++; continue; }
    const example = toChatExample(record);
    if (!example) { skipped++; continue; }
    seen.add(key);
    examples.push(example);
  }

  return { examples, errors, skipped };
}

if (process.argv[1] && process.argv[1].endsWith("build-chat-jsonl.mjs")) {
  const args = process.argv.slice(2);
  const input = args.find(arg => !arg.startsWith("--"));
  const outIndex = args.indexOf("--out");
  const output = outIndex !== -1 ? args[outIndex + 1] : "data/train/chat.jsonl";

  if (!input) {
    console.error("Uso: node scripts/build-chat-jsonl.mjs <dataset.jsonl> [--out data/train/chat.jsonl]");
    process.exit(2);
  }

  try {
    const { examples, errors, skipped } = buildChatExamples(readFileSync(input, "utf8"));
    for (const error of errors) console.error("IGNORADO:", error);
    mkdirSync(path.dirname(output), { recursive: true });
    writeFileSync(output, examples.map(item => JSON.stringify(item)).join("\n") + (examples.length ? "\n" : ""));
    console.log(`${output}: ${examples.length} exemplo(s) de conversa, ${skipped} ignorado(s).`);
  } catch (error) {
    console.error(`Falha: ${error.message}`);
    process.exit(1);
  }
}

#!/usr/bin/env node
/**
 * Roda as tarefas de avaliação contra um agente OpenAI-compatible (o gateway
 * NEXORA ou outro) e salva o resultado em evals/results/<modelo>.json.
 *
 *   NEXORA_API_URL=https://.../v1 NEXORA_API_KEY=... \
 *     node evals/run-agent.mjs --model nexora-1
 *
 * Sem URL/chave, informa que a avaliação não pode ser feita e sai com erro
 * (nunca inventa resultado).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadTasks, summarizeResults } from "./run.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM = [
  "Você é a NEXORA, engenheira de software autônoma.",
  "Responda com um plano curto e depois o código completo do arquivo em bloco ``` ... ```.",
  "Não descreva mudanças sem entregar o código.",
  "Se não puder resolver, responda exatamente FINAL: bloqueado e explique o motivo."
].join(" ");

export function pickFirstCodeBlock(text) {
  const match = String(text ?? "").match(/```[a-zA-Z0-9_+-]*\n?([\s\S]*?)```/);
  return match ? match[1].trim() : null;
}

export function parseAgentReply(text) {
  const clean = String(text ?? "").trim();
  if (/FINAL:\s*bloqueado/i.test(clean)) return { blocked: true, code: null, plan: clean };
  return { blocked: false, code: pickFirstCodeBlock(clean), plan: clean };
}

async function callCompletion(baseUrl, apiKey, model, messages) {
  const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
      max_tokens: 3000,
      stream: false
    })
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }
  const data = await response.json();
  return data.choices?.[0]?.message?.content ?? "";
}

async function main() {
  const args = process.argv.slice(2);
  const modelIndex = args.indexOf("--model");
  const model = modelIndex !== -1 ? args[modelIndex + 1] : "nexora-1";
  const baseUrl = process.env.NEXORA_API_URL ?? "";
  const apiKey = process.env.NEXORA_API_KEY ?? "";

  if (!baseUrl || !apiKey) {
    console.error("Configure NEXORA_API_URL e NEXORA_API_KEY para rodar a avaliação.");
    process.exit(2);
  }

  const { tasks, errors } = loadTasks();
  if (errors.length > 0) {
    for (const error of errors) console.error("ERRO:", error);
    process.exit(1);
  }

  const results = [];
  for (const task of tasks) {
    const started = Date.now();
    try {
      const reply = await callCompletion(baseUrl, apiKey, model, [
        { role: "system", content: SYSTEM },
        { role: "user", content: task.goal }
      ]);
      const parsed = parseAgentReply(reply);
      results.push({
        task: task.id,
        ok: !parsed.blocked && Boolean(parsed.code),
        blocked: parsed.blocked,
        has_code: Boolean(parsed.code),
        steps: 1,
        seconds: Math.round((Date.now() - started) / 1000),
        output: parsed.plan.slice(0, 2000)
      });
      console.log(`${task.id}: ${parsed.blocked ? "bloqueado" : parsed.code ? "código entregue" : "sem código"}`);
    } catch (error) {
      results.push({
        task: task.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        steps: 1,
        seconds: Math.round((Date.now() - started) / 1000)
      });
      console.error(`${task.id}: ERRO ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const safeName = model.replace(/[^a-zA-Z0-9._-]+/g, "_");
  const output = path.join(ROOT, "results", `${safeName}.json`);
  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify({
    model,
    at: Date.now(),
    base_url: baseUrl,
    results
  }, null, 2) + "\n");

  const summary = summarizeResults(results);
  console.log(`${model}: ${summary.ok}/${summary.total} (${summary.rate}%) → ${output}`);
}

if (process.argv[1] && process.argv[1].endsWith("run-agent.mjs")) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}

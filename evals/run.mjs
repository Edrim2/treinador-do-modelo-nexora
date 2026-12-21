#!/usr/bin/env node
/**
 * Ferramentas das avaliações:
 *   node evals/run.mjs --check    valida as tarefas em tasks/
 *   node evals/run.mjs --report   resume os resultados em results/
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

export function validateTask(task) {
  const errors = [];
  if (!task || typeof task !== "object") return ["tarefa não é um objeto"];
  if (typeof task.id !== "string" || !/^[a-z0-9-]+$/i.test(task.id)) errors.push("id inválido");
  if (typeof task.goal !== "string" || task.goal.trim() === "") errors.push("goal obrigatório");
  if (task.files !== undefined && (!Array.isArray(task.files) || task.files.some(f => typeof f !== "string"))) {
    errors.push("files deve ser uma lista de strings");
  }
  if (task.accept !== undefined && (!Array.isArray(task.accept) || task.accept.some(c => typeof c !== "string"))) {
    errors.push("accept deve ser uma lista de comandos");
  }
  if (task.maxSteps !== undefined && (!Number.isInteger(task.maxSteps) || task.maxSteps < 1)) {
    errors.push("maxSteps deve ser inteiro positivo");
  }
  return errors;
}

export function loadTasks(directory = path.join(ROOT, "tasks")) {
  if (!existsSync(directory)) return { tasks: [], errors: [`pasta não encontrada: ${directory}`] };
  const tasks = [];
  const errors = [];
  const ids = new Set();
  for (const name of readdirSync(directory).filter(n => n.endsWith(".json")).sort()) {
    try {
      const task = JSON.parse(readFileSync(path.join(directory, name), "utf8"));
      for (const error of validateTask(task)) errors.push(`${name}: ${error}`);
      if (ids.has(task.id)) errors.push(`${name}: id duplicado ${task.id}`);
      ids.add(task.id);
      tasks.push(task);
    } catch (error) {
      errors.push(`${name}: JSON inválido (${error.message})`);
    }
  }
  if (tasks.length === 0) errors.push("nenhuma tarefa encontrada");
  return { tasks, errors };
}

export function summarizeResults(results) {
  const total = results.length;
  const ok = results.filter(r => r.ok).length;
  const steps = results.reduce((sum, r) => sum + (r.steps ?? 0), 0);
  return { total, ok, failed: total - ok, rate: total ? Math.round((ok / total) * 100) : 0, steps };
}

if (process.argv[1] && process.argv[1].endsWith("run.mjs")) {
  const flag = process.argv[2] ?? "--check";
  if (flag === "--check") {
    const { tasks, errors } = loadTasks();
    for (const error of errors) console.error("ERRO:", error);
    console.log(`${tasks.length} tarefa(s) válida(s).`);
    process.exit(errors.length ? 1 : 0);
  } else if (flag === "--report") {
    const directory = path.join(ROOT, "results");
    const files = existsSync(directory) ? readdirSync(directory).filter(f => f.endsWith(".json")) : [];
    if (files.length === 0) {
      console.log("Nenhum resultado em evals/results/. Rode as tarefas e salve {model, results}.");
      process.exit(0);
    }
    for (const file of files.sort()) {
      const data = JSON.parse(readFileSync(path.join(directory, file), "utf8"));
      const summary = summarizeResults(Array.isArray(data.results) ? data.results : []);
      console.log(`${data.model ?? file}: ${summary.ok}/${summary.total} (${summary.rate}%) · ${summary.steps} passos`);
    }
  } else {
    console.error("Use --check ou --report.");
    process.exit(2);
  }
}

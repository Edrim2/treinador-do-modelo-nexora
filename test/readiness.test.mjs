import test from "node:test";
import assert from "node:assert/strict";

import { checkBaseline, checkDataset, checkReadiness } from "../scripts/check-readiness.mjs";

const goodBaseline = [
  "# Linha de base",
  "",
  "| Tarefa | Modelo/agente | Resultado | Passos | Tempo |",
  "| --- | --- | --- | --- | --- |",
  "| 001-criar-arquivo | copilot gpt-4o | ok | 2 | 4s |",
  "| 002-corrigir-teste | copilot gpt-4o | falhou | 3 | 6s |",
  "| 003-editar-funcao | copilot gpt-4o | ok | 4 | 8s |"
].join("\n");

const chatExample = JSON.stringify({
  messages: [
    { role: "system", content: "sys" },
    { role: "user", content: "fazer x" },
    { role: "assistant", content: "feito" }
  ]
});

test("checkBaseline recusa linha de base pendente", () => {
  assert.deepEqual(checkBaseline(goodBaseline), []);
  const errors = checkBaseline(goodBaseline.replace("| ok | 2 |", "| (pendente) | 2 |"));
  assert.ok(errors.some(error => error.includes("pendente")));
  assert.ok(checkBaseline("").length > 0);
});

test("checkDataset exige volume mínimo e mensagens válidas", () => {
  const two = checkDataset([chatExample, chatExample].join("\n"), 3);
  assert.equal(two.count, 2);
  assert.ok(two.errors.some(error => error.includes("mínimo")));

  const three = checkDataset([chatExample, chatExample, chatExample, "{invalido}"].join("\n"), 3);
  assert.equal(three.count, 3);
  assert.deepEqual(three.errors, []);
});

test("checkReadiness aprova só com evidência completa", () => {
  const result = checkReadiness({
    baselinePath: "evals/baseline.md",
    datasetPath: "data/train/chat.jsonl",
    minExamples: 50
  });
  assert.equal(result.ready, false);
  assert.ok(result.errors.length >= 2);
});

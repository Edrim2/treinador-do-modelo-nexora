import test from "node:test";
import assert from "node:assert/strict";

import { importRecords, recordKey, toJsonl } from "../scripts/import-app-dataset.mjs";
import { buildChatExamples, toChatExample } from "../scripts/build-chat-jsonl.mjs";
import { parseAgentReply, pickFirstCodeBlock } from "../evals/run-agent.mjs";
import { summarizeResults } from "../evals/run.mjs";

const good = {
  file: "src/soma.ts",
  task: "Adicionar teste da função soma",
  ok: true,
  summary: "teste criado e passando",
  steps: 4,
  evidence: "$ node --test\n# pass 1",
  at: 1766000000000
};

test("importRecords acumula sem duplicar e descarta inválidos/segredos", () => {
  const first = importRecords(toJsonl([good]));
  assert.equal(first.records.length, 1);
  assert.deepEqual(first.errors, []);

  const bad = { ...good, at: good.at + 1, evidence: "ghp_" + "a".repeat(36) };
  const second = importRecords([toJsonl([good]), toJsonl([bad])].join("\n"), first.records);
  assert.equal(second.records.length, 1);
  assert.equal(second.errors.length, 1);
  assert.match(second.errors[0], /segredo|obrigat|esperado/i);
  assert.equal(recordKey(good), "src/soma.ts|Adicionar teste da função soma|1766000000000");
});

test("toChatExample só aceita registros bem-sucedidos e monta mensagens", () => {
  const example = toChatExample(good);
  assert.deepEqual(example.messages.map(m => m.role), ["system", "user", "assistant"]);
  assert.match(example.messages[1].content, /src\/soma\.ts/);
  assert.match(example.messages[2].content, /teste criado/);
  assert.match(example.messages[2].content, /Evidência/);
  assert.equal(toChatExample({ ...good, ok: false }), null);
  assert.equal(toChatExample({ ...good, summary: "" }), null);
});

test("buildChatExamples deduplica e relata ignorados", () => {
  const { examples, skipped } = buildChatExamples([toJsonl([good]), toJsonl([good, { ...good, at: 2, ok: false }])].join("\n"));
  assert.equal(examples.length, 1);
  assert.equal(skipped, 2);
});

test("parseAgentReply reconhece bloqueio e extrai código", () => {
  assert.deepEqual(parseAgentReply("FINAL: bloqueado: falta dependência"), {
    blocked: true,
    code: null,
    plan: "FINAL: bloqueado: falta dependência"
  });
  const ok = parseAgentReply("Vou criar o arquivo.\n```ts\nexport const ola = () => 'olá';\n```");
  assert.equal(ok.blocked, false);
  assert.equal(ok.code, "export const ola = () => 'olá';");
  assert.equal(pickFirstCodeBlock("sem bloco"), null);
});

test("summarizeResults resume avaliações", () => {
  assert.deepEqual(
    summarizeResults([{ ok: true, steps: 2 }, { ok: false, steps: 3 }]),
    { total: 2, ok: 1, failed: 1, rate: 50, steps: 5 }
  );
});

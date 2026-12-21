import test from "node:test";
import assert from "node:assert/strict";

import { datasetStats, validateLines, validateRecord } from "../scripts/validate-dataset.mjs";

const good = JSON.stringify({
  file: "src/a.ts", task: "criar teste", ok: true, summary: "ok", steps: 2, at: 1
});

test("aceita registro válido", () => {
  assert.deepEqual(validateRecord(JSON.parse(good)), []);
  const { records, errors } = validateLines(good);
  assert.equal(records.length, 1);
  assert.deepEqual(errors, []);
});

test("reprova campos faltando ou de tipo errado", () => {
  const errors = validateRecord({ file: "", task: 1, ok: "sim", steps: -1, at: "agora" });
  assert.ok(errors.some(e => e.includes("file vazio")));
  assert.ok(errors.some(e => e.includes("task: esperado string")));
  assert.ok(errors.some(e => e.includes("ok: esperado boolean")));
  assert.ok(errors.some(e => e.includes("steps inválido")));
  assert.ok(errors.some(e => e.includes("at: esperado number")));
  assert.deepEqual(validateRecord(null), ["registro não é um objeto"]);
});

test("reprova JSON inválido, duplicata e segredo", () => {
  const duplicated = [good, good].join("\n");
  const { errors } = validateLines(duplicated + "\n{quebrado}\n" + JSON.stringify({
    file: "b.ts", task: "x", ok: true, summary: "x", steps: 1, at: 2,
    evidence: "token ghp_" + "a".repeat(36)
  }));
  assert.ok(errors.some(e => e.includes("duplicado")));
  assert.ok(errors.some(e => e.includes("JSON inválido")));
  assert.ok(errors.some(e => e.includes("segredo")));
});

test("datasetStats calcula taxa de sucesso", () => {
  assert.deepEqual(datasetStats([]), { total: 0, ok: 0, failed: 0, rate: 0 });
  const records = [{ ok: true }, { ok: false }, { ok: true }];
  assert.deepEqual(datasetStats(records), { total: 3, ok: 2, failed: 1, rate: 67 });
});

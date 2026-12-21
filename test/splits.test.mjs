import test from "node:test";
import assert from "node:assert/strict";

import { contentHash, seededRandom, shuffle, splitRecords, toJsonl } from "../scripts/make-splits.mjs";

const records = Array.from({ length: 20 }, (_, i) => ({ file: `f${i}.ts`, task: `t${i}`, ok: true, summary: "", steps: 1, at: i }));

test("splitRecords é determinístico e sem sobreposição", () => {
  const a = splitRecords(records, { seed: 42 });
  const b = splitRecords(records, { seed: 42 });
  assert.deepEqual(a, b);

  const all = [...a.train, ...a.val, ...a.test];
  assert.equal(all.length, records.length);
  assert.equal(new Set(all.map(r => r.file)).size, records.length);
  assert.ok(a.train.length > a.val.length);
  assert.ok(a.test.length > 0);
});

test("splitRecords muda com outra seed", () => {
  const a = splitRecords(records, { seed: 1 });
  const b = splitRecords(records, { seed: 2 });
  assert.notDeepEqual(a.train.map(r => r.file), b.train.map(r => r.file));
});

test("splitRecords lida com datasets pequenos", () => {
  assert.deepEqual(splitRecords([]), { train: [], val: [], test: [] });
  assert.equal(splitRecords(records.slice(0, 1)).train.length, 1);
  assert.equal(splitRecords(records.slice(0, 2)).val.length, 1);
  assert.equal(splitRecords(records.slice(0, 5)).test.length, 0);
});

test("splitRecords recusa proporções inválidas", () => {
  assert.throws(() => splitRecords(records, { train: 0 }), /Proporções inválidas/);
  assert.throws(() => splitRecords(records, { train: 0.95, val: 0.1 }), /Proporções inválidas/);
});

test("shuffle e hash são estáveis", () => {
  assert.deepEqual(shuffle([1, 2, 3, 4], 7), shuffle([1, 2, 3, 4], 7));
  assert.equal(seededRandom(1)(), seededRandom(1)());
  assert.equal(contentHash("abc"), contentHash("abc"));
  assert.notEqual(contentHash("abc"), contentHash("abd"));
});

test("toJsonl escreve uma linha por registro", () => {
  const text = toJsonl(records.slice(0, 3));
  assert.equal(text.trim().split("\n").length, 3);
  assert.equal(JSON.parse(text.split("\n")[0]).file, "f0.ts");
  assert.equal(toJsonl([]), "");
});

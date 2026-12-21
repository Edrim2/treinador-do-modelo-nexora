#!/usr/bin/env node
/**
 * Divide um dataset JSONL em treino/validação/teste.
 *
 *   node scripts/make-splits.mjs data/sample.jsonl
 *   node scripts/make-splits.mjs --seed 7 --train 0.8 --val 0.1 /caminho/nexora-study-dataset.jsonl
 *
 * Escreve data/splits/{train,val,test}.jsonl e data/splits/manifest.json.
 * Valida cada registro antes (schema, duplicata, segredo).
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

import { datasetStats, validateLines } from "./validate-dataset.mjs";

/** PRNG determinístico (mulberry32). */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(items, seed = 42) {
  const random = seededRandom(seed);
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Divide os registros em treino/validação/teste de forma determinística.
 * Garante que nenhum registro aparece em dois conjuntos.
 */
export function splitRecords(records, { train = 0.8, val = 0.1, seed = 42 } = {}) {
  const total = records.length;
  if (total === 0) return { train: [], val: [], test: [] };
  if (train <= 0 || val < 0 || train + val >= 1) {
    throw new Error("Proporções inválidas: use train > 0 e train + val < 1.");
  }

  const ordered = shuffle(records, seed);
  const valCount = total >= 3 ? Math.max(1, Math.floor(total * val)) : total >= 2 ? 1 : 0;
  const testCount = total >= 10 ? Math.max(1, Math.floor(total * (1 - train - val))) : 0;
  const trainCount = total - valCount - testCount;

  return {
    train: ordered.slice(0, trainCount),
    val: ordered.slice(trainCount, trainCount + valCount),
    test: ordered.slice(trainCount + valCount)
  };
}

export function toJsonl(records) {
  return records.map(record => JSON.stringify(record)).join("\n") + (records.length > 0 ? "\n" : "");
}

export function contentHash(text) {
  return createHash("sha256").update(text).digest("hex");
}

function parseArgs(argv) {
  const options = { seed: 42, train: 0.8, val: 0.1, input: "" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--seed") options.seed = Number(argv[++i]);
    else if (arg === "--train") options.train = Number(argv[++i]);
    else if (arg === "--val") options.val = Number(argv[++i]);
    else if (!arg.startsWith("--")) options.input = arg;
  }
  return options;
}

if (process.argv[1] && process.argv[1].endsWith("make-splits.mjs")) {
  const options = parseArgs(process.argv.slice(2));
  if (!options.input) {
    console.error("Uso: node scripts/make-splits.mjs [--seed N] [--train 0.8] [--val 0.1] <arquivo.jsonl>");
    process.exit(2);
  }
  if (!existsSync(options.input)) {
    console.error(`Arquivo não encontrado: ${options.input}`);
    process.exit(1);
  }

  const text = readFileSync(options.input, "utf8");
  const { records, errors } = validateLines(text);
  if (errors.length > 0) {
    for (const error of errors.slice(0, 20)) console.error(error);
    console.error(`${errors.length} erro(s) no dataset; corriga antes de dividir.`);
    process.exit(1);
  }

  const splits = splitRecords(records, { seed: options.seed, train: options.train, val: options.val });
  const directory = path.resolve("data/splits");
  mkdirSync(directory, { recursive: true });

  for (const name of ["train", "val", "test"]) {
    writeFileSync(path.join(directory, `${name}.jsonl`), toJsonl(splits[name]));
  }

  const manifest = {
    source: options.input,
    hash: contentHash(text),
    seed: options.seed,
    ratios: { train: options.train, val: options.val, test: 1 - options.train - options.val },
    counts: {
      total: records.length,
      train: splits.train.length,
      val: splits.val.length,
      test: splits.test.length
    },
    stats: datasetStats(records),
    createdAt: new Date().toISOString()
  };
  writeFileSync(path.join(directory, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  console.log("Splits gerados em data/splits/");
  console.log(`total ${manifest.counts.total} · train ${manifest.counts.train} · val ${manifest.counts.val} · test ${manifest.counts.test}`);
  console.log(`hash ${manifest.hash.slice(0, 12)}… · seed ${options.seed}`);
}

#!/usr/bin/env bash
# Lança um fine-tuning LoRA/QLoRA real com TRL + PEFT (requer GPU CUDA).
#
# Uso:
#   BASE_MODEL=Qwen/Qwen2.5-Coder-7B-Instruct \
#   DATASET=data/train/chat.jsonl \
#   OUTPUT=models/nexora-1-lora \
#   ./scripts/train-lora.sh
#
# Pré-requisitos em Python 3.10+ com CUDA:
#   pip install torch transformers datasets peft trl accelerate bitsandbytes
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v nvidia-smi >/dev/null 2>&1; then
  echo "Erro: nenhuma GPU NVIDIA detectada (nvidia-smi ausente)."
  echo "Treinar exige GPU; use Cloudflare Workers AI ou uma VPS com GPU."
  exit 1
fi

BASE_MODEL="${BASE_MODEL:-Qwen/Qwen2.5-Coder-7B-Instruct}"
DATASET="${DATASET:-data/train/chat.jsonl}"
OUTPUT="${OUTPUT:-models/nexora-1-lora}"
EPOCHS="${EPOCHS:-2}"
LR="${LR:-0.0002}"
SEED="${SEED:-42}"

if [ ! -f "$DATASET" ]; then
  echo "Erro: dataset '$DATASET' não encontrado."
  echo "Rode primeiro: node scripts/build-chat-jsonl.mjs data/splits/train.jsonl"
  exit 1
fi

if ! grep -q "evals/baseline.md" docs/decisions.md 2>/dev/null; then
  echo "Aviso: configure evals/baseline.md ANTES de treinar para poder comparar."
fi

mkdir -p "$OUTPUT"

python3 - "$BASE_MODEL" "$DATASET" "$OUTPUT" "$EPOCHS" "$LR" "$SEED" <<'PY'
import json, sys, os
from pathlib import Path

base, dataset, output, epochs, lr, seed = sys.argv[1:]

try:
    import torch
    from datasets import Dataset
    from transformers import AutoModelForCausalLM, AutoTokenizer, TrainingArguments
    from peft import LoraConfig, get_peft_model
    from trl import SFTTrainer
except ImportError as error:
    print(f"Erro: dependência ausente ({error}).")
    print("Instale: pip install torch transformers datasets peft trl accelerate bitsandbytes")
    sys.exit(1)

if not torch.cuda.is_available():
    print("Erro: CUDA não disponível no PyTorch.")
    sys.exit(1)

rows = []
for line in Path(dataset).read_text(encoding="utf-8").splitlines():
    line = line.strip()
    if not line:
        continue
    item = json.loads(line)
    rows.append({"text": "\n".join(f"{m['role']}: {m['content']}" for m in item["messages"])})

if not rows:
    print("Erro: dataset vazio.")
    sys.exit(1)

print(f"Carregando {len(rows)} exemplo(s) de {dataset} com base {base} ...")
tokenizer = AutoTokenizer.from_pretrained(base)
if tokenizer.pad_token is None:
    tokenizer.pad_token = tokenizer.eos_token

model = AutoModelForCausalLM.from_pretrained(
    base,
    torch_dtype=torch.bfloat16,
    device_map="auto"
)
model.config.use_cache = False

lora = LoraConfig(
    r=16,
    lora_alpha=32,
    lora_dropout=0.05,
    bias="none",
    task_type="CAUSAL_LM",
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj"]
)
model = get_peft_model(model, lora)

args = TrainingArguments(
    output_dir=output,
    num_train_epochs=float(epochs),
    per_device_train_batch_size=2,
    gradient_accumulation_steps=8,
    learning_rate=float(lr),
    logging_steps=10,
    save_strategy="epoch",
    bf16=True,
    seed=int(seed),
    report_to="none"
)

trainer = SFTTrainer(
    model=model,
    args=args,
    train_dataset=Dataset.from_list(rows),
    processing_class=tokenizer,
    max_seq_length=4096
)

trainer.train()
trainer.save_model(output)
tokenizer.save_pretrained(output)
print(f"Adapter salvo em {output}")
print("Para servir: vLLM --model <base> --enable-lora --lora-modules nexora-1=" + output)
PY

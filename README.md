# NEXORA · treinador do modelo

Repositório de **dados, avaliação e experimentos** para o modelo próprio da NEXORA (`nexora-1`).
Ele não treina nada sozinho: organiza o que torna o treino possível e mensurável.

## Estrutura

```
data/       dataset (JSONL), schema, amostras e splits
evals/      tarefas de avaliação, execução contra um agente e linha de base
training/   configurações de fine-tuning (LoRA/QLoRA)
models/     ponteiros para artefatos (pesos NUNCA entram no git)
scripts/    importação, validação, conversão, splits e treino
docs/       model card, data card e decisões
```

## Regra de ouro

**Avaliação antes de treino.** Sem `evals/baseline.md` preenchido com o resultado
dos modelos atuais, não dá para saber se um modelo novo é melhor.

## Uso rápido

```bash
npm run check           # valida o dataset amostra + tarefas + testes
npm run validate        # valida data/sample.jsonl
npm run evals:check     # valida as tarefas de avaliação
npm run evals:report    # compara os resultados salvos em evals/results/
npm run splits -- data/sample.jsonl   # gera train/val/test + manifest
```

## Do app ao treino (pipeline completo)

1. No app NEXORA, rode `/estudar owner/repo --verificar` e exporte o dataset
   (`nexora-study-dataset.jsonl` no `/workspace` ou `/dataset`).
2. Importe e valide (acumula em `data/raw/`, sem duplicatas nem segredos):
   ```bash
   node scripts/import-app-dataset.mjs /caminho/nexora-study-dataset.jsonl
   ```
3. Curadoria em `data/curated/` e splits determinísticos:
   ```bash
   node scripts/make-splits.mjs --seed 42 data/curated/dataset.jsonl
   ```
4. Linha de base com o modelo/agente atual (gateway NEXORA, Copilot, OpenCode):
   ```bash
   NEXORA_API_URL=https://.../v1 NEXORA_API_KEY=... \
     node evals/run-agent.mjs --model nexora-1
   ```
   Preencha `evals/baseline.md` com esses números.
5. Converta os registros bem-sucedidos em exemplos de conversa:
   ```bash
   node scripts/build-chat-jsonl.mjs data/splits/train.jsonl
   ```
6. O script de treino tem **portão de qualidade**: recusa iniciar se
   `evals/baseline.md` ainda tiver `(pendente)` ou se houver menos de 50 exemplos
   válidos (padrão, ajustável com `--min`). Isso evita treinar sem evidência e
   estragar o modelo com overfit.
7. Com GPU CUDA, rode o fine-tuning LoRA real:
   ```bash
   BASE_MODEL=Qwen/Qwen2.5-Coder-7B-Instruct \
   DATASET=data/train/chat.jsonl \
   OUTPUT=models/nexora-1-lora \
   ./scripts/train-lora.sh
   ```
8. Sirva o adapter com vLLM (`--enable-lora --lora-modules nexora-1=models/nexora-1-lora`)
   e aponte `CLOUD_API_URL` / `NEXORA_UPSTREAM_MODEL` do gateway NEXORA CORE para ele.
9. Rode `evals/run-agent.mjs` de novo e compare com `evals/baseline.md`.

Sem GPU ou sem dataset curado, o treino não roda — o gateway continua servindo
um upstream real configurado (Cloudflare Workers AI ou VPS), sem simular respostas.

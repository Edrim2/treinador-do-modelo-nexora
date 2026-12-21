# NEXORA · treinador do modelo

Repositório de **dados, avaliação e experimentos** para o modelo próprio da NEXORA (`nexora-1`).
Ele não treina nada sozinho: organiza o que torna o treino possível e mensurável.

## Estrutura

```
data/       dataset (JSONL), schema, amostras e splits
evals/      tarefas de avaliação, resultados e linha de base
training/   configurações de fine-tuning (LoRA/QLoRA)
models/     ponteiros para artefatos (pesos NUNCA entram no git)
docs/       model card, data card e decisões
scripts/    validação do dataset e ferramentas
```

## Regra de ouro

**Avaliação antes de treino.** Sem `evals/baseline.md` com o resultado dos modelos atuais,
não dá para saber se um modelo novo é melhor. Não comece pelo treino.

## Uso rápido

```bash
npm run check           # valida o dataset amostra + tarefas + testes
npm run validate        # valida data/sample.jsonl
npm run evals:check     # valida as tarefas de avaliação
npm run evals:report    # compara os resultados salvos em evals/results/
```

## Fluxo

1. O app NEXORA produz registros de estudo/missão (JSONL).
2. `scripts/validate-dataset.mjs` valida (schema, duplicados, segredos).
3. Curadoria em `data/curated/` e splits em `data/splits/`.
4. As tarefas de `evals/tasks/` medem cada modelo (resultados em `evals/results/`).
5. Só então um experimento em `training/configs/`.

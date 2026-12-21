# Avaliação

Cada tarefa em `tasks/*.json` descreve um objetivo real do app com um critério de aceite.
Os resultados de cada modelo ficam em `results/<modelo>.json` (ignorados no git) e são
resumidos por `node evals/run.mjs --report`.

`baseline.md` guarda o resultado dos modelos atuais **antes** de qualquer treino.

## Tarefa

```json
{ "id": "001-criar-arquivo", "goal": "...", "files": ["src/a.ts"], "accept": ["node --test"], "maxSteps": 8 }
```

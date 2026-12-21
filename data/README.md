# Dataset

Registros em **JSONL** (um objeto por linha), produzidos pelo app NEXORA
(modo estudo e missões) e curados aqui.

- `raw/` - exportações brutas (ignoradas no git).
- `curated/` - filtrado, deduplicado e com proveniência.
- `splits/` - train/val/test (ignorados no git; gerados por script).
- `sample.jsonl` - amostra válida para testes.
- `schema.json` - schema de um registro.

## Regras

1. Segredos redigidos (o validador reprova tokens comuns).
2. Sem duplicatas (`file|task|at` é a chave).
3. Cada registro precisa de evidência do que foi feito.
4. Só dados próprios ou com licença compatível.

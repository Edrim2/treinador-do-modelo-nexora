# Data card

- **Origem**: app NEXORA (modo estudo `/estudar`, missões do Terminal) - conversas e tarefas do próprio usuário.
- **Formato**: JSONL (`data/schema.json`).
- **Privacidade**: segredos redigidos; somente dados do dono do repositório ou com licença compatível.
- **Tamanho atual**: (preencher com `npm run stats`)
- **Filtros**: sem duplicatas, tarefas curtas, evidência obrigatória.
- **Splits**: train/val/test gerados em `data/splits/`.
- **Limitações**: dados auto-gerados podem reforçar erros do próprio agente; avaliar antes de treinar.

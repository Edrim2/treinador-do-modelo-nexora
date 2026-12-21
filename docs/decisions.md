# Decisões

1. **Avaliação antes de treino.** Nenhum experimento sem `evals/baseline.md` preenchido.
2. **Pesos fora do git.** `models/` só tem ponteiros e documentação.
3. **Schema versionado.** O app e este repo compartilham `data/schema.json`.
4. **Qualidade > quantidade.** Registro sem evidência não entra no dataset curado.
5. **Privacidade primeiro.** Validador reprova segredos comuns; revisão manual antes de subir.
6. **Começar pequeno.** Um modelo especializado (ex.: gerar comandos/edições) antes de um chat generalista.

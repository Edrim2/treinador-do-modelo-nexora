check:
	npm run check

validate:
	npm run validate

evals:
	npm run evals:check

splits:
	npm run splits -- data/sample.jsonl

.PHONY: check validate evals splits

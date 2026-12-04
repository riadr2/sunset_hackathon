.DEFAULT_GOAL := help

run: ## Run API (uvicorn, reload)
	uvicorn app.main:app --reload --port 8000

test: ## Run pytest
	python3 -m pytest

seed: ## Seed database from CDC page-8 dataset
	python3 -m app.seed.cli

format: ## Ruff format + lint
	ruff format app/ && ruff check app/ --fix

.PHONY: help run test seed format

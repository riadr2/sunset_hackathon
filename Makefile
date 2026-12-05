.DEFAULT_GOAL := help
COMPOSE_BIN := $(shell docker compose version >/dev/null 2>&1 && echo "docker compose" || echo "docker-compose")
COMPOSE := $(COMPOSE_BIN) -f deploy/docker-compose.yml

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

up: ## Start db + api + pgadmin (Docker)
	$(COMPOSE) up -d

down: ## Stop everything
	$(COMPOSE) down

seed: ## Seed the database (40 rooms / 150 reservations / 10 tickets)
	cd backend && python3 -m app.seed.cli

test: ## Run backend test suite
	$(MAKE) -C backend test

test-front: ## Type-check + build frontend
	$(MAKE) -C frontend build

dev-back: ## Run API with hot reload
	$(MAKE) -C backend run

dev-front: ## Run frontend dev server
	$(MAKE) -C frontend dev

.PHONY: help up down seed test test-front dev-back dev-front

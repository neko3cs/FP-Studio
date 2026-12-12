PNPM ?= pnpm
CARGO ?= cargo
FROM ?= format
CARGO_MUTANTS_VERSION := 27.1.0
CARGO_AUDIT_VERSION := 0.23.0

quality_stages := format format-check cargo-fmt-check lint cargo-check cargo-clippy cargo-doc \
	typecheck cargo-test test test-coverage test-pbt test-e2e test-mutation security
# Return the suffix starting at the requested stage.
stages_from = $(if $(2),$(if $(filter $(firstword $(2)),$(1)),$(2),$(call stages_from,$(1),$(wordlist 2,$(words $(2)),$(2)))))
remaining_stages := $(if $(filter 1,$(words $(FROM))),$(call stages_from,$(FROM),$(quality_stages)))

.DEFAULT_GOAL := quality
# Stages share the workspace and must run in order even with -j.
.NOTPARALLEL:
.PHONY: quality setup install check dev build build-web $(quality_stages)
quality:
	$(if $(remaining_stages),,$(error Invalid FROM '$(FROM)'. Choose one of: $(quality_stages)))
	$(MAKE) --no-print-directory -S $(remaining_stages)

setup: export CI := true
setup:
	cd src && $(PNPM) install --frozen-lockfile

install:
	@if ! $(CARGO) mutants --version 2>/dev/null | grep -q "$(CARGO_MUTANTS_VERSION)"; then \
		$(CARGO) install --locked cargo-mutants --version $(CARGO_MUTANTS_VERSION); \
	fi
	@if ! $(CARGO) audit --version 2>/dev/null | grep -q "$(CARGO_AUDIT_VERSION)"; then \
		$(CARGO) install --locked cargo-audit --version $(CARGO_AUDIT_VERSION); \
	fi

check: format-check cargo-fmt-check lint cargo-check cargo-clippy cargo-doc typecheck

format:
	cd src && $(PNPM) format
	cd src && $(CARGO) fmt --all

format-check:
	cd src && $(PNPM) exec prettier --check . ../.github

cargo-fmt-check:
	cd src && $(CARGO) fmt --all --check

lint:
	cd src && $(PNPM) lint --max-warnings 0 --no-cache

# tauri::generate_context! はビルド済みのフロントエンド (src/dist) を必要とする。
cargo-check cargo-clippy cargo-doc cargo-test: build-web

build-web:
	cd src && $(PNPM) build:web

cargo-check:
	cd src && $(CARGO) check --workspace --all-targets --locked

cargo-clippy:
	cd src && $(CARGO) clippy --workspace --all-targets --locked -- -D warnings

cargo-doc:
	cd src && RUSTDOCFLAGS="-D warnings" $(CARGO) doc --workspace --no-deps --locked

cargo-test:
	cd src && $(CARGO) test --workspace --locked

dev build typecheck test:
	cd src && $(PNPM) $@

test-coverage test-pbt test-e2e:
	cd src && $(PNPM) $(subst test-,test:,$@)

test-mutation:
	cd src && $(PNPM) test:mutation
	cd src && $(CARGO) mutants --no-shuffle --output .

security:
	cd src && $(CARGO) audit
	cd src && $(PNPM) audit --audit-level=high

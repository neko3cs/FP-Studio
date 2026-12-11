PNPM ?= pnpm
CARGO ?= cargo
FROM ?= format

quality_stages := format format-check cargo-fmt-check lint cargo-clippy typecheck cargo-test test \
	test-coverage test-pbt test-e2e test-mutation
# Return the suffix starting at the requested stage.
stages_from = $(if $(2),$(if $(filter $(firstword $(2)),$(1)),$(2),$(call stages_from,$(1),$(wordlist 2,$(words $(2)),$(2)))))
remaining_stages := $(if $(filter 1,$(words $(FROM))),$(call stages_from,$(FROM),$(quality_stages)))

.DEFAULT_GOAL := quality
# Stages share the workspace and must run in order even with -j.
.NOTPARALLEL:
.PHONY: quality setup check dev build $(quality_stages)
quality:
	$(if $(remaining_stages),,$(error Invalid FROM '$(FROM)'. Choose one of: $(quality_stages)))
	$(MAKE) --no-print-directory -S $(remaining_stages)

setup: export CI := true
setup:
	cd src && $(PNPM) install --frozen-lockfile

check: format-check cargo-fmt-check lint cargo-clippy typecheck

format:
	cd src && $(PNPM) format
	cd src/src-tauri && $(CARGO) fmt

format-check:
	cd src && $(PNPM) exec prettier --check . ../.github

cargo-fmt-check:
	cd src/src-tauri && $(CARGO) fmt --check

lint:
	cd src && $(PNPM) lint --max-warnings 0 --no-cache

# tauri::generate_context! はビルド済みのフロントエンド (src/dist) を必要とする。
cargo-clippy cargo-test: src/dist
	cd src/src-tauri && $(CARGO) $(subst cargo-,,$@) $(if $(filter cargo-clippy,$@),--all-targets -- -D warnings)

src/dist:
	cd src && $(PNPM) build:web

test: cargo-test

dev build typecheck test:
	cd src && $(PNPM) $@

test-coverage test-pbt test-e2e test-mutation:
	cd src && $(PNPM) $(subst test-,test:,$@)

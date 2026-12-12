CARGO ?= cargo
FROM ?= format

quality_stages := format format-check lint test build
stages_from = $(if $(2),$(if $(filter $(firstword $(2)),$(1)),$(2),$(call stages_from,$(1),$(wordlist 2,$(words $(2)),$(2)))))
remaining_stages := $(if $(filter 1,$(words $(FROM))),$(call stages_from,$(FROM),$(quality_stages)))

.DEFAULT_GOAL := quality
.NOTPARALLEL:
.PHONY: quality setup check dev build $(quality_stages)

quality:
	$(if $(remaining_stages),,$(error Invalid FROM '$(FROM)'. Choose one of: $(quality_stages)))
	$(MAKE) --no-print-directory -S $(remaining_stages)

setup:
	cd src && $(CARGO) fetch

check: format-check lint

dev:
	cd src && $(CARGO) run -p fp-studio

build:
	cd src && $(CARGO) build --workspace

format:
	cd src && $(CARGO) fmt --all

format-check:
	cd src && $(CARGO) fmt --all -- --check

lint:
	cd src && $(CARGO) clippy --workspace --all-targets -- -D warnings

test:
	cd src && $(CARGO) test --workspace

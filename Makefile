PNPM ?= pnpm

.PHONY: quality dev build test test-e2e
quality:
	cd src && $(PNPM) format
	cd src && $(PNPM) exec prettier --check . ../.github
	cd src && $(PNPM) lint --max-warnings 0
	cd src && $(PNPM) typecheck
	cd src && $(PNPM) test
	cd src && $(PNPM) test:coverage
	cd src && $(PNPM) test:pbt
	cd src && $(PNPM) test:e2e
	cd src && $(PNPM) test:mutation

dev build test:
	cd src && $(PNPM) $@

test-e2e:
	cd src && $(PNPM) test:e2e

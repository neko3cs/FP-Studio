# ADR-003: 永続化は SQLite（better-sqlite3 + Drizzle ORM）

> [ADR-014](ADR-014-rusqlite-and-rust-xlsxwriter.md) により `rusqlite`（`bundled`）へ移行。

## ステータス（Status）

Deprecated

## 意思決定内容（Decision）

ローカルの SQLite ファイル 1 つに保存する。ドライバは `better-sqlite3`、クエリ構築は Drizzle ORM を使用する。

## 背景（Context）

オフライン完結と、プロジェクト／機能の 1 対多を素直に扱えることが必要だった。同期 API のほうが Electron の Main プロセスで扱いやすい。

## 影響（Consequences）

`better-sqlite3` はネイティブモジュールで、Electron 用にビルドされる（`electron-builder install-app-deps`）。そのため Vitest を動かす Node とは ABI が合わず、**DB クエリ層は単体テストできない**（[tests.md](../tests.md#テストスコープ)）。

## 他に検討したもの（Alternatives Considered）

- **JSON ファイル**: 集計と部分更新のたびに全体を読み書きすることになり、破損時の被害が大きいため却下。
- **クラウド DB**: 要件（オフライン・機密性）と正面から衝突するため却下。

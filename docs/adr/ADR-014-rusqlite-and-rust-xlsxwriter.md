# ADR-014: 永続化を rusqlite（bundled）に移行し、Excel 出力を rust_xlsxwriter に移す

## ステータス（Status）

Accepted

## 意思決定内容（Decision）

[ADR-003](ADR-003-sqlite-better-sqlite3-drizzle.md) の `better-sqlite3` + Drizzle ORM を廃止し、`fp-studio-core` で `rusqlite`（`bundled` フィーチャー）を用いてローカル SQLite にアクセスする。Excel 出力（[ADR-005](ADR-005-excel-export-formulas.md)）の実装は `rust_xlsxwriter` へ移し、既存と同じ 4 シート構成・数式（`LET` / `INDEX` / `MATCH`）を出力する。

物理スキーマ（4 テーブル・スキーマ版数 `1.1.0`）とデータ格納先（Electron 版と同じ `FP Studio/`）は維持し、既存データをそのまま引き継ぐ。

## 背景（Context）

[ADR-013](ADR-013-tauri-v2-three-crates.md) でバックエンドと CLI を Rust へ移すにあたり、ネイティブ ABI 不一致を解消して実 SQLite を直接 `cargo test` で検証できるようにする必要があった。また、Excel 出力を Node ランタイムなしで GUI・CLI 双方から呼び出せるようにするため、Rust 完結の生成手段が必要だった。

## 影響（Consequences）

- `rusqlite`（`bundled`）により SQLite が静的リンクされ、OS 同梱の SQLite バージョン差や Electron ABI 不一致が無くなる。リポジトリ層・スキーマ移行・トランザクション・外部変更検知を実 SQLite に対して `cargo test` で直接テストできる。
- ORM を使わず明示的な SQL で読み書きするため、カラム対応やトランザクション制御は `repositories/` と `database/` で直接管理する。
- Excel 数式の一致検証は、`rust_xlsxwriter` で生成した `.xlsx` をテストコード内で展開（`zip` + `roxmltree`）し、数式文字列の完全一致をアサートして担保する。

## 他に検討したもの（Alternatives Considered）

- **sqlx**: 非同期ランタイム前提であり、ローカル単一ファイル SQLite を同期トランザクションで扱う本アプリには過剰なため却下。
- **Excel 出力のみ TypeScript（ExcelJS）を残す**: CLI やバックエンドから実行するために Node 実行環境が必要になり、Rust 移行の利点を損なうため却下。

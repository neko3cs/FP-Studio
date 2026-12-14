# ADR-005: Excel 出力は値ではなく数式で書き出す

> [ADR-013](ADR-013-rusqlite-and-rust-xlsxwriter.md) により実装を `rust_xlsxwriter` へ移し、[ADR-014](ADR-014-rust-core-and-ts-preview-sync.md) により同期対象を Rust コア・TypeScript プレビュー・Excel 数式の 3 箇所に拡張。

## ステータス（Status）

Accepted

## 意思決定内容（Decision）

難易度・FP・合計を固定値ではなく Excel 数式（`LET` / `INDEX` / `MATCH`）として出力し、難易度ルールと重み表をブックに同梱する。

## 背景（Context）

出力後に Excel 上で DET を調整して感触を見たい、という使われ方が想定される。値だけを書き出すと、そこから先は標準準拠が保証されない。

## 影響（Consequences）

**算出ロジックが TypeScript と Excel 数式の 2 箇所に存在する。** 片方だけ直すと静かに食い違う（`AGENTS.md` の Gotchas 参照）。数式は `project-excel.test.ts` の完全一致アサーションで固定し、計算規則を変えるときは必ず両方を直す。

## 他に検討したもの（Alternatives Considered）

- **計算済みの値のみ出力**: ブックが「そのときのスナップショット」に留まり、編集すると壊れるため却下。

# ADR-014: 確定算出の正本を Rust コアに置き、入力中プレビュー用の TypeScript 算出をテストで同期する

## ステータス（Status）

Accepted

## 意思決定内容（Decision）

難易度・FP・集計の確定算出の正本は `fp-studio-core`（`domain/fp.rs`）に置く。一方で、GUI の機能入力フォームにおける入力中リアルタイムプレビューのために、フロントエンドにも TypeScript の算出関数（`src/domain/fp.ts`）を残す。計算規則を変更するときは、`domain/fp.rs`・`src/domain/fp.ts`・Excel 数式（[ADR-005](ADR-005-excel-export-formulas.md)）の 3 箇所を必ず同時に更新し、それぞれの境界値テストとプロパティベーステストで一致を担保する。

## 背景（Context）

入力中のキーストロークごとに Tauri コマンドを非同期呼び出しする構成にすると、非同期状態の管理や入力追い越し対策、フォームフック単体テストでのコマンドモックが必要になる。一方、FP Studio の IFPUG 難易度ルールと重み表は読み取り専用（[ADR-007](ADR-007-readonly-ifpug-rules-and-weights.md)）であり、算出規則の変更頻度は極めて低い。

## 影響（Consequences）

- フォーム入力中のプレビューが IPC 往復なしで同期的に即時表示され、操作性要件（10 秒以内の登録）とフォームフックの単純な単体テスト・変異テストを維持できる。
- 算出ロジックが Rust コア・TypeScript プレビュー・Excel 数式の 3 箇所に存在する。境界条件（DET は `<`、参照数は `<=`）が食い違わないよう、Rust（`proptest`）と TypeScript（`fast-check`）の双方で境界値と性質を検証し続ける必要がある。

## 他に検討したもの（Alternatives Considered）

- **フロントエンドの算出を廃止し、プレビューも Tauri コマンドで呼ぶ**: 算出実装を Rust と Excel 数式の 2 箇所に抑えられる利点があるが、入力ごとの非同期通信・レースコンディション制御・テスト時のモック増加というコストが生じるため、変更頻度の低い算出規則に対しては過大と判断して見送った。

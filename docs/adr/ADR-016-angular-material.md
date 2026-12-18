# ADR-016 Angular と Angular Material を試用する

## 状態

Proposed（#71 のローカル試作）。正式採用の判断までは ADR-004 を維持する。

## 背景

保守担当者が習熟する Angular で既存の操作性と品質基準を維持できるか確認する。

## 試作の方針

- Angular CLI で開発とビルドを行い、Tauri が参照するポート 5173 と出力先 `dist` を維持する。
- Standalone コンポーネントから DI で状態管理サービスを利用する。入力状態は signal、計算結果と操作可否は computed で管理する。
- Angular Material のテーマを OS の配色に追従させる。フォントとアイコンを外部から取得しない。
- IPC 契約、Rust コア、SQLite、Excel 出力、入力中の FP 算出規則を維持する。

## 判断材料

Playwright の業務シナリオ、Vitest の状態遷移と操作可否、変異テストに加え、各 OS の WebView で日本語入力と描画を確認する。既存の Fluent UI 用スタイルと React 用テストは移植が必要になる。

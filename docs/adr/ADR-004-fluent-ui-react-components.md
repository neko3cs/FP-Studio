# ADR-004: UI に Fluent UI React Components を使う

> [ADR-016](ADR-016-frontend-angular-and-ngx-fluentui.md) により Angular 22 + `@neko3cs/ngx-fluentui-angular` へ移行。

## ステータス（Status）

Deprecated

## 意思決定内容（Decision）

画面は React + `@fluentui/react-components` で作る。

## 背景（Context）

見積り担当者が業務で使うツールであり、表・フォーム・ダイアログの品質と、キーボード操作・スクリーンリーダー対応が要る。

## 影響（Consequences）

見た目が Fluent の様式に固定される。デザイントークン（`tokens.*`）に沿わないスタイルは書きづらい。

## 他に検討したもの（Alternatives Considered）

- **自前コンポーネント**: アクセシビリティを自力で満たすコストが高いため却下。
- **汎用 CSS フレームワーク**: デスクトップアプリらしい情報密度の高い表・ダイアログが不足するため却下。

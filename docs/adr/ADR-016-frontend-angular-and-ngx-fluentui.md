# ADR-016: フロントエンドを Angular と ngx-fluentui-angular へ移行する

## ステータス（Status）

Accepted

## 意思決定内容（Decision）

[ADR-004](ADR-004-fluent-ui-react-components.md) の React + `@fluentui/react-components` を廃止し、画面は Angular 22 と `@neko3cs/ngx-fluentui-angular`（Angular ネイティブの Fluent 2 実装）で作る。

- Standalone コンポーネント、Zoneless（`provideZonelessChangeDetection()`）、`ChangeDetectionStrategy.OnPush` とする。
- 状態と派生値は Signals、フォーム入力は Signal Forms と `<fui-field>` で扱う。
- Tauri コマンドの呼び出しとアプリの状態はサービスにまとめ、DI で注入する。Tauri イベントの購読は RxJS の `Observable` にする。
- スタイルはコンポーネントの CSS に書き、色・余白などは `@fluentui/tokens` の CSS カスタムプロパティを使う。
- 単体・結合テストは Vitest と `TestBed` で行い、テンプレートのコンパイルには `@analogjs/vite-plugin-angular` を使う。

Tauri の IPC 契約、Rust 側、SQLite、Excel 出力は変えない。

## 背景（Context）

- メンテナは React より Angular に習熟しており、今後の保守と機能追加を続けやすい。
- Tauri コマンドの呼び出しや状態管理の依存関係を DI で明示し、クラスを単位に責務の境界をはっきりさせたい。
- Angular 向けの Fluent UI ライブラリが無いことが移行の障壁だったが、`@fluentui/react-components` v9 に準拠する `@neko3cs/ngx-fluentui-angular` を自作したことで、Fluent 2 の見た目と操作性を保って移行できるようになった。

## 影響（Consequences）

- UI ライブラリが自作になり、不具合の修正と Fluent UI への追随を自分たちで行う。
- `data-testid` は Fluent コンポーネントの外枠に付くため、テストで入力欄を扱うときは内側の `input` / `textarea` / `select` を指定する。
- Vitest の設定と Stryker をそのまま使える一方、テンプレートのコンパイルを外部プラグインに依存し、Angular の更新時はプラグインの対応を待つ必要がある。
- 色や書式はトークンに沿わないスタイルを書きづらい（ADR-004 と同じ）。

## 他に検討したもの（Alternatives Considered）

- **React を継続する**: 移行コストは無いが、上の保守性の課題が残るため却下。
- **Angular Material**: 表・フォーム・ダイアログは揃うが、Fluent 2 の見た目と操作性を引き継げないため却下。
- **Fluent UI Web Components（`@fluentui/web-components`）**: Angular のフォーム連携とコンポーネントの網羅に調整が要るため却下。
- **`ng test`（`@angular/build:unit-test`）**: テストの実行経路が Angular CLI になり、Vitest の `projects` 設定と Stryker の Vitest ランナーをそのまま使う構成から外れるため見送った。

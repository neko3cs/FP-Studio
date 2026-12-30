# ADR-012: デスクトップ基盤を Electron から Tauri v2 へ移行し、Rust を 3 クレートに分離する

> [ADR-016](ADR-016-frontend-angular-and-ngx-fluentui.md) によりフロントエンドを Angular 22 + `@neko3cs/ngx-fluentui-angular` へ移行（Tauri v2 と Rust 3 クレート構成は継続）。

## ステータス（Status）

Accepted

## 意思決定内容（Decision）

[ADR-001](ADR-001-desktop-app-electron.md) の Electron 基盤と [ADR-010](ADR-010-cli-gui-shared-sqlite-data-version.md)・[ADR-011](ADR-011-cli-native-launcher.md) の `ELECTRON_RUN_AS_NODE` + ネイティブランチャー構成を廃止し、Tauri v2（Rust バックエンド + React / Fluent UI フロントエンド）へ移行する。[ADR-004](ADR-004-fluent-ui-react-components.md) の Fluent UI React Components は継続使用する。

- フロントエンドは Electron 由来のブリッジ層（`preload` / `contextBridge` / `window.fpStudio` / `IPC_CHANNELS`）を廃止し、`@tauri-apps/api` の `invoke` / `listen` を `commands/` 経由で直接呼ぶ。
- Rust バックエンドは `src/Cargo.toml` の Cargo ワークスペースで以下の 3 クレートに分離する。
  - `crates/fp-studio-core`: UI・CLI・Tauri 非依存の純粋 Rust コア（`domain` / `database` / `repositories` / `services` / `export` / `update` / `app_paths`）。
  - `crates/fp-studio-cli`: `fp-studio-core` のみに依存する単体 CLI バイナリ（`fp-studio-cli`）。WebView や GUI ライブラリに依存しない。配布物へは Tauri の `bundle.externalBin` で同梱する。
  - `src-tauri`: Tauri コマンド・保存ダイアログ・プラグイン・外部変更監視を束ねる薄い GUI クレート。
- 対象プラットフォームは macOS / Windows を前提とし、Linux は動作すれば十分とする。OS 標準 WebView の差異（macOS WKWebView と Windows WebView2）は、余白に余裕を持たせ、Fluent UI と標準 Flex/Grid に任せる方針で吸収する。
- 単一起動の制御には `tauri-plugin-single-instance` を用いる（アプリ ID 単位での制御となる）。

## 背景（Context）

Electron 構成には、`better-sqlite3` の ABI 不一致により DB 層を単体テストできない問題（[ADR-003](ADR-003-sqlite-better-sqlite3-drizzle.md)）、`ELECTRON_RUN_AS_NODE` と OS 別ネイティブランチャーを維持する複雑さ（[ADR-011](ADR-011-cli-native-launcher.md)）、`preload` / `contextBridge` のボイラープレートという保守上の課題があった。Tauri v2 と GPUI の両方でフル機能プロトタイプを作成して比較した結果、継続的な保守容易性と Electron 課題の解消バランスから Tauri v2 を採用した。

## 影響（Consequences）

- `fp-studio-cli` が単体の Rust バイナリになり、Electron の RunAsNode やランチャーが不要になる。Linux のヘッドレス環境でも WebKitGTK や画面サーバーなしで CLI を実行できる。
- `bundle.externalBin` で同梱するため、Windows / macOS / Linux ともにバイナリ名は `fp-studio-cli`（Windows は `fp-studio-cli.exe`）に統一され、GUI 実行ファイルと同じ階層へ配置しても衝突しない。
- `tauri-plugin-single-instance` はデータ格納先（`FP_STUDIO_APP_DATA_PATH`）ごとではなくアプリ ID ごとに単一起動を判定する。
- macOS WKWebView が WebDriver 非対応のため、GUI の自動 E2E 検証は Vite + Tauri IPC モックと `cargo test` 側結合テストの分担に変わる（[tests.md](../tests.md)）。
- Windows の WebView2 と macOS の WKWebView 間の描画差は、実機確認で担保する必要がある。
- 配布形式は Windows が NSIS インストーラー、macOS がアプリバンドル（`.app`、配布は `.dmg`）、Linux が deb と AppImage になる。Electron 版で提供していた Snap は提供しない。

## 他に検討したもの（Alternatives Considered）

- **Electron 継続**: ネイティブ ABI 管理、RunAsNode + ランチャー、IPC ブリッジの保守負荷が残るため却下。
- **GPUI への全面移行（プロトタイプで比較）**: `fluentui-tokens` + `gpui-fluentui` を自作する 5 クレート構成でプロトタイプを作成した。GPU 自前描画で OS WebView 差異が無い利点はあるものの、GPUI 0.3 系の破壊的変更への追随と Fluent 2 コンポーネント群の自作・保守負荷が個人開発に対して重すぎるため見送った。なお、プロトタイプで得た Core / CLI / GUI のクレート分離の知見を Tauri v2 側へ取り込んだ。
- **Tauri 単一クレート構成**: `src-tauri` 内に CLI バイナリを同居させると、CLI ビルドにも Tauri や Linux WebKitGTK 等の GUI 依存が引き込まれるため、3 クレートに分離した。

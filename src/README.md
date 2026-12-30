# FP Studio 開発ガイド

FP Studio は、Tauri v2（Rust バックエンド + Angular / Fluent UI フロントエンド）で構成されたデスクトップアプリケーションです。開発時は `src/` を起点に動作を確認します。

## リポジトリ構成

`src/` は pnpm プロジェクト兼 Cargo ワークスペースです。

- `src/src/`: Angular + `@neko3cs/ngx-fluentui-angular` のフロントエンド。`app/`（コンポーネント）、`services/`、`forms/`、`commands/`、`domain/` に分かれます。
- `src/src-tauri/`: Tauri GUI クレート（コマンド・ダイアログ・プラグイン）。
- `src/crates/fp-studio-core/`: UI に依存しないコア（算出・SQLite・Excel 出力・更新状態）。
- `src/crates/fp-studio-cli/`: CLI。コアだけに依存します。
- `src/e2e/`: Playwright のシナリオと配布物の検証スクリプト。

## セットアップ

GNU Make、CI と同じ Node.js `26.13.0`、`package.json` の `packageManager` に指定した pnpm、CI と同じ Rust `1.100.1`（rustup）を使用します。Linux では [Tauri が必要とするシステムパッケージ](../.github/actions/setup/action.yml) も必要です。リポジトリのルートで依存関係をインストールします。

```bash
make setup
```

品質ゲート全体を実行するには、追加で `cargo-mutants` と `cargo-audit` を `cargo install --locked` で導入します（版は [Tests ワークフロー](../.github/workflows/test.yml) を参照）。

## 開発

```bash
make dev
```

`make dev` は Angular の開発サーバー（ポート 4200）と Tauri アプリを起動します。開発用ビルドでは更新の自動確認を行いません。`make build` はインストーラーを作成します。

### CLI の開発時起動

```bash
cd src
cargo run -p fp-studio-cli -- --help
```

利用中のデータに触れずに試すには、`FP_STUDIO_APP_DATA_PATH` に一時ディレクトリの絶対パスを指定します。

## 検証

`src/` で `pnpm lint` を実行すると、Oxlint が型情報を使って検査します。`pnpm format:check` は Oxfmt で `src/` と `.github/` の書式を確認し、`pnpm format` は両方を整形します。

書式・静的解析・型などをまとめて確認するには、リポジトリのルートで `make check` を実行します。整形によるファイルの書き換えは行いません。実装後の品質ゲート全体は以下で実行します。

```bash
make quality
```

アプリの書式を整えてから、静的検査とテストを Makefile に定義した順序で実行します。途中で失敗した場合はその時点で停止します。合否の基準は [テスト方針](../docs/tests.md#品質ゲートと基準) を参照してください。

通過済みの検査結果が引き続き有効な場合は、失敗した段階を `FROM` に指定して再開できます。たとえば `make quality FROM=test-e2e` は E2E から再開し、成功したら変異テストへ進みます。指定できる段階は [Makefile](../Makefile) の `quality_stages` を参照してください。

## 開発者向けテスト

### GitHub Actions

CI の構成・方針は [テスト方針の「CI での実行」](../docs/tests.md#ci-での実行) を参照してください。

- `make cargo-test`: `cargo test --workspace`。実 SQLite、移行、CLI、Excel 数式、IPC 契約を検証します。
- `make test`: Vitest で単体・結合テストを実行します。
- `make test-e2e`: Angular の開発サーバーを Tauri IPC モックに接続し、Playwright を実行します。初回は `pnpm exec playwright install chromium` が必要です。
- `pnpm test:pbt`: `*.pbt.test.ts` のみを実行します。Rust のプロパティベーステストは `cargo test` に含まれます。
- `pnpm test:coverage` / `pnpm test:mutation`: カバレッジと Stryker の変異テストです。`make test-mutation` は `cargo mutants` も実行します。

### カバレッジの基準

このリポジトリでは **branch coverage を品質基準** にしており、対象ファイルの branch coverage が `vitest.config.ts` の `coverage.thresholds` を下回る場合は `pnpm test:coverage` が失敗します。テスト対象の条件分岐やエラー状態を漏れなく扱うことが求められます。

### Mutation テストの確認

`pnpm test:mutation` は Stryker が Vitest を呼び出し、mutation score を算出します。結果はコンソールとともに `src/reports/mutation/mutation.html` に保存されるので、出力をブラウザで確認してください。Mutation score が `stryker.config.json` の `thresholds.break` を下回る場合は基準未達成です。

Mutation score は、テストが本当にロジックの壊れを見つけられるか（壊れたロジックを壊れたままにしないか）を示す指標です。カバレッジと Mutation を併用することで、AIが生成したテストコードも含めて堅牢性を高めます。

## 配布ビルド

リポジトリのルートで実行すると、実行中の OS 向けの配布物を `src/target/release/bundle/` に作成します。CLI は `bundle.externalBin` で同梱します。

```bash
make build
cd src && node e2e/package/check-unix-packages.cjs # macOS / Linux
```

更新用の署名と `latest.json` はリリースワークフローが作成します。署名鍵の準備と手順は [AGENTS.md](../AGENTS.md#releasing) を参照してください。

## データ保存とローカル運用

FP Studio はすべてのデータをローカルの SQLite に保存し、クラウドへ送信しません。

- macOS: `~/Library/Application Support/FP Studio/`
- Windows: `~/AppData/Roaming/FP Studio/`

このため業務上の見積データや、見積根拠文書を社内にとどめたまま、安全に取り扱うことができます。

## 参照

- 本番ユーザ向けの利用手順や UI の説明はルートの `README.md` を参考にしてください。

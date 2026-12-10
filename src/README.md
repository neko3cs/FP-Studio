# FP Studio 開発ガイド

FP Studio は、Electron + Vite で構成されたデスクトップアプリケーションです。見積と計測を支える UI とロジックは `src/` 以下の Node / Electron プロジェクトで実装されており、開発時はここを起点に動作を確認します。

## リポジトリ構成

- `src/`: アプリ本体。Electron のメインプロセス、レンダラープロセス、共通モジュールを含みます。
- `src/src/renderer`: React + Fluent UI を使った UI。通常の React フローで開発できます。
- `src/src/main`: Electron の起動処理や IPC ハンドラを管理します。
- `src/tests` など: Vitest や Stryker などのテスト関連コードもこの階層に含まれます。

## セットアップ

GNU Make、CI と同じ Node.js `26.13.0`、`package.json` の `packageManager` に指定した pnpm を使用します。リポジトリのルートで、ロックファイルに従って依存関係をインストールします。

```bash
make setup
```

`better-sqlite3` は Electron 向けのネイティブモジュールのため、`pnpm dev` / `pnpm start` を実行すると自動的に Electron ABI に合わせた再ビルドが走ります。不要なトラブルを避けるには Node のバージョンを固定し、`pnpm install` をやり直した後に `pnpm dev` を再起動してください。

## 開発

GNU Make と pnpm が使える環境で、リポジトリのルートから実行します。

```bash
make dev
```

`make dev` は `src/` で `pnpm dev` を実行し、renderer と main をホットリロード付きで起動します。型検査とアプリのビルドを行うには `make build` を実行します。

### CLI の開発時起動

`make build` を実行した後、`src/` で Electron に CLI のエントリーポイントを渡します。通常の Node.js とはネイティブ ABI が異なるため、プロジェクトの Electron を使います。

```bash
ELECTRON_RUN_AS_NODE=1 pnpm exec electron ./out/main/cli.js --help
```

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
try { pnpm exec electron ./out/main/cli.js --help }
finally { Remove-Item Env:ELECTRON_RUN_AS_NODE }
```

### ネイティブモジュール再構築

`NODE_MODULE_VERSION` の不一致エラーが出た場合は、次のコマンドを使って Electron 向けに再コンパイルしてください。

```bash
pnpm run native:electron
```

このコマンドは `better-sqlite3` に留まらず、ネイティブバインディングを使っている依存関係全般を Electron ABI に合わせて再構築します。

## 検証

書式・lint・型だけを確認するには、リポジトリのルートで `make check` を実行します。整形によるファイルの書き換えは行いません。実装後の品質ゲート全体は以下で実行します。

```bash
make quality
```

アプリの書式を整えてから、静的検査とテストを Makefile に定義した順序で実行します。途中で失敗した場合はその時点で停止します。合否の基準は [テスト方針](../docs/tests.md#品質ゲートと基準) を参照してください。

通過済みの検査結果が引き続き有効な場合は、失敗した段階を `FROM` に指定して再開できます。たとえば `make quality FROM=test-e2e` は E2E から再開し、成功したら変異テストへ進みます。指定できる段階は [Makefile](../Makefile) の `quality_stages` を参照してください。

## 開発者向けテスト

### GitHub Actions

CI の構成・方針は [テスト方針の「CI での実行」](../docs/tests.md#ci-での実行) を参照してください。

リポジトリのルートから `make test` で単体・統合テストを、`make test-e2e` で Electron の E2E テストを実行できます。個別にカバレッジや変異テストを実行する場合は `src/` で次のコマンドを使います。

```bash
npm run test:coverage
npm run test:mutation
```

### テスト実行の役割

- `make test`: `pnpm test` を呼び出し、Vitest で単体・統合テストを実行します。
- `make test-e2e`: `pnpm test:e2e` を呼び出し、ネイティブ依存の再構築、ビルド、Playwright の順に実行します。
- `pnpm test:pbt`: Vitest のファイルフィルタ（`.pbt.test.` の部分一致）で `*.pbt.test.ts` のみ実行します。ファイルは `vitest.config.ts` の `unit` または `integration` の `include` 配下に配置する必要があり、新規追加時は `pnpm exec vitest list .pbt.test. --filesOnly` で実行対象に含まれているか確認してください。
- `npm run test:coverage`: Vitest に `coverage` オプションを追加し、`src/coverage/` に HTML レポートを出力します。ターミナルにもサマリーが表示されます。
- `npm run test:mutation`: Stryker を使った mutation testing。既存テストが意図したとおりにコードの変化を検出できるかを確かめます。

### カバレッジの基準

このリポジトリでは **branch coverage を品質基準** にしており、対象ユニットの **branch coverage が 80% 未満** の場合は `npm run test:coverage` が失敗します。テスト対象の条件分岐やエラー状態を漏れなく扱うことが求められます。

### Mutation テストの確認

`npm run test:mutation` は Stryker が Vitest を呼び出し、mutation score を算出します。結果はコンソールとともに `src/reports/mutation/html/index.html` に保存されるので、出力をブラウザで確認してください。Mutation score が **60% 未満** の場合は基準未達成です。

Mutation score は、テストが本当にロジックの壊れを見つけられるか（壊れたロジックを壊れたままにしないか）を示す指標です。カバレッジと Mutation を併用することで、AIが生成したテストコードも含めて堅牢性を高めます。

## 配布ビルド

配布ビルドは `native-cli/rust-toolchain.toml` で指定した Rust ツールチェーンを使い、同梱する CLI ランチャーをビルドします。ランチャーの単体テストは `src/native-cli/` で `cargo test --locked` を実行します。

プラットフォーム別のパッケージングは以下で実行します。

```bash
pnpm build:mac
pnpm build:win
pnpm build:linux
```

Windows インストーラーは Windows 上で `pnpm build:win` を実行して作成します。パッケージング時に対象の Electron と CPU アーキテクチャ向けに `better-sqlite3` を再構築します。

## データ保存とローカル運用

FP Studio はすべてのデータをローカルの SQLite に保存し、クラウドへ送信しません。

- macOS: `~/Library/Application Support/FP Studio/`
- Windows: `~/AppData/Roaming/FP Studio/`

このため業務上の見積データや、見積根拠文書を社内にとどめたまま、安全に取り扱うことができます。

## 参照

- 本番ユーザ向けの利用手順や UI の説明はルートの `README.md` を参考にしてください。

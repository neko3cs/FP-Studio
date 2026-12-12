# テスト計画

「何をどこまで、どの環境・基準で検証するか」を定める文書。開発者と AI エージェントが**常時読む**。

受け入れ基準と非機能目標は [requirements.md](requirements.md)、業務ルールと期待動作は [specification.md](specification.md)、構造上の制約と設計理由は [architecture.md](architecture.md) に書く。**テストケースそのものは文書化しない。** 個別のケースと手順はテストコードを正とする。実行コマンドは [AGENTS.md](../AGENTS.md#commands)、実装後のローカル品質ゲートの実行手順は [AGENTS.md](../AGENTS.md#local-quality-gate) に従う。

Tauri v2 への移行（[ADR-013](architecture.md#adr-013-デスクトップ基盤を-electron-から-tauri-v2-へ移行しrust-を-3-クレートに分離する)）で、検証の役割分担は次の 2 本立てになる。

- **Rust 側（`fp-studio-core` / `fp-studio-cli` / `src-tauri`）**: 実 SQLite・実ファイルに対する検証と、Tauri コマンドの定義・IPC 契約の結合テストを `cargo test` が担う。Electron 版で不可能だった DB 層・スキーマ移行・CLI の実行検証がここに入る
- **フロントエンド側（`src/src/`）**: Vitest が単体・コンポーネント・IPC 呼び出し契約を検証し、Playwright が Tauri IPC モック上で要件定義を満たす業務シナリオを検証する。macOS の WKWebView は WebDriver に対応していないため、実際の Tauri ウィンドウを自動操作する E2E は持たず、実機固有の観点は受け入れテストへ委譲する

## テストスコープ

| 対象 | 自動検証の範囲 | 主な検証レベル |
| :--- | :--- | :--- |
| 難易度・FP の算出と集計（`fp-studio-core` の `domain/`） | 対象 | 単体・プロパティベース・変異（`cargo test` + `proptest`・`cargo-mutants`） |
| 入力検証・業務ルール・組み立て（`fp-studio-core` の `services/`） | 対象（実 SQLite の一時ファイルを使う） | 単体・結合・変異（`cargo test`・`cargo-mutants`） |
| 永続化・設定解析（`repositories/`）、スキーマ移行・バックアップ・外部変更検知（`database/`） | 対象（実 SQLite の一時ファイルを使う） | 結合・変異（`cargo test`・`cargo-mutants`） |
| Excel ブックの生成（`export/`） | 対象 | 結合（`cargo test`。生成した `.xlsx` を展開して数式を完全一致で検証） |
| データ格納先の解決（`app_paths`） | 対象 | 単体・変異（`cargo test`・`cargo-mutants`） |
| 自動更新の状態管理（`update/`） | 対象（更新フィードとの通信はトレイトで差し替える） | 単体・変異（`cargo test`・`cargo-mutants`） |
| CLI（`fp-studio-cli`） | 引数解析、ヘルプ、JSON 入出力、終了コード、実 SQLite への読み書き、Excel 出力、GUI との同時実行 | 単体・結合（`cargo test`。ビルドした CLI バイナリを実行する） |
| Tauri IPC の契約（`src-tauri/src/commands/` と `src/commands/`） | 定義・登録されたコマンド名、引数、戻り値の JSON 形（キャメルケース）が一致し、定義済みのコマンドが呼ばれること | 結合（`cargo test`・Vitest） |
| 難易度・FP のプレビュー算出（`src/domain/fp.ts`） | 対象（Rust の算出との一致を境界値と性質で確かめる） | 単体・プロパティベース・変異（Vitest・fast-check・Stryker） |
| フォームのフックとエラー境界（フロントエンド） | 対象 | 単体・変異（Vitest・Stryker） |
| 表示分岐と操作可否を持つコンポーネント（フロントエンド） | 対象 | コンポーネント（Vitest + Testing Library） |
| アプリ全体の画面操作（React・`useFpStudioApp`・`commands/` の結線） | 要件定義を満たす業務シナリオを、IPC をモックに置き換えた状態で通し検証する | E2E（Playwright） |
| 実際の Tauri ウィンドウ・WebView の描画（WKWebView / WebView2）、単一起動、保存ダイアログ、日本語 IME | 結合テストの実装コストが高いため上位のテストへ委譲する | 受け入れテスト（macOS / Windows の実機確認） |
| 配布物（NSIS・`.app` / `.dmg`・deb・AppImage）に同梱された CLI | 配布物から取り出した `fp-studio-cli` を起動し、引数の保持、標準入出力、終了コードを確認する | 配布物の検証 |
| 自動更新の実配信、`latest.json` と署名の整合、macOS / Linux の利用者環境でのインストール | `latest.json` と署名ファイルの存在・URL 一致は draft リリースで確認する。実際のダウンロード〜再起動適用は自動検証の対象外 | リリース時の人手確認 |

- **DB 層は実 SQLite で検証する。** `rusqlite`（`bundled`）は `cargo test` と同じ実行環境で動くため、Electron 版にあった ABI の制約は無い（[ADR-014](architecture.md#adr-014-永続化を-rusqlitebundledに移行しexcel-出力を-rust_xlsxwriter-に移す)）。データ格納先は `tempfile` の一時ディレクトリに差し替え、利用者のデータに触れない
- **シナリオテストと単体・結合テストの役割を分ける。** Playwright は Vite の開発サーバー上で `@tauri-apps/api` の呼び出しをモックに置き換え、機能が要件定義を満たしていることを業務シナリオとして検証する。各処理とコマンド契約が正しく動くことは単体テスト・結合テスト（`cargo test`・Vitest）で検証し、実機固有の観点（単一起動・WebView 描画差・日本語 IME）は受け入れテストへ委譲する（[ADR-013](architecture.md#adr-013-デスクトップ基盤を-electron-から-tauri-v2-へ移行しrust-を-3-クレートに分離する)）
- カバレッジと変異テストの対象ファイルは設定ファイル（`vitest.config.ts` の `coverage.include`、`stryker.config.json` の `mutate`、`src/.cargo/mutants.toml`）を正とする。新しいモジュールを足したら、対象に含めるかを同じ PR で判断する

## テストレベルと使用ツール

### 設計文書と検証の対応

| 設計文書 | 検証手段 | 担保範囲 |
| :--- | :--- | :--- |
| [requirements.md](requirements.md#ai-エージェントを使う場合) の AI 支援フロー | シナリオテスト（`cargo test` の CLI 実行）と人による受け入れ | CLI が登録した結果を GUI が読む共有 SQLite 経由で確認できることを自動で検証し、資料に基づく計測や判断の妥当性は人が確認する |
| [Agent Skill の受け入れ基準](requirements.md#fr-10-agent-skill-による-cli-の利用) と [操作の判断](specification.md#agent-skill-による操作の判断) | 配布版とスキルによる人手確認 | スキル単体での起動、試算と保存の区別、対象 ID の確認、更新後の集計、サンプルのデータ分離を検証する |
| [requirements.md](requirements.md) の業務要件 | シナリオテスト（Playwright E2E ＋ `cargo test` の通し操作）＋受け入れテスト（人手確認） | 起動→プロジェクト作成→機能登録→集計→複製・デフォルト生産性変更などの画面操作を E2E で、再起動後の永続化・移行を `cargo test` で通しで確認する。業務全体の最終判断は人が行う |
| [requirements.md](requirements.md) の非機能要件 | 要件目標を合否条件とする検証（[非機能要件の検証](#非機能要件の検証)） | オフライン動作・永続化・標準精度・可搬性を確認。操作性「10秒以内」と WebView 間の描画差は人手確認 |
| [specification.md](specification.md) | インテグレーションテスト（`cargo test`・Vitest）＋計算規則の単体・PBT | `services/` の検証・更新規則、`repositories/` と `database/` の保存・移行、Excel 出力、CLI の入出力、Tauri コマンド登録と IPC 契約、UI コンポーネントの表示分岐と操作可否、FP 算出の境界・全組み合わせ |
| [architecture.md](architecture.md) | 構造による強制＋PR レビュー | Cargo ワークスペースのクレート依存・Tauri Capabilities・型検査・数式完全一致アサーション、および層依存・意図的不在のレビュー（[制約の強制手段](architecture.md#制約の強制手段)） |
| 詳細設計（文書にしない） | ユニットテスト（`cargo test`・Vitest）＋変異テスト（`cargo-mutants`・Stryker） | 純粋ロジック・フック・エラー境界の内部仕様とテスト強度 |

### レベルとツール

| レベル | 対象 | ツール |
| :--- | :--- | :--- |
| 単体（Rust） | `domain/` の算出、`app_paths`、`update/` の状態機械、CLI の引数解析 | `cargo test`（標準テストハーネス） |
| プロパティベース（Rust） | `domain/` の難易度・FP の広い入力域にわたる性質 | `proptest` |
| 結合（Rust） | `services/`・`repositories/`・`database/`・`export/` を実 SQLite の一時ファイルで結合した検証、Tauri コマンド登録と IPC 契約の検証、CLI バイナリの実行、生成した `.xlsx` の展開と数式の完全一致 | `cargo test`、`tempfile`、`zip` + `roxmltree` |
| 変異（Rust） | `fp-studio-core` の純粋ロジック・検証層のテスト強度 | `cargo-mutants` |
| 単体（TypeScript） | `src/domain/fp.ts`、フロントエンドの hooks | Vitest |
| プロパティベース（TypeScript） | `analyzeFunctionPoint` の広い入力域にわたる性質 | Vitest + fast-check |
| 結合・コンポーネント（TypeScript） | `src/commands/` の IPC 呼び出し契約、Fluent UI コンポーネントの表示分岐と操作可否 | Vitest + Testing Library（jsdom） |
| 変異（TypeScript） | TypeScript の純粋ロジックのテスト強度 | Stryker（Vitest ランナー） |
| E2E（シナリオ） | Vite 上の React を Tauri IPC モックに接続した業務シナリオの通し検証 | Playwright（Chromium） |
| 静的検査 | 書式・静的解析・型・ドキュメント検査・ビルド | Prettier、`cargo fmt`、ESLint、`cargo check`、`cargo clippy`、`cargo doc`、TypeScript |
| セキュリティ検証 | 依存ライブラリの既知脆弱性監査 | `cargo audit`、`pnpm audit` |

- テスト名は、TypeScript の `describe` / `it` をすべて日本語の自然文で書き、入れ子の `describe` で機能・操作ごとに束ねる。Rust のテスト関数は検証対象と条件が読める関数名にする（[共通実装規約](architecture.md#共通実装規約)）。テストスイートが仕様書として読めることを狙っている
- Vitest は `vitest.config.ts` の `projects`（`unit` / `integration`）でレベルを分類する。`pnpm test:unit`・`pnpm test:integration`・`pnpm test:e2e` と `cargo test --workspace` でレベルごとに実行できる
- 業務ルールの表（[specification.md](specification.md#業務ルール)）はテストケースではない。テストはその行を写して書く

### プロパティベーステストの位置づけ

- **PBT はカバレッジの穴埋めに使わない。** 人がレビューすべき重要な仕様（不変条件・境界条件・対称性・全入力域での単調性など）を、性質として明示するために書く。例示ベースの単体テストで足りる振る舞いを PBT に置き換えない
- **仕様の粒度に応じてテストレベルを選ぶ。** 純粋な算出規則の性質はユニットレベル、複数の操作を通した状態の一貫性はシナリオ（操作列）レベルで表現する
- **Rust と TypeScript の両方に置く。** 確定算出（`fp-studio-core`）とプレビュー算出（`src/domain/fp.ts`）は同じ規則の複製であるため、どちらも同じ境界値と性質で検証し、食い違いを検出する（[ADR-015](architecture.md#adr-015-確定算出の正本を-rust-コアに置き入力中プレビュー用の-typescript-算出をテストで同期する)）
- **専用のファイル名パターンとスクリプトで単独実行できるようにする。** TypeScript の PBT は `*.pbt.test.ts` に分け、`pnpm test:pbt` で実行する。通常の `pnpm test` にも含まれる。Rust の PBT は `cargo test` に含まれる

### 非機能要件の検証

目標の定義は [requirements.md](requirements.md#非機能要件) を正とする。

| 区分 | 検証手段 | 確かめられない範囲 |
| :--- | :--- | :--- |
| 操作性 | 受け入れテストで人が操作して確かめる | 自動計測は無い |
| オフライン動作・機密性 | 業務データを送る経路が無いことを PR レビューと Tauri Capabilities の設定で照合する。`cargo test` と E2E はネットワークに依存せず通る | 通信が発生しないことを自動で監視する仕組みは無い |
| 可搬性 | `cargo test` と Vitest を Windows / macOS / Linux の CI で実行する。配布物の検証を Windows / macOS / Linux で行い、同梱 CLI の起動を確かめる | Windows の上書きインストール、macOS / Linux のインストール・初回起動、WebView2 と WKWebView の描画差は人手確認 |
| データ保存 | `cargo test` が、再起動を模した再接続後とスキーマ移行後にデータが残ること、並行する書き込みが保存されること、移行の途中で失敗したときに変更が残らないことを実 SQLite で確かめる | Electron 版が作成した実データでの移行は、リリース前の実機確認に委ねる |
| 見積り精度 | 算出ロジックの単体・PBT（Rust・TypeScript）と、Excel 数式の完全一致アサーション | Excel 上で再計算した結果との突き合わせは自動化していない |

## テスト環境と外部境界

| 環境 | 役割 |
| :--- | :--- |
| ローカル | 実装後にリポジトリのルートで `make quality` を実行する。Rust は `src/` の Cargo ワークスペースで、フロントエンドは `src/` で個別のコマンドを実行できる |
| CI（[Tests ワークフロー](../.github/workflows/test.yml)） | コード・設定・ワークフローの変更を伴う PR および `main` への push、手動実行（`workflow_dispatch`）、Release ワークフローからの呼び出し（`workflow_call`）で、品質ゲートのすべてを実行する（[CI での実行](#ci-での実行)） |
| リリース（[Release ワークフロー](../.github/workflows/release.yml)） | Tests ワークフロー全体を通したうえで、OS ごとにパッケージングし、成果物・署名ファイル・`latest.json` を draft に上げる。公開前の確認は人が行う（[AGENTS.md](../AGENTS.md#releasing)） |

- **Rust のテストは実ファイルと実 SQLite を使う。** 環境変数 `FP_STUDIO_APP_DATA_PATH` または一時ディレクトリでデータ格納先を差し替え、利用者のデータに触れない。WebView やディスプレイは使わないため、Linux のヘッドレス環境でも実行できる
- **単体・コンポーネントテストは jsdom 上で動かす。** 実際の Tauri ウィンドウは使わない
- **E2E は Vite の開発サーバーと Tauri IPC モックを使う。** `@tauri-apps/api` の `invoke` / `listen` をモックに置き換え、要件定義に沿った業務シナリオが画面上で成立することを確認する。Playwright は直列に実行する。サイドメニューのツールチップなど、ブラウザーの描画で確かめられる表示も E2E で確認する
- **Rust とフロントエンドの IPC 契約は結合テストで検証する。** Rust 側の結合テストで全コマンドが登録されていることと入出力 JSON 形（キャメルケース）を検証し、フロントエンド側の結合テストで `src/commands/` が定義されたコマンド名と引数・戻り値契約どおりに呼び出すことを検証する
- **テストダブルで代替する境界**:

| 境界 | 代替方法 | 理由と限界 |
| :--- | :--- | :--- |
| Tauri IPC（フロントエンドから見た Rust） | コンポーネント・E2E で `invoke` / `listen` を差し替える | シナリオテストは要件充足の確認に専念し、定義されたコマンドの登録・呼び出し契約は結合テストで検証する。実 OS WebView を通した IPC 往復は受け入れテスト（実機確認）に委ねる |
| 保存ダイアログ・OS のファイル選択 | Rust 側は出力先パスを引数で受けるサービス層を直接検証する。ダイアログの表示とキャンセルは差し替える | 実際のダイアログ操作は自動化していない |
| 更新フィード（GitHub Releases） | 更新確認の取得処理をトレイトで差し替えて状態遷移を検証する | 実際の確認・ダウンロード・署名検証・再起動適用はリリース時の人手確認に委ねる。テストに資格情報は不要 |

SQLite は代替しない。システムの境界の内側にあるため、実 SQLite をそのまま使う。

### 配布物の検証

- 配布物（Windows の NSIS インストーラー、macOS のアプリバンドル、Linux の deb と AppImage）から、同梱された `fp-studio-cli` を取り出すか展開して実行する。インストール先または展開先は空白を含むパスにする。Windows は PowerShell 5.1 と PowerShell 7 の両方から直接実行する
- 確認する内容は、ヘルプ、引用符・バックスラッシュ・日本語を含む入力の保存と読み戻し、失敗時の標準エラー・終了コード、呼び出し元を基準とする相対パスへの Excel 出力、および `fp-studio-cli` が GUI の実行ファイルと同じ階層に配置されていること（[配布版の CLI 起動](specification.md#配布版の-cli-起動)）
- Linux の deb と展開済み AppImage は、X11 と Wayland のいずれにも接続できず、仮想ディスプレイも起動しない環境で実行する。読み書きと Excel 出力は検証専用のデータ格納先で行う
- macOS の実機インストールと Gatekeeper の許可操作、Linux のディストリビューションごとの差異は、配布物の検証の範囲外とする

### Agent Skill の受け入れ確認

- スキルを変更したときは、リポジトリを取得していない環境にスキルを単体で導入し、配布版に含まれる CLI を使って案内を確認する。Windows は標準インストール先かつ CLI が `PATH` にない環境を使う。macOS のアプリバンドル、Linux の deb と展開した AppImage でも、案内どおりにヘルプへ到達できることを確認する
- 試算、保存、Excel 出力をそれぞれ依頼した際のエージェントの操作を人が確認する。導入と通常の操作で例が実行されず、Excel 出力の依頼があるときだけファイルが作成されること、CLI の失敗理由が担当者に伝わることを確かめる
- 記載例は担当者が手順を実行し、一時データへの保存、集計、指定先への Excel 出力を確認する。例の保存先とは別に検証用の既存データを用意し、例の実行前後でその内容が変わらないことを確かめる

## 品質ゲートと基準

品質ゲートは次の 7 種類をこの順に検討する。すべてを必須とし、1つでも失敗したら不合格とする。閾値と対象ファイルは設定ファイルを正とし、この文書には転記しない（[AGENTS.md](../AGENTS.md#local-quality-gate)）。

ローカルでは [Makefile](../Makefile) が、書式、静的解析・型・ビルド、テストの順に実行し、最初に失敗した段階で停止する。実行順は Makefile を正とする。通過済みの検査結果が引き続き有効であれば、`make quality FROM=test-e2e` のように失敗した段階から再開できる。ソースを修正した場合は `make quality` で最初から実行する。`tauri::generate_context!` はビルド済みのフロントエンドを必要とするため、Rust の静的解析とテストの前にフロントエンドをビルドする。

| # | 種類 | 採否 | ツール・指標 | 基準（正本） |
| :--- | :--- | :--- | :--- | :--- |
| 1 | フォーマット | 採用 | Prettier（アプリと `.github/`）、`cargo fmt --check` | 差分が無い（Prettier 設定、`rustfmt` 既定、Makefile、Tests ワークフロー） |
| 2 | Lint（型チェック・ビルドを含む） | 採用 | ESLint、`tsc --noEmit`、`cargo check --workspace --all-targets`、`cargo clippy --workspace --all-targets`、`cargo doc --workspace --no-deps`、フロントエンドのビルド（`vite build`） | ESLint の警告・エラーが 0 件、型検査が通る、`cargo check` が通る、clippy の警告が 0 件（`-D warnings`）、`cargo doc` の警告が 0 件（`RUSTDOCFLAGS="-D warnings"`）、ビルドが通る（ESLint 設定、`tsconfig.json`、Makefile） |
| 3 | ユニットテスト | 採用 | `cargo test`（`proptest` を含む）、Vitest の `unit` プロジェクト（fast-check を含む）、Vitest カバレッジ（v8） | すべて成功する。Windows / macOS / Linux のいずれでも成功する。TypeScript の対象ファイルの**分岐カバレッジ**が閾値以上（`vitest.config.ts` の `coverage.thresholds`）。Rust のカバレッジ指標は設けない |
| 4 | インテグレーションテスト | 採用 | `cargo test` の結合テスト（実 SQLite・Tauri コマンド登録と IPC 契約・CLI バイナリ・`.xlsx` の展開）、Vitest の `integration` プロジェクト（`src/commands/` の呼び出し契約・コンポーネント） | すべて成功する（Vitest 設定、各クレートの `tests/`） |
| 5 | シナリオテスト | 採用 | Playwright（Vite + Tauri IPC モック）、配布物の検証 | 要件定義を満たす E2E の全シナリオが成功する。配布物の検証は Windows / macOS / Linux で成功する（Playwright 設定、Tests ワークフロー）。E2E はカバレッジに含めない |
| 6 | ミューテーションテスト | 採用 | `cargo-mutants`（Rust）、Stryker（Vitest ランナー、TypeScript） | `cargo-mutants` で対象モジュールの未検出変異体（missed）が 0 件（対象・除外は `src/.cargo/mutants.toml`）、Stryker の**変異スコア**が `break` 閾値以上（`stryker.config.json` の `thresholds`） |
| 7 | セキュリティ検証 | 採用（依存監査） | `cargo audit`、`pnpm audit --audit-level=high` | `cargo audit` で未対処の脆弱性が 0 件（例外管理は `src/.cargo/audit.toml`）、`pnpm audit` で `high` 以上の未対処脆弱性が 0 件（Makefile、Tests ワークフロー）。Sanitizer は対象外 |

**対象外とした項目と理由**

- **Rust のカバレッジ指標**: 確定算出の境界は `proptest` と境界値テスト、保存・移行・CLI は実 SQLite の結合テスト、さらにテスト強度は `cargo-mutants` で検証するため、別途カバレッジ計測ツールを導入しない
- **Sanitizer（セキュリティ検証のうち）**: Rust の所有権・境界チェックでメモリ安全性を担保しており、アプリケーションコードで `unsafe` を使わないため対象外とする。Rust の静的解析は clippy に含まれ、外部 Actions のコミット SHA 固定と CI 権限の `contents: read` 限定を併せて維持する

- **変異テストの対象は純粋ロジックと業務検証に絞る。** TypeScript では Fluent UI コンポーネントをカバレッジ計測には含めるが変異対象から外し、Rust では `fp-studio-core` を中心に `src/.cargo/mutants.toml` で対象を絞る。レイアウトや書式・Tauri プラグイン結線を変異させても意味のある生存変異体にならないため。Excel 数式は完全一致アサーションで別途守る
- **カバレッジと変異スコアは 100% を目指すが、無理に追わない。** 閾値は下限であり目標ではない。ただし到達のためにテストが無意味に複雑になる、またはコストに見合わない場合は追わず、理由を PR 本文に残す
- **基準を下回ったらレポートから補う。** カバレッジレポートで未カバーの分岐を、変異レポートで生存変異体を特定し、境界値テスト（閾値ちょうどとその両側）や条件分岐テスト（各分岐の真偽）を足して補強する。閾値を下げて通すことはしない
- **算出規則の 3 箇所同期を削らない。** Rust の算出・TypeScript のプレビュー・Excel 数式の完全一致アサーションは、規則を変えるときに同じ PR で直す（[ADR-005](architecture.md#adr-005-excel-出力は値ではなく数式で書き出す)、[ADR-015](architecture.md#adr-015-確定算出の正本を-rust-コアに置き入力中プレビュー用の-typescript-算出をテストで同期する)）

### CI での実行

[Tests ワークフロー](../.github/workflows/test.yml) はローカルの検証と同じスクリプトを使い、独立した検証にはジョブ間の依存を設けず並列に実行する。

| ジョブ | 環境 | 検証内容 |
| :--- | :--- | :--- |
| format / lint / typecheck / pbt | Ubuntu 24.04 | Prettier・`cargo fmt`、ESLint、型検査、TypeScript の PBT |
| rust（check・clippy・doc・test） | Ubuntu 24.04 / Windows 2025 / macOS 15 | `cargo check`・`cargo clippy`・`cargo doc` と `cargo test --workspace`（実 SQLite・IPC 契約の結合テスト・`proptest` を含む） |
| unit | Ubuntu 24.04 / Windows 2025 / macOS 15 | Vitest の全単体・結合テストとカバレッジ（PBT を含む） |
| mutation（ts / rust） | Ubuntu 24.04 | Stryker（TypeScript）と `cargo-mutants`（Rust）による変異テスト |
| security | Ubuntu 24.04 | `cargo audit` と `pnpm audit` による依存ライブラリの既知脆弱性監査 |
| e2e | Ubuntu 24.04 | Vite + Tauri IPC モックでの Playwright |
| package | Windows 2025 / macOS 15 / Ubuntu 24.04 | `tauri build` と、配布物に同梱された CLI の検証（Linux はディスプレイなしの環境で実行） |

- **ドキュメントのみの変更では実行しない。** PR と `main` への push はコード・設定・ワークフロー（`src/**`・`.github/**`・`Makefile`）に変更があるときだけ起動する。手動実行（`workflow_dispatch`）と Release ワークフローからの呼び出し（`workflow_call`）は常に実行する
- **失敗しても他の検証結果を収集する。** matrix の `fail-fast` は無効。同じブランチの新しい実行が始まった場合は古い実行をキャンセルし、更新前の検証にランナーを使い続けない
- **環境を揃える。** 共通の [セットアップ Action](../.github/actions/setup/action.yml) で Node.js と Rust のツールチェーンを固定し、`package.json` の `packageManager` に指定した pnpm とロックファイル、`Cargo.lock` で依存を復元する。Linux の `package` ジョブとフロントエンドのビルドに必要な OS パッケージは、ワークフローで明示して導入する
- **書式検査はファイルを書き換えない。** アプリと `.github/` を検査し、カバレッジ・変異レポート・E2E 結果・Stryker の一時ファイル・Cargo のビルド成果物は除外する
- **合否の基準はローカルと共通。** カバレッジと変異スコアは既存の設定ファイルに従う。全単体テストはカバレッジ計測時に実行し、同じジョブで重複実行しない
- **失敗を調査できる成果物を残す。** カバレッジ、変異レポート、E2E 結果（失敗時の trace を含む）は失敗時もアップロードを試み、7日間保存する
- **実行権限を限定する。** 標準の GitHub ホストランナーを使用し、権限は `contents: read`、外部 Actions はコミット SHA に固定する

実行コマンドと結果の確認方法は [AGENTS.md](../AGENTS.md#commands) を参照する。ジョブ構成、ランナー、バージョン、タイムアウト、保存期間の正はワークフローと共通セットアップ Action とする。

## 終了条件

**実装 PR を Ready for review にする条件**

- ローカルで `make quality` が成功し、CI の Tests ワークフローの全ジョブが成功している
- 振る舞いを変えた場合、対応する設計文書（[specification.md](specification.md)・[architecture.md](architecture.md)・この文書）が同じ変更に揃っている
- 自動で確かめられなかった観点（[重点リスクと検証限界](#重点リスクと検証限界) の「限界」に当たるもの、人手確認が必要な非機能目標）を、確認済みか未確認かを区別して PR 本文に記録している

**人の受け入れテストへ渡す条件**

- `main` で Tests ワークフローが成功している
- リリースの場合は、draft リリースに `latest.json`、各配布物とその署名ファイル（`.sig`）がそろい、`latest.json` の各 `url` がアップロード済みの成果物名と一致している（[AGENTS.md](../AGENTS.md#releasing)）
- macOS と Windows の実機で、起動・画面表示・既存データの引き継ぎ・Excel 出力・日本語入力を人が確認している
- draft の公開は利用者に更新が配信される操作のため、人が受け入れテストの結果をもとに判断する

## 重点リスクと検証限界

何が壊れやすく、どのレベルで確かめるか。個別のケースと手順はテストコードを正とする。ここに挙げた観点がすべてテストへ反映済みであることを、この文書は保証しない。

| 対象 | 重点リスクと確かめ方 | 限界 |
| :--- | :--- | :--- |
| 難易度・FP の算出 | **境界値が最大の急所。** DET は `<`、参照数は `<=` で判定が変わるため、各 Function Type の閾値ちょうどの値を両側から確かめる。全 Function Type × 全バケットの組み合わせを網羅する。設定由来の規則・重みを渡したときに既定値ではなくそちらが使われること、欠けた項目だけ既定値へフォールバックすることを確かめる。Rust（`proptest`）と TypeScript（fast-check）の両方で、単体テストとプロパティベーステストをかける | — |
| 算出の 3 箇所同期 | Rust の確定算出、TypeScript のプレビュー、Excel 数式が同じ入力で同じ結果になること。Rust と TypeScript は同じ境界値と性質でそれぞれ検証し、Excel は数式文字列の完全一致で固定する | Rust と TypeScript の出力を直接突き合わせる自動テストは無い。両者が同じ仕様の表と性質を満たすことで一致を担保する |
| 集計 | 機能 0 件の合計と、概算工数の丸めの桁 | — |
| Excel 出力 | **保存した `.xlsx` を展開し、数式文字列の完全一致を確かめる。** `LET` の関数名と変数に付く保存用の接頭辞も検証する。数式を変えるときは完全一致アサーションを一緒に直す。シート名・参照範囲・`Summary` の生産性セル参照が崩れていないこと、ファイル名の整形も確かめる。同梱する表に設定の値が使われ、欠けた項目が標準値で補われて空のセルができないこと、備考の列を足しても既存の列が動かないことを確かめる | Excel による再計算は自動検証の範囲外。数式を変更した場合は、Windows 版 Excel で出力ファイルを開いた直後と、DET・FTR/RET を変更した後に、難易度・FP・工数・集計を確認する |
| `services/` の検証 | 不正入力がそれぞれ固有のメッセージで弾かれること、対象が存在しないときのメッセージ、プロジェクトの更新日時が更新されること。実 SQLite の上で、検証に失敗した操作が何も保存しないことを確かめる | — |
| 生産性のフォールバック | プロジェクト個別値が未設定・非数のときだけ既定値が使われること、丸めが保存値に効くこと、丸めると 0 になる値が丸めた後の検証で弾かれること（プロジェクトの生産性とデフォルト生産性の両方） | — |
| 複製 | 名前・説明・生産性・全機能の引き継ぎと、ID が新しくなること。途中で失敗したときに機能の欠けたプロジェクトが残らないこと | — |
| トランザクション・連鎖削除 | 複数の書き込みを伴う操作（複製、機能の追加・編集・削除）が、途中で失敗したときにすべて取り消されること。プロジェクト削除で属する機能も消えること。いずれも実 SQLite で確かめる | 同時に動く複数プロセスの競合は、CLI と GUI 側の接続を模した結合テストの範囲に限る |
| スキーマ移行 | 旧版数のデータが、バックアップを先に書いたうえで引き継がれること。生産性が数値として読めない行の読み替え。移行途中で失敗したとき元のデータが残ること | Electron 版が作成した実データでの移行は、リリース前の実機確認に委ねる |
| 外部変更検知 | 別の接続のコミットが `PRAGMA data_version` の変化として検知されること | 検知後の画面更新（再読込・再試行・古い結果の破棄）は、フロントエンドの単体テストと IPC モックの範囲 |
| 設定の解析 | 壊れた JSON・欠損キー・型違いのときに既定値へフォールバックし、パニックしないこと。デフォルト生産性の欠損・非数は組み込みの既定値で補い、数値として保存済みの値を優先すること | — |
| パス解決 | 期待値を `PathBuf::join` / `path.join()` で組み立てて比較する。区切り文字を直書きすると Windows で落ちる。Linux の格納先が `XDG_CONFIG_HOME` を基準にすること | — |
| CLI | 引数解析（ヘルプと値の区別、必須・任意オプション）、成功時の JSON、失敗時の標準エラーの JSON と終了コード、GUI のデータ格納先との共有 | 実際の GUI ウィンドウとの同時実行は自動検証しない |
| Tauri IPC の契約とコマンド登録 | 結合テストで検証する。Rust 側で業務用の全コマンドが定義・登録されていることと入出力の JSON 形（キャメルケース）を検証し、フロントエンド側で `src/commands/` が定義済みのコマンド名・引数・戻り値契約どおりに呼び出すことを検証する。WebView から呼べる範囲は Capabilities で限定する | 実際の OS WebView を通した IPC 往復は結合テストの範囲外のため、受け入れテスト（macOS / Windows の実機確認）で確かめる |
| フォームのフック | プレビューが出る条件と出ない条件、送信可否の判定、編集モードの開始・キャンセル・リセットで状態が戻ること、現在値と同じ生産性を保存できないこと | フック単体の検証であり、画面との結線は保証しない |
| 機能入力フォーム（コンポーネント） | モードによる見出しの切り替え、プレビューの有無による表示、処理中と送信可否によるボタンの無効化、編集モード中は折りたたまれないこと | jsdom 上の検証であり、実際の WebView での表示は E2E と受け入れテストの範囲 |
| 設定ビュー・アップデート通知カード（コンポーネント） | デフォルト生産性の入力と保存の可否、処理中の無効化、難易度ルールと重みを編集する入力欄が無いこと。アップデート状態ごとのボタンの表示と操作可否、更新先のバージョンと状態を表示し、リリースノート本文を表示しないこと | jsdom 上の検証であり、実際の WebView での表示は E2E と受け入れテストの範囲 |
| 単一起動 | 二重起動が抑止され、起動済みウィンドウが前面に復元されること。判定はデータ格納先ごとではなくアプリ単位 | 結合テストの実装コストが高いため受け入れテストへ委譲し、macOS / Windows の実機で人が確認する |
| WebView の描画差・日本語 IME | WKWebView と WebView2 で余白・文字・ダイアログ・表が崩れないこと、日本語 IME の変換・確定が正常に動くこと | 結合テストの実装コストが高いため受け入れテストへ委譲し、リリース前に macOS / Windows の実機で人が確認する。Linux の WebKitGTK は動作すれば十分とし、確認を必須としない |
| E2E（シナリオ） | 起動 → プロジェクト作成 → 機能登録 → 集計表示までの画面操作。初回起動時に設定画面と新規プロジェクトへ初期値が反映されること。デフォルト生産性の変更が以後に新規作成するプロジェクトにだけ効くこと。複製・編集・削除・備考の表示 | 要件定義を満たす業務シナリオの確認に専念し、Rust と実 SQLite を通らない。永続化・移行・Excel 出力・CLI・IPC 契約は結合テスト（`cargo test`・Vitest）が担う |
| 自動更新の実配信 | リリース時の draft 検証と実機確認。`latest.json` の `url` と署名が成果物と一致すること | GitHub Releases を介した実際のダウンロード〜署名検証〜再起動適用（および macOS での更新検知〜リリースページ表示）は自動テストの範囲外。macOS は未署名のため自動インストールせず手動ダウンロード案内とする（[ADR-009](architecture.md#adr-009-リリースを-github-actions-で行い当面はコード署名しない)、[ADR-016](architecture.md#adr-016-自動アップデートを-tauri-plugin-updater-と-github-releaseslatestjsonへ移行する)）。デバッグビルドでは自動確認を行わないため、確認はリリースビルドで行う |

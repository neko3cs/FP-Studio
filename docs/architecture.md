# アーキテクチャ設計書

「どの構造・技術方針・制約で実現するか、なぜか」を定める文書。開発者と AI エージェントが**常時読む**。全体方針に加え、機能固有でも守るべき責務・制約・設計理由を置く。

利用者に見える動作・コンポーネント構成・データ定義・DB データ定義・入出力は [specification.md](specification.md)、目的と受け入れ基準・業務シナリオは [requirements.md](requirements.md)、テストの範囲・環境・品質ゲート・重点リスクは [tests.md](tests.md) に書く。**現在のプライベート関数一覧や内部の呼び出し順序はこの文書に書かない。** 必要になったら、その時点のコードを読んで説明する。

## 技術決定（ADR）の定義

**追記のみのログ。** 各 ADR の本文は `docs/adr/` 配下に 1 件 1 ファイルで管理する。一度書いた決定内容は編集せず、決定が変わったら新しい番号の ADR を追加して新旧を相互参照する。

| 番号 | タイトル | ステータス | 決定の要約 |
| :--- | :--- | :--- | :--- |
| ADR-001 | [デスクトップアプリ（Electron）を選ぶ](adr/ADR-001-desktop-app-electron.md) | Deprecated | Electron + `electron-vite` でデスクトップアプリを構築する（ADR-012 で移行） |
| ADR-002 | [UFP のカウントに特化し、VAF を除外する](adr/ADR-002-ufp-only-exclude-vaf.md) | Accepted | 補正係数（VAF）を扱わず、合計は UFP のみとする |
| ADR-003 | [永続化は SQLite（better-sqlite3 + Drizzle ORM）](adr/ADR-003-sqlite-better-sqlite3-drizzle.md) | Deprecated | ローカル SQLite を `better-sqlite3` + Drizzle ORM で扱う（ADR-013 で移行） |
| ADR-004 | [UI に Fluent UI React Components を使う](adr/ADR-004-fluent-ui-react-components.md) | Deprecated | 画面は React + `@fluentui/react-components` で構築する（ADR-016 で移行） |
| ADR-005 | [Excel 出力は値ではなく数式で書き出す](adr/ADR-005-excel-export-formulas.md) | Accepted | 難易度・FP・合計を Excel 数式で出力し、ルール表・重み表を同梱する |
| ADR-006 | [自動アップデートを electron-updater と GitHub Releases で行う](adr/ADR-006-auto-update-electron-updater.md) | Deprecated | `electron-updater` と GitHub Releases で更新を配信する（ADR-015 で移行） |
| ADR-007 | [難易度ルールと重み表を読み取り専用にする](adr/ADR-007-readonly-ifpug-rules-and-weights.md) | Accepted | 難易度ルールと重み表の編集 UI を持たず、設定画面は参照表示のみとする |
| ADR-008 | [設計ドキュメントの図を draw.io から Mermaid へ移す](adr/ADR-008-diagrams-mermaid.md) | Accepted | 設計ドキュメントの図はすべて Markdown 内の Mermaid で記述する |
| ADR-009 | [リリースを GitHub Actions で行い、当面はコード署名しない](adr/ADR-009-github-actions-release-unsigned.md) | Accepted | GitHub Actions で OS 別にパッケージングし draft リリースへ上げ、OS コード署名は当面行わない |
| ADR-010 | [CLI と GUI は SQLite を共有し、コミット済みの変更を検知する](adr/ADR-010-cli-gui-shared-sqlite-data-version.md) | Accepted | CLI と GUI で同じ SQLite を共有し、`PRAGMA data_version` で他接続のコミットを検知する |
| ADR-011 | [CLI の起動を各 OS 向けのネイティブランチャーに任せる](adr/ADR-011-cli-native-launcher.md) | Deprecated | Electron 同梱環境を起動する OS 別ネイティブランチャーを用いる（ADR-012 で移行） |
| ADR-012 | [デスクトップ基盤を Electron から Tauri v2 へ移行し、Rust を 3 クレートに分離する](adr/ADR-012-tauri-v2-three-crates.md) | Accepted | Tauri v2 へ移行し、Rust 側を `fp-studio-core`・`fp-studio-cli`・`src-tauri` の 3 クレートに分離する |
| ADR-013 | [永続化を rusqlite（bundled）に移行し、Excel 出力を rust_xlsxwriter に移す](adr/ADR-013-rusqlite-and-rust-xlsxwriter.md) | Accepted | SQLite アクセスを `rusqlite`（`bundled`）、Excel 出力を `rust_xlsxwriter` に移行する |
| ADR-014 | [確定算出の正本を Rust コアに置き、入力中プレビュー用の TypeScript 算出をテストで同期する](adr/ADR-014-rust-core-and-ts-preview-sync.md) | Accepted | 確定算出の正本を `fp-studio-core` に置き、入力中プレビューの TypeScript 算出と Excel 数式をテストで同期する |
| ADR-015 | [自動アップデートを tauri-plugin-updater と GitHub Releases（latest.json）へ移行する](adr/ADR-015-tauri-plugin-updater-github-releases.md) | Accepted | `tauri-plugin-updater` と Ed25519 署名付き `latest.json` で自動更新を行う |
| ADR-016 | [フロントエンドを Angular と ngx-fluentui-angular へ移行する](adr/ADR-016-frontend-angular-and-ngx-fluentui.md) | Accepted | 画面は Angular 22 と `@neko3cs/ngx-fluentui-angular` で構築する |

## アーキテクチャスタイル・分割方針定義

GUI は Tauri v2（OS 標準 WebView 上の Angular フロントエンド + Rust バックエンド）で構成し、CLI も同じローカルの SQLite ファイルを使う。Rust 側は Cargo ワークスペースで `fp-studio-core`・`fp-studio-cli`・`src-tauri` の 3 クレートに分離する（[ADR-012](adr/ADR-012-tauri-v2-three-crates.md)）。各クレート・フロントエンドの具体的なコンポーネント・モジュール構成と責務は [specification.md](specification.md#コンポーネントモジュール構成定義) を参照する。

```mermaid
flowchart TB
    subgraph device["利用者のマシン（Windows / macOS / Linux）"]
        subgraph app["FP Studio（Tauri v2 アプリ）"]
            frontend["フロントエンド（WebView）<br/>Angular + Fluent UI"]
            tauri["Tauri GUI（src-tauri）<br/>コマンド・ダイアログ・プラグイン"]
        end
        cli["CLI（fp-studio-cli）<br/>単体 Rust バイナリ"]
        core["コアライブラリ（fp-studio-core）<br/>レイヤード構成"]
        db[("SQLite<br/>FP Studio.db")]
        xlsx["Excel ブック（.xlsx）"]
    end

    feed["GitHub Releases<br/>（更新マニフェスト latest.json）"]

    frontend -->|"@tauri-apps/api（invoke）"| tauri
    tauri -->|状態変更イベント（emit / listen）| frontend
    tauri --> core
    cli --> core
    core -->|rusqlite（bundled）| db
    cli -->|出力先パスを指定| xlsx
    tauri -->|保存ダイアログ経由で書き出し| xlsx
    tauri -.->|バージョン確認・更新取得のみ| feed
```

### データ格納先

OS 標準の設定ディレクトリ配下の `FP Studio/` に配置する。

| OS | パス |
| :--- | :--- |
| macOS | `~/Library/Application Support/FP Studio/` |
| Windows | `~/AppData/Roaming/FP Studio/`（環境変数 `APPDATA` 優先） |
| Linux | `${XDG_CONFIG_HOME:-$HOME/.config}/FP Studio/` |

Linux では Tauri 既定の `XDG_DATA_HOME` ではなく `XDG_CONFIG_HOME`（未設定時は `$HOME/.config`）を使う。同ディレクトリに DB 本体（`FP Studio.db`）とスキーマ移行時のバックアップ（`migration-backups/`）を置く。環境変数 `FP_STUDIO_APP_DATA_PATH` に絶対パスを設定すると格納先を差し替えられる（CLI の検証やサンプル実行で使用）。

### 層をまたぐ依存方向のルール

依存は常に**上から下へ**の一方向とし、逆流させない。

- フロントエンドは `commands/` のサービス経由で `@tauri-apps/api` の `invoke` / `listen` を呼ぶ。コンポーネントはコマンドのサービスや `invoke` を直接呼ばず、アプリ全体の状態サービス（`AppStateService`）に集約する
- フロントエンドの依存は `app/`（コンポーネント）→ `services/` → `commands/` の順とし、`forms/` と `domain/` は `services/` と `commands/` に依存しない
- `src-tauri/src/commands/` は薄く保つ。業務ルールと検証は `fp-studio-core` の `services/` に置く
- `fp-studio-core` は Tauri・WebView・CLI 引数解析に依存しない。`services/` は SQL を直接書かず、`repositories/` 経由で永続化する
- `fp-studio-core` の `domain/` はどの層にも依存しない
- `fp-studio-cli` は `fp-studio-core` のみに依存し、`src-tauri` や GUI 関連クレートを一切参照しない
- 新しい機能は `fp-studio-core`（`domain` → `repositories` → `services`）→ `src-tauri/src/commands/`（および必要なら `fp-studio-cli`）→ フロントエンド（`commands/` → `forms/`・`services/` → `app/`）の順で実装する

### 不変条件・境界

このシステムで常に成り立つ約束。

**存在しないもの（意図的な不在）**

- **業務データを送る外部 API 呼び出しは存在しない。** 唯一の外部通信は更新フィードへのバージョン確認とパッケージ取得（[ADR-015](adr/ADR-015-tauri-plugin-updater-github-releases.md)）
- **難易度ルール・重み表を編集する UI は存在しない。** 復活させないこと（[ADR-007](adr/ADR-007-readonly-ifpug-rules-and-weights.md)）
- **VAF の計算は存在しない。** 合計は常に UFP（[ADR-002](adr/ADR-002-ufp-only-exclude-vaf.md)）
- **ログイン・権限・マルチユーザーは存在しない。** アクターは単一
- **フロントエンド（WebView）から SQLite への直接経路は存在しない。** DB は Tauri GUI の Rust バックエンドと CLI が共有し、両方とも `fp-studio-core` の同じサービス・リポジトリを経由する
- **CLI から WebView・GUI ライブラリへの依存は存在しない。** `fp-studio-cli` は `fp-studio-core` のみに依存し、ディスプレイサーバーや WebKitGTK なしで動作する

**計算に関する不変条件**

- **`fp-studio-core` の `analyze_function_point`（`domain/fp.rs`）が確定算出の唯一の正。** 保存値・集計・CLI の算出はすべてここを通す
- **例外はフロントエンドの入力中プレビュー（`src/domain/fp.ts`）と Excel 出力の数式の 2 箇所のみで、どちらも意図的な複製。** 計算規則を変更するときは必ず 3 箇所すべてを同期させる（[ADR-005](adr/ADR-005-excel-export-formulas.md)、[ADR-014](adr/ADR-014-rust-core-and-ts-preview-sync.md)）
- **DET は `<`、参照数は `<=` でバケット判定する。** `DifficultyRule.det` は `[中の開始値, 大の開始値]`、`reference` は `[小の上限, 中の上限]` と意味が違う。ここを揃えてしまうと境界値だけが静かにずれる
- **合計 UFP と概算工数は永続化しない。** 常に機能エントリから導出する。DB に集計値を持たせない
- **`difficulty` と `function_points` は入力値の変更に必ず追随する。** 入力を書き換えたのに派生値が古いまま、という状態を作らない

**データに関する不変条件**

- **プロジェクトを消せば、属する機能も消える**（`ON DELETE CASCADE`）。孤児レコードは存在しない
- **プロジェクト一覧は `updated_at` 降順、機能一覧は `created_at` 降順。** この並び順は仕様であり、実装都合で変えない
- **生産性は小数第2位に丸めて保存する。** プロジェクト個別値が無い／非数のときのみ `settings.defaultProductivity` にフォールバックする
- **`settings` テーブルの `difficultyRules` / `weightTable` は JSON 文字列。** 型のスキーマを変えるときは移行と、`repositories/settings_parsing.rs` の後方互換の扱いをセットで考える
- **スキーマ移行は既存データを消さない。** 版数が変わるときは全テーブルを JSON へ書き出して `migration-backups/` に保存してから作り直し、トランザクションで戻す

### 制約の強制手段

| 制約 | 担保方法 |
| :--- | :--- |
| Rust 3 クレート間の依存方向（`fp-studio-cli` の GUI 非依存、`fp-studio-core` の Tauri 非依存） | 構造で強制（Cargo ワークスペースの `Cargo.toml` 依存宣言） |
| WebView から OS / DB への権限境界 | 構造で強制（Tauri v2 の Capabilities と公開コマンドの明示登録） |
| Tauri コマンド登録とフロントエンド・Rust 間の IPC 契約 | テストで強制（モジュール間結合テストで定義済みコマンドの登録・呼び出しと JSON 形を検証） |
| Rust 算出ロジック・TS プレビュー算出・Excel 数式の同期 | テストで強制（Rust `proptest` + TS `fast-check` の境界値・性質テスト、および `export` テストの数式完全一致アサーション） |
| `domain/` の無依存、`commands/` の薄さ、`services/` の SQL 禁止、IFPUG 編集 UI の不在 | PR レビューで照合 |

## 技術スタック定義

| 区分 | 技術・製品 | バージョン / 制約 | 役割・選定理由 |
| :--- | :--- | :--- | :--- |
| デスクトップ基盤 | Tauri v2 | Rust Edition 2024、Cargo ワークスペース 3 クレート | OS 標準 WebView + Rust バックエンドで軽量配布と実 SQLite テスト・単体 CLI バイナリを両立（[ADR-012](adr/ADR-012-tauri-v2-three-crates.md)） |
| フロントエンド | Angular + TypeScript（Angular CLI でビルド） | Zoneless、`src/package.json` で固定 | 画面描画・状態管理（Signals・RxJS）・フォーム（Signal Forms）・入力中プレビュー算出（[ADR-014](adr/ADR-014-rust-core-and-ts-preview-sync.md)、[ADR-016](adr/ADR-016-frontend-angular-and-ngx-fluentui.md)） |
| UI コンポーネント | `@neko3cs/ngx-fluentui-angular` + `@fluentui/tokens` | Fluent 2（`@fluentui/react-components` v9 準拠） | 業務ツール向けの表・フォーム・ダイアログ品質とアクセシビリティ確保（[ADR-016](adr/ADR-016-frontend-angular-and-ngx-fluentui.md)） |
| データベース | SQLite（`rusqlite` `bundled`） | 静的リンク、スキーマ版数 `1.1.0` | オフライン完結・ネイティブ ABI 不一致の排除・実 SQLite 結合テスト（[ADR-013](adr/ADR-013-rusqlite-and-rust-xlsxwriter.md)） |
| Excel 出力 | `rust_xlsxwriter` | Rust 完結 | Node ランタイム不要で GUI / CLI 双方から数式入り `.xlsx` を生成（[ADR-005](adr/ADR-005-excel-export-formulas.md)、[ADR-013](adr/ADR-013-rusqlite-and-rust-xlsxwriter.md)） |
| 自動更新 | `tauri-plugin-updater` + GitHub Releases | Ed25519 署名付き `latest.json` | 配布インフラ不要で更新検知・改ざん検証・再起動適用を実現（[ADR-015](adr/ADR-015-tauri-plugin-updater-github-releases.md)） |
| 単一起動・外部リンク | `tauri-plugin-single-instance` / `tauri-plugin-opener` | Tauri v2 公式プラグイン | アプリ ID 単位の二重起動抑止と、既定ブラウザへの外部リンク委譲（[ADR-012](adr/ADR-012-tauri-v2-three-crates.md)） |

## 通信・データ・連携方式定義

データの意味・テーブル・カラム・制約は [specification.md](specification.md#dbデータ定義) および [内部のデータ構造と型](specification.md#内部のデータ構造と型) を、CLI・Excel・自動更新の入出力仕様は [I/F定義](specification.md#if定義) を参照する。ここでは保存・通信・連携の**方式**と理由を定める。

| 領域 | 採用方式 | 方針・制約 |
| :--- | :--- | :--- |
| フロントエンド ↔ バックエンド通信 | Tauri IPC（`@tauri-apps/api` の `invoke` / `listen`） | Tauri Capabilities で許可された範囲と明示登録コマンドのみ公開する。JSON は `camelCase` に統一する |
| DB 接続・アクセス | `rusqlite`（`bundled`）同期 API、WAL モード + 外部キー制約有効 | プロセスごとに接続を 1 本開き、終了時に閉じる。外部キー制約を有効にして `ON DELETE CASCADE` に削除を委ねる |
| トランザクション・排他制御 | 書き込み・初期化は `BEGIN IMMEDIATE`、読み取りは読み取りトランザクション | 1 操作に伴う複数書き込み（プロジェクト複製、機能の追加・編集・削除と更新日時更新）は 1 トランザクションにまとめ、途中失敗時は全取り消しする。同期 API のためトランザクション内に非同期処理を挟まない |
| 集計・設定解析 | アプリ側集計（`domain/`）、設定フォールバック解析（`repositories/` + `domain/`） | SQL の `SUM` を使わず `domain/` に集約する。設定の JSON 破損・欠損・型違いでも例外にせず既定値へフォールバックし、設定ビュー・算出・Excel 同梱表の 3 箇所で同じ補完関数を使う |
| GUI ↔ CLI 連携（外部変更検知） | 共有 SQLite + `PRAGMA data_version` ポーリング（250ms 間隔） | 他接続のコミットを検知したら `studio:data-changed` イベントを通知し、`AppStateService` が再読込・再試行を行う。新しい通知や GUI 操作により古くなった結果は適用しない（[ADR-010](adr/ADR-010-cli-gui-shared-sqlite-data-version.md)） |
| 更新フィード連携 | HTTPS GET（GitHub Releases `latest.json`）+ Ed25519 署名検証 | 唯一の外部通信であり業務データは送信しない。デバッグビルド（`cfg!(debug_assertions)`）では起動時の自動確認を抑止する（[ADR-015](adr/ADR-015-tauri-plugin-updater-github-releases.md)） |

### スキーマ移行方式

起動時に次の順で行う。**既存データを消さないこと**を最優先にした順序である。

1. テーブルが無ければ作る
2. 記録されたスキーマ版数を読む
3. 移行の要否を決める。版数が現在値と同じなら行わない。異なる場合は、データが 1 行でもあるか、版数が記録済みであるときだけ行う（初回起動の空の DB では行わない）
4. 移行する場合は、全テーブルの全行を読み出し、`migration-backups/migration-backup-<タイムスタンプ>.json` として書き出す。**バックアップを書き終えてからテーブルを触る**
5. 同じトランザクション内でテーブルを削除して作り直し、読み出した行を戻す
6. 現在の版数を記録する

- バックアップファイルは消さない
- 初期化・移行は、テーブルの作成、版数の確認、移行、版数の記録までを 1 つの書き込みトランザクションで実行する。途中で失敗した場合は DB の変更を取り消す
- 旧データから値を読み替える規則（生産性が数値として読めない行の扱い）は [specification.md](specification.md#旧形式データの引き継ぎ) を参照

## 運用・開発基盤定義

| 領域 | 構成・ツール / 方式 | 目的・制約・限界 |
| :--- | :--- | :--- |
| ビルド・パッケージング | Tauri CLI（`bundle.externalBin` で `fp-studio-cli` を同梱） | Windows（NSIS）、macOS（`.app` / `.dmg`）、Linux（deb / AppImage）を出力する。Snap は提供しない。`tauri::generate_context!` はビルド済みフロントエンド（`src/dist`）を必要とする |
| CI / 品質検証 | GitHub Actions（[test.yml](../.github/workflows/test.yml)）、ローカル [Makefile](../Makefile) | 権限は `contents: read`、外部 Actions はコミット SHA に固定する。品質ゲートの詳細基準は [tests.md](tests.md#品質ゲートと基準) を参照 |
| リリース配信 | GitHub Actions（[release.yml](../.github/workflows/release.yml)）、`release-*` タグ起点 | 全テスト通過後に OS 別にビルドし、署名ファイルと `latest.json` を draft リリースへ上げる。OS コード署名・公証は行わず、公開は人が手動で行う（[ADR-009](adr/ADR-009-github-actions-release-unsigned.md)、[ADR-015](adr/ADR-015-tauri-plugin-updater-github-releases.md)） |
| 製品サイト（LP） | `site/`（フレームワークやビルドを使わない静的 HTML）、GitHub Pages（[pages.yml](../.github/workflows/pages.yml)）、Terraform（[terraform/](../terraform/README.md)） | `main` で `site/` かワークフローが変わったときに公開する。DNS は `fp-studio.neko3cs.net` の `CNAME` だけを管理し、State を R2 の専用キーに分ける。Terraform は CI で実行せず、一時トークンを使ってローカルから適用する |

### 非機能要件の実現方式

各目標の定義は [requirements.md](requirements.md#非機能要件) を参照する。

| 非機能区分 | 実現方式 | 限界・前提 |
| :--- | :--- | :--- |
| 操作性 | 入力中の難易度・FP プレビューをフロントエンド内（`src/domain/fp.ts`）で即時算出し IPC 往復を待たない（[ADR-014](adr/ADR-014-rust-core-and-ts-preview-sync.md)）。プロジェクト選択・集計サマリー・機能入力・機能一覧を単一画面に収める | 10 秒以内の達成は実操作での確認に委ねる |
| オフライン完結・機密性 | 業務データの入出力先をローカル SQLite と利用者指定の `.xlsx` に限定する。WebView は Tauri Capabilities と明示登録コマンドのみ呼び出せる。外部リンクは `tauri-plugin-opener` で既定ブラウザへ委譲する | 通信が発生しないことの常時自動監視は持たず、設計・権限設定・レビューで担保する |
| 可搬性 | Tauri CLI で Windows / macOS / Linux 向けに配布物を生成する。`rusqlite`（`bundled`）で ABI 不一致を排除し、`PathBuf::join` / `path.join()` でパス差異を吸収する。WKWebView / WebView2 差は Fluent UI と標準 Flex/Grid・十分な余白で吸収する | Linux の GUI はベストエフォート配布（CLI はヘッドレス動作を保証）。WebView 間の描画差は実機確認が必要 |
| データ保全 | スキーマ変更時は全テーブルを JSON バックアップ後にトランザクション内で移行し、途中失敗時はロールバックする（[スキーマ移行方式](#スキーマ移行方式)） | 旧バージョン実データでの移行はリリース前の実機確認に委ねる |
| 見積り精度 | FP 算出を純粋関数として `fp-studio-core`（`domain/fp.rs`）と `src/domain/fp.ts` に隔離し、単体テスト・PBT（`proptest` / `fast-check`）と Excel 数式完全一致アサーションで 3 箇所同期を担保する | 実 Excel 上での再計算突合は自動化していない |

## コーディングルール定義

### ID の形式

- **内容**: プロジェクト ID・機能 ID には UUID v4 文字列（Rust の `uuid` クレート）を使う。
- **採用理由**: ローカル完結環境で衝突なく一意な識別子を採番し、プロジェクト複製時にも安全に新規 ID を発行するため。

### 日時の保存形式

- **内容**: 日時は ISO 8601 文字列（UTC）で保存し、DB の型は `TEXT` とする。
- **採用理由**: タイムゾーン差や OS 差の影響を受けず、文字列比較で時系列順（`updated_at` / `created_at` 降順）を一貫して扱えるため。

### 命名（DB・Rust・JSON）

- **内容**: DB カラム名と Rust フィールド名はスネークケース（`created_at`）とする。Tauri コマンドおよび CLI の JSON 入出力は `#[serde(rename_all = "camelCase")]` でキャメルケース（`createdAt`）に統一し、フロントエンドの TypeScript 型と一致させる。
- **採用理由**: 各言語の慣習を保ちつつ、IPC・CLI 境界でのキー名変換ミスを防ぐため。

### パス操作

- **内容**: Rust は `Path` / `PathBuf::join`、TypeScript は `path.join()` を使う。区切り文字 `/` を直書きしない。
- **採用理由**: Windows 環境での実行および CI テストでパス区切り文字の違いにより壊れるのを防ぐため。

### エラー伝播と利用者向け文言

- **内容**: `fp-studio-core` の `services/` が日本語メッセージを持つ `StudioError` を返し、Tauri コマンド経由でフロントエンドへ伝える。フロントエンドは `AppStateService` の `runAction` で捕捉してメッセージバーに表示し、フロントエンド側でメッセージを組み立て直さない。文面の正本は [specification.md](specification.md#エラー通知仕様) とする。
- **採用理由**: GUI と CLI で同じエラー理由を返せるようにし、エラー表示・処理中フラグの制御漏れを防ぐため。

### スタイルとコマンド契約

- **内容**: UI スタイルはコンポーネントの CSS に書き、色・余白は `@fluentui/tokens` の CSS カスタムプロパティ（`var(--colorNeutralBackground1)` など）を使って直値を書かない。Fluent コンポーネントは `@neko3cs/ngx-fluentui-angular/<名前>` のセカンダリエントリポイントから読み込む。フロントエンドの Tauri 呼び出しと型は `src/src/commands/` と `src/src/domain/fp.ts` に集約する。
- **採用理由**: テーマ一貫性と WKWebView / WebView2 間の描画安定性を保ち、IPC 契約の検証箇所を 1 箇所に閉じるため。

### テスト名

- **内容**: TypeScript の `describe` / `it` はすべて日本語の自然文で書き、入れ子の `describe` で機能・操作ごとに束ねる。Rust のテスト関数は検証対象と条件が読める関数名にする。
- **採用理由**: 詳細設計書を持たない代わりに、テストスイート自体を仕様書として読めるようにするため。

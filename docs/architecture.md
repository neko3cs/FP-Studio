# アーキテクチャ

「どの構造・制約で実現するか、なぜか」を定める文書。開発者と AI エージェントが**常時読む**。全体方針に加え、機能固有でも守るべき責務・制約・設計理由を置く。

利用者に見える動作は [specification.md](specification.md)、目的と受け入れ基準は [requirements.md](requirements.md)、テストの範囲・環境・品質ゲート・重点リスクは [tests.md](tests.md) に書く。**現在のクラス・関数の一覧や内部の呼び出し順序はこの文書に書かない。** 必要になったら、その時点のコードを読んで説明する（[ADR-010](#adr-010-詳細設計書を廃止し内部構造は必要時にコードから説明する)）。

## 全体構成と境界

GUI は Tauri v2（OS 標準 WebView 上の React フロントエンド + Rust バックエンド）で構成し、CLI も同じローカルの SQLite ファイルを使う。Rust 側は Cargo ワークスペースで `fp-studio-core`・`fp-studio-cli`・`src-tauri` の 3 クレートに分離する（[ADR-013](#adr-013-デスクトップ基盤を-electron-から-tauri-v2-へ移行しrust-を-3-クレートに分離する)）。

```mermaid
flowchart TB
    subgraph device["利用者のマシン（Windows / macOS / Linux）"]
        subgraph app["FP Studio（Tauri v2 アプリ）"]
            frontend["フロントエンド（WebView）<br/>React + Fluent UI"]
            tauri["Tauri GUI（src-tauri）<br/>コマンド・ダイアログ・プラグイン"]
        end
        cli["CLI（fp-studio-cli）<br/>単体 Rust バイナリ"]
        core["コアライブラリ（fp-studio-core）<br/>domain / database / repositories / services / export / update"]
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

データ格納先（Electron 版と互換の `FP Studio/` ディレクトリ）。

| OS | パス |
| :--- | :--- |
| macOS | `~/Library/Application Support/FP Studio/` |
| Windows | `~/AppData/Roaming/FP Studio/`（環境変数 `APPDATA` 優先） |
| Linux | `${XDG_CONFIG_HOME:-$HOME/.config}/FP Studio/` |

Linux では Tauri 既定の `XDG_DATA_HOME` ではなく `XDG_CONFIG_HOME` を使い、旧 Electron 版の既存データをそのまま引き継ぐ。同ディレクトリに DB 本体（`FP Studio.db`）とスキーマ移行時のバックアップ（`migration-backups/`）を置く。環境変数 `FP_STUDIO_APP_DATA_PATH` に絶対パスを設定すると格納先を差し替えられる（CLI の検証やサンプル実行で使用）。

### 不変条件・境界

このシステムで常に成り立つ約束。

**存在しないもの（意図的な不在）**

- **業務データを送る外部 API 呼び出しは存在しない。** 唯一の外部通信は更新フィードへのバージョン確認とパッケージ取得（[ADR-006](#adr-006-自動アップデートを-electron-updater-と-github-releases-で行う)、[ADR-016](#adr-016-自動アップデートを-tauri-plugin-updater-と-github-releaseslatestjsonへ移行する)）
- **難易度ルール・重み表を編集する UI は存在しない。** 復活させないこと（[ADR-007](#adr-007-難易度ルールと重み表を読み取り専用にする)）
- **VAF の計算は存在しない。** 合計は常に UFP（[ADR-002](#adr-002-ufp-のカウントに特化しvaf-を除外する)）
- **ログイン・権限・マルチユーザーは存在しない。** アクターは単一
- **フロントエンド（WebView）から SQLite への直接経路は存在しない。** DB は Tauri GUI の Rust バックエンドと CLI が共有し、両方とも `fp-studio-core` の同じサービス・リポジトリを経由する
- **CLI から WebView・GUI ライブラリへの依存は存在しない。** `fp-studio-cli` は `fp-studio-core` のみに依存し、ディスプレイサーバーや WebKitGTK なしで動作する

**計算に関する不変条件**

- **`fp-studio-core` の `analyze_function_point`（`domain/fp.rs`）が確定算出の唯一の正。** 保存値・集計・CLI の算出はすべてここを通す
- **例外はフロントエンドの入力中プレビュー（`src/domain/fp.ts`）と Excel 出力の数式の 2 箇所のみで、どちらも意図的な複製。** 計算規則を変更するときは必ず 3 箇所すべてを同期させる（[ADR-005](#adr-005-excel-出力は値ではなく数式で書き出す)、[ADR-015](#adr-015-確定算出の正本を-rust-コアに置き入力中プレビュー用の-typescript-算出をテストで同期する)）
- **DET は `<`、参照数は `<=` でバケット判定する。** `DifficultyRule.det` は `[中の開始値, 大の開始値]`、`reference` は `[小の上限, 中の上限]` と意味が違う。ここを揃えてしまうと境界値だけが静かにずれる
- **合計 UFP と概算工数は永続化しない。** 常に機能エントリから導出する。DB に集計値を持たせない
- **`difficulty` と `function_points` は入力値の変更に必ず追随する。** 入力を書き換えたのに派生値が古いまま、という状態を作らない

**データに関する不変条件**

- **プロジェクトを消せば、属する機能も消える**（`ON DELETE CASCADE`）。孤児レコードは存在しない
- **プロジェクト一覧は `updated_at` 降順、機能一覧は `created_at` 降順。** この並び順は仕様であり、実装都合で変えない
- **生産性は小数第2位に丸めて保存する。** プロジェクト個別値が無い／非数のときのみ `settings.defaultProductivity` にフォールバックする
- **`settings` テーブルの `difficultyRules` / `weightTable` は JSON 文字列。** 型のスキーマを変えるときは移行と、`repositories/settings_parsing.rs` の後方互換の扱いをセットで考える
- **スキーマ移行は既存データを消さない。** 版数が変わるときは全テーブルを JSON へ書き出して `migration-backups/` に保存してから作り直し、トランザクションで戻す

## 責務と依存方向

依存は常に**上から下へ**の一方向。逆流させない。

```mermaid
flowchart TB
    subgraph frontend["フロントエンド（src/src/）"]
        components["components / App"]
        hooks["hooks"]
        cmdclient["commands/ — Tauri invoke / listen 呼び出し"]
        tsfp["domain/fp.ts — 型と入力中プレビュー算出"]
    end

    subgraph tauriapp["Tauri GUI（src/src-tauri/）"]
        tcmd["commands/ — Tauri コマンド・保存ダイアログ"]
        plugins["plugins / watcher — 単一起動・更新・外部変更監視"]
    end

    subgraph clibin["CLI（src/crates/fp-studio-cli/）"]
        cli["cli/ — 引数解析・JSON 入出力"]
    end

    subgraph core["Core（src/crates/fp-studio-core/）"]
        service["services/ — 検証・業務ルール・組み立て"]
        repo["repositories/ — 永続化・設定解析"]
        database["database/ — SQLite 接続・移行・監視"]
        exporter["export/ — Excel 生成（rust_xlsxwriter）"]
        updater["update/ — 更新状態機械・トレイト"]
        domain["domain/ — 型・エラー・FP 算出ロジック"]
    end

    dbfile[("SQLite")]

    components --> hooks
    hooks --> cmdclient
    hooks -.-> tsfp
    cmdclient -->|Tauri IPC| tcmd
    tcmd --> service
    tcmd --> exporter
    tcmd --> updater
    plugins --> database
    plugins --> updater
    cli --> service
    cli --> exporter
    service --> repo
    repo --> database
    database --> dbfile

    service -.-> domain
    exporter -.-> domain
    repo -.-> domain
```

**層をまたぐ呼び出しのルール**

- フロントエンドは `commands/` 経由で `@tauri-apps/api` の `invoke` / `listen` を呼ぶ。Electron 時代のブリッジ層（`preload` / `contextBridge` / `window.fpStudio`）は持たない。コンポーネントから `invoke` を直接呼ばず、`useFpStudioApp` に集約する
- `src-tauri/src/commands/` は薄く保つ。業務ルールと検証は `fp-studio-core` の `services/` に置く
- `fp-studio-core` は Tauri・WebView・CLI 引数解析に依存しない。`services/` は SQL を直接書かず、`repositories/` 経由で永続化する
- `fp-studio-core` の `domain/` はどの層にも依存しない
- `fp-studio-cli` は `fp-studio-core` のみに依存し、`src-tauri` や GUI 関連クレートを一切参照しない
- 新しい機能は `fp-studio-core`（`domain` → `repositories` → `services`）→ `src-tauri/src/commands/`（および必要なら `fp-studio-cli`）→ フロントエンド（`commands/` → `hooks/` → `components/`）の順で実装する

### 責務の分担

別の実装へ置き換えても守る分担。現在のメソッド・フックの一覧はコードを参照する。

**Rust バックエンド・CLI（`fp-studio-core` / `src-tauri` / `fp-studio-cli`）**

| 責務 | 置き場所 | 守ること |
| :--- | :--- | :--- |
| Tauri コマンドの窓口 | `src-tauri/src/commands/` | 業務ルールを持たず、`fp-studio-core` へ渡すだけにする。**唯一の例外が Excel 出力**で、保存ダイアログの表示・キャンセル判定・ファイル書き込みの調整をここで行う |
| アプリ起動・プラグイン構成 | `src-tauri/src/lib.rs` | 単一起動プラグイン（`tauri-plugin-single-instance`）を他のプラグインより先に登録する。外部変更監視と自動更新（リリースビルドのみ）を起動する |
| CLI の窓口 | `crates/fp-studio-cli/` | 引数解析・ヘルプ出力・JSON 標準入出力と終了コードの変換だけを担う。業務処理は `fp-studio-core` へ委譲し、更新フィードへアクセスしない |
| 入力検証・派生値の確定・集計つき結果の組み立て | `crates/fp-studio-core/src/services/` | 検証はすべて保存より前に終える。難易度・FP は `domain/` に算出させ、ここで確定してから保存を依頼する。機能を操作したら必ずプロジェクトの更新日時も更新する |
| 永続化・設定解析 | `crates/fp-studio-core/src/repositories/` | SQL と設定 JSON の解析・フォールバックをここに閉じる。業務上の判断をしない |
| DB 接続・スキーマ移行・変更検知 | `crates/fp-studio-core/src/database/` | 接続初期化（WAL・外部キー）、バックアップ付き移行、書き込みトランザクション制御、`PRAGMA data_version` 監視を担う |
| 難易度・FP の算出と集計 | `crates/fp-studio-core/src/domain/` | どの層にも依存しない純粋な算出ロジック。確定値の唯一の正 |
| Excel ブックの生成 | `crates/fp-studio-core/src/export/` | `domain/` と同じ規則を Excel 数式として書き出す、意図的な複製（[ADR-005](#adr-005-excel-出力は値ではなく数式で書き出す)、[ADR-014](#adr-014-永続化を-rusqlitebundledに移行しexcel-出力を-rust_xlsxwriter-に移す)）。ファイルの保存先ダイアログを知らない |
| 自動更新の状態管理 | `crates/fp-studio-core/src/update/` と `src-tauri/` | アップデート状態を 1 箇所で保持し、変化のたびにウィンドウへ通知する。デバッグビルド（`cfg!(debug_assertions)`）では起動時の自動確認を抑止する。業務データに触れない |

**フロントエンド（`src/src/`）**

| 責務 | 守ること |
| :--- | :--- |
| Tauri コマンド・イベント呼び出し | `commands/` に集約する。コマンド名・引数・戻り値の型をここに閉じる |
| アプリ全体の状態と副作用 | プロジェクト一覧・選択中プロジェクト・設定・アップデート状態の保持と、`commands/` の呼び出しを 1 つのフック（`useFpStudioApp`）に集約する。コンポーネントから `commands/` や `invoke` を直接呼ばない |
| フォームの入力状態 | フォームごとの専用フックに分ける。入力値・プレビュー・送信可否・編集モードはフォーム側のフックが持ち、保存はアプリ全体のフックへ委ねる |
| ビューの切り替えとレイアウト | `App` が担う。業務上の状態を持たない |
| 想定外の例外 | 描画中の想定外の例外は `RendererErrorBoundary` が受け止め、画面全体が白くなる代わりに再読み込みできる表示へ切り替える |

- **プロジェクトと機能に対する操作の実行は、単一の窓口（`runAction`）を通す。** 処理中フラグを立てる、直前のエラー表示を消す、例外を捕捉してメッセージへ変換する、処理中フラグを下ろす、の 4 つをここに集約する。個々の操作で try/catch を書かない（利用者から見た動作は [specification.md](specification.md#処理中の操作可否とエラー表示)）。アップデートの確認・インストールと起動時の初期読み込みは、この窓口を通らない。アップデートの結果はアップデート状態として通知カードへ、初期読み込みの失敗はメッセージバーへ出す
- **入力中のプレビューは `src/domain/fp.ts` で即時算出し、保存時の確定は `fp-studio-core` で算出する。** 両者とも設定に保持された規則・重みを渡し、境界値・プロパティベーステストで結果の一致を担保する（[ADR-015](#adr-015-確定算出の正本を-rust-コアに置き入力中プレビュー用の-typescript-算出をテストで同期する)）

### 制約の強制手段

| 制約 | 担保方法 |
| :--- | :--- |
| Rust 3 クレート間の依存方向（`fp-studio-cli` の GUI 非依存、`fp-studio-core` の Tauri 非依存） | 構造で強制（Cargo ワークスペースの `Cargo.toml` 依存宣言） |
| WebView から OS / DB への権限境界 | 構造で強制（Tauri v2 の Capabilities と公開コマンドの明示登録） |
| Tauri コマンド登録とフロントエンド・Rust 間の IPC 契約 | テストで強制（結合テストで定義済みコマンドの登録・呼び出しと JSON 形を検証） |
| Rust 算出ロジック・TS プレビュー算出・Excel 数式の同期 | テストで強制（Rust `proptest` + TS `fast-check` の境界値・性質テスト、および `export` テストの数式完全一致アサーション） |
| `domain/` の無依存、`commands/` の薄さ、`services/` の SQL 禁止、IFPUG 編集 UI の不在 | PR レビューで照合 |

## 設計判断と理由（ADR）

**追記のみのログ。** 一度書いた決定内容は編集しない。決定が変わったら新しい番号の ADR を追記し、新旧の ADR を相互参照する。ADR 番号は決定した順（git 履歴上の実装順）に振っている。

### ADR-001: デスクトップアプリ（Electron）を選ぶ

> [ADR-013](#adr-013-デスクトップ基盤を-electron-から-tauri-v2-へ移行しrust-を-3-クレートに分離する) により Tauri v2 へ移行。

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

Web アプリではなく Electron 製デスクトップアプリとして作る。ビルドは `electron-vite` を使用する。

#### 背景（Context）

見積りデータは秘匿性が高く、インターネット接続なしで扱えることが要件である。かつ Windows / macOS 双方へ配布したい。

#### 影響（Consequences）

配布サイズと起動時間で不利になる。ネイティブモジュール（`better-sqlite3`）の ABI 管理という手間を引き受ける（[ADR-003](#adr-003-永続化は-sqlitebetter-sqlite3--drizzle-orm)）。

#### 他に検討したもの（Alternatives Considered）

- **Web アプリ**: サーバーを置くと業務データが利用者の管理外へ出る。ローカルファイル（SQLite・Excel）への直接アクセスも得られないため却下。
- **OS ネイティブ（WinUI / SwiftUI）**: 2プラットフォーム分の実装を個人開発で維持できないため却下。

### ADR-002: UFP のカウントに特化し、VAF を除外する

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

補正係数（VAF）とプロジェクト特性係数を扱わない。合計は UFP のみとする。

#### 背景（Context）

14 項目の補正は学習コストが高く、見積りのスピードを損なう。まず「標準どおりに数えられる」ことに価値を置いた。

#### 影響（Consequences）

自社見積りとの突き合わせは UFP 段階までに限られる。将来 VAF を足す場合も、**UFP の算出ロジックとは独立した掛け算のレイヤー**として組み込み、既存の見積り資産（UFP ベースの記録）に影響を与えないこと。

#### 他に検討したもの（Alternatives Considered）

- **フル FP 対応**: 初回リリースの範囲として大きすぎ、利用者に 14 項目の判断を強いるため却下。

### ADR-003: 永続化は SQLite（better-sqlite3 + Drizzle ORM）

> [ADR-014](#adr-014-永続化を-rusqlitebundledに移行しexcel-出力を-rust_xlsxwriter-に移す) により `rusqlite`（`bundled`）へ移行。

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

ローカルの SQLite ファイル 1 つに保存する。ドライバは `better-sqlite3`、クエリ構築は Drizzle ORM を使用する。

#### 背景（Context）

オフライン完結と、プロジェクト／機能の 1 対多を素直に扱えることが必要だった。同期 API のほうが Electron の Main プロセスで扱いやすい。

#### 影響（Consequences）

`better-sqlite3` はネイティブモジュールで、Electron 用にビルドされる（`electron-builder install-app-deps`）。そのため Vitest を動かす Node とは ABI が合わず、**DB クエリ層は単体テストできない**（[tests.md](tests.md#テストスコープ)）。

#### 他に検討したもの（Alternatives Considered）

- **JSON ファイル**: 集計と部分更新のたびに全体を読み書きすることになり、破損時の被害が大きいため却下。
- **クラウド DB**: 要件（オフライン・機密性）と正面から衝突するため却下。

### ADR-004: UI に Fluent UI React Components を使う

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

画面は React + `@fluentui/react-components` で作る。

#### 背景（Context）

見積り担当者が業務で使うツールであり、表・フォーム・ダイアログの品質と、キーボード操作・スクリーンリーダー対応が要る。

#### 影響（Consequences）

見た目が Fluent の様式に固定される。デザイントークン（`tokens.*`）に沿わないスタイルは書きづらい。

#### 他に検討したもの（Alternatives Considered）

- **自前コンポーネント**: アクセシビリティを自力で満たすコストが高いため却下。
- **汎用 CSS フレームワーク**: デスクトップアプリらしい情報密度の高い表・ダイアログが不足するため却下。

### ADR-005: Excel 出力は値ではなく数式で書き出す

> [ADR-014](#adr-014-永続化を-rusqlitebundledに移行しexcel-出力を-rust_xlsxwriter-に移す) により実装を `rust_xlsxwriter` へ移し、[ADR-015](#adr-015-確定算出の正本を-rust-コアに置き入力中プレビュー用の-typescript-算出をテストで同期する) により同期対象を Rust コア・TypeScript プレビュー・Excel 数式の 3 箇所に拡張。

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

難易度・FP・合計を固定値ではなく Excel 数式（`LET` / `INDEX` / `MATCH`）として出力し、難易度ルールと重み表をブックに同梱する。

#### 背景（Context）

出力後に Excel 上で DET を調整して感触を見たい、という使われ方が想定される。値だけを書き出すと、そこから先は標準準拠が保証されない。

#### 影響（Consequences）

**算出ロジックが TypeScript と Excel 数式の 2 箇所に存在する。** 片方だけ直すと静かに食い違う（`AGENTS.md` の Gotchas 参照）。数式は `project-excel.test.ts` の完全一致アサーションで固定し、計算規則を変えるときは必ず両方を直す。

#### 他に検討したもの（Alternatives Considered）

- **計算済みの値のみ出力**: ブックが「そのときのスナップショット」に留まり、編集すると壊れるため却下。

### ADR-006: 自動アップデートを electron-updater と GitHub Releases で行う

> [ADR-016](#adr-016-自動アップデートを-tauri-plugin-updater-と-github-releaseslatestjsonへ移行する) により `tauri-plugin-updater` へ移行。

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

`electron-updater` を使い、更新フィードを GitHub Releases（`neko3cs/FP-Studio`）に置く。

#### 背景（Context）

個人開発で配布インフラを持たずに Windows / macOS へ更新を届けたい。

#### 影響（Consequences）

これが唯一の外部通信になる。**業務データは一切送らない**という境界を保つこと。確認処理で Main プロセスをブロックしない。

#### 他に検討したもの（Alternatives Considered）

- **手動ダウンロード案内のみ**: 更新が行き渡らないため却下。
- **自前の配信サーバー**: 運用負荷に見合わないため却下。

### ADR-007: 難易度ルールと重み表を読み取り専用にする

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

難易度ルールと重み表を編集する UI を持たない。設定画面では参照表示のみとする。

#### 背景（Context）

一度は編集 UI を実装したが、Issue #1 で意図的に差し戻した。独自値を許すと「IPA/IFPUG 標準に準拠していること」というプロダクトの中核価値が崩れ、本来解決したかった属人化を自ら持ち込むことになる。

#### 影響（Consequences）

企業独自の重み表を使いたい要求には応えられない。将来マスター管理を入れる場合も、IPA 標準値をデフォルトとして残し、**標準準拠の見積りと企業カスタム値の見積りを区別できる**ことを条件とする。`settings` テーブルは既に `difficultyRules` / `weightTable` を JSON で保持しており、基盤だけは残っている。

#### 他に検討したもの（Alternatives Considered）

- **編集 UI を残す**: 標準準拠と非標準テーラリングが同じ画面に同居し、見積り値がどちらの規則で出たのか判別できなくなるため却下。

### ADR-008: 設計ドキュメントの図を draw.io から Mermaid へ移す

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

設計ドキュメントの図はすべて Markdown 内の Mermaid で書く。`.drawio` と書き出し `.png` の運用をやめる。

#### 背景（Context）

draw.io 形式は差分が読めず、図を直すたびに PNG を書き出して 2 ファイルを揃える必要があった。片方だけ更新されて図と説明がずれる。

#### 影響（Consequences）

Mermaid はユースケース図をネイティブに描けないため、フローチャートで代用する。込み入ったレイアウトの細かい制御はできない。

#### 他に検討したもの（Alternatives Considered）

- **draw.io 継続**: レビューで図の変更点を確認できないため却下。
- **画像を手描き**: 更新されなくなるため却下。

### ADR-009: リリースを GitHub Actions で行い、当面はコード署名しない

> [ADR-016](#adr-016-自動アップデートを-tauri-plugin-updater-と-github-releaseslatestjsonへ移行する) により成果物と更新情報の生成を Tauri CLI へ移行（OS コード署名をしない方針と draft 運用は継続）。

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

`release-*` タグの push を起点に、[Release ワークフロー](../.github/workflows/release.yml) が Windows / macOS / Linux それぞれのランナーでパッケージングし、`electron-builder --publish always` で GitHub Releases の draft に成果物と更新情報（`latest*.yml`・`.blockmap`）を上げる。公開（draft 解除）は手動で行う。コード署名・公証は行わない。

#### 背景（Context）

手動アップロードでは `latest*.yml` が添付されず、[ADR-006](#adr-006-自動アップデートを-electron-updater-と-github-releases-で行う) の自動更新が機能していなかった。`better-sqlite3` はネイティブモジュールのためクロスビルドできず、OS ごとのランナーが必要。署名証明書（Apple Developer Program、Windows のコード署名証明書）は費用がかかるため個人開発の現段階では見送る。

#### 影響（Consequences）

未署名のため、Windows では初回起動時に SmartScreen の警告が出る（自動更新は動く）。macOS では Gatekeeper の許可操作が必要で、**Squirrel.Mac が署名を要求するため自動更新は動かない**。署名を導入するときは新しい ADR を足し、シークレット登録と `mac.notarize` / `win.sign` の設定を追加する。成果物名はスペースを含む `productName` ではなく `name`（`fp-studio`）を使い、GitHub 上のファイル名と `latest*.yml` の URL を一致させる。

#### 他に検討したもの（Alternatives Considered）

- **手動ビルドとアップロードの継続**: 更新情報の添付漏れが起きるため却下。
- **タグ名を electron-builder 既定の `vx.y.z` に変える**: 既存の `release-x.y.z` と並びが崩れる。`tagNamePrefix` で接頭辞を合わせられるため変える理由がない。
- **最初から署名する**: 費用に見合う利用者規模がまだないため却下。

### ADR-010: 詳細設計書を廃止し、内部構造は必要時にコードから説明する

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

詳細設計書（`docs/design.md`）を廃止し、設計文書を `requirements.md` / `specification.md` / `architecture.md` の3つにする。情報は更新頻度ではなく性質で分ける。利用者に見える動作・データ・入出力は仕様へ、責務の分担・依存の制約・設計理由・検証上の知識はアーキテクチャへ置く。現在のメソッド一覧・フック一覧、関数呼び出しを逐次追うシーケンス図、Excel ブックの内部組み立て順は保守対象の文書に持たず、必要になった時点のコードを読んで説明する。

#### 背景（Context）

詳細設計書には、現在の内部構造の写しと、仕様・設計判断・検証上の知識が混在していた。構造の写しは実装のたびに古くなり、アップデートの状態遷移の説明など、コードと食い違う記述がすでに生じていた。一方で、同じ文書にしか無い約束と理由（Excel 数式との同期、更新日時を必ず更新する理由、設定の復旧、スキーマ移行の手順、機能ごとのテスト観点）があり、文書ごと捨てることはできなかった。

#### 影響（Consequences）

- 常設の構造説明を保守する負担が無くなる。内部構造の説明は、対象コミットと確認範囲を添えた参考説明として都度作り、設計文書には加えない
- 設計の理由はコードから読み取れない。責務・制約・理由は、機能固有のものでもこの文書に書き続ける必要がある
- 利用者に見える動作を変えるときは仕様を、責務・制約・検証方針を変えるときはこの文書を更新する。更新先に迷う記述は、達成目標・期待動作・実現方式のどれを決めているかで分ける

#### 他に検討したもの（Alternatives Considered）

- **詳細設計書をそのまま削除する** — 更新日時の意図、Excel 出力の約束、設定の復旧、検証上のリスクが失われる
- **全文を `architecture.md` へ連結する** — 仕様と内部説明の混在が残る
- **古い詳細設計書を参考資料として残す** — すでに状態遷移の説明に食い違いがあり、古い前提で読まれる危険が残る

### ADR-011: CLI と GUI は SQLite を共有し、コミット済みの変更を検知する

> [ADR-013](#adr-013-デスクトップ基盤を-electron-から-tauri-v2-へ移行しrust-を-3-クレートに分離する) により CLI の実行基盤を純粋な Rust バイナリへ移行（SQLite 共有と `PRAGMA data_version` による変更検知は継続）。

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

CLI は同梱 Electron の `ELECTRON_RUN_AS_NODE` モードで専用エントリーポイントを実行する。GUI の起動状態に関係なく同じサービス、リポジトリ、Excel 生成、SQLite ファイルを使う。CLI は更新フィードへアクセスしない。GUI は同じ接続上の SQLite `PRAGMA data_version` を 250 ミリ秒ごとに確認し、他の接続のコミットを検知したら Renderer に通知する。Renderer は GUI 内の処理が終わってからデータを取得し直す。書き込み操作と初期化は `BEGIN IMMEDIATE` で直列化し、一覧・詳細・Excel に使うデータは読み取りトランザクション内で取得する。

#### 背景（Context）

起動中の GUI へ結果を反映しながら、GUI ウィンドウや更新通信を伴わない非対話実行と、Electron 向けのネイティブ ABI が必要だった。

#### 影響（Consequences）

CLI 用のランチャーを同梱し、配布ビルドで Electron の RunAsNode fuse を有効に保つ。GUI の単一起動ロックは GUI 起動に適用し、CLI の書き込みは SQLite のロックに従う。変更の表示にはポーリング間隔と再読込にかかる時間が加わる。

#### 他に検討したもの（Alternatives Considered）

起動済み GUI へのローカル IPC 転送は、GUI の起動・終了と競合する接続処理や、GUI 不在時の別経路が必要になる。一方、SQLite の変更検知を使えば、接続先の探索やローカル IPC サーバーを設けずに同じ書き込み経路を使える。

### ADR-012: CLI の起動を各 OS 向けのネイティブランチャーに任せる

> [ADR-013](#adr-013-デスクトップ基盤を-electron-から-tauri-v2-へ移行しrust-を-3-クレートに分離する) により単体 Rust バイナリ `fp-studio-cli` へ置き換え。

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

ADR-011 で定めた CLI の起動経路に、OS ごとのネイティブランチャーを使う。ランチャーは Rust の標準ライブラリだけで作り、Electron の配布物と同じ OS・CPU アーキテクチャ向けにビルドする。ランチャーは同梱の実行環境と CLI エントリーポイントを、自身がインストールされた場所を基準に解決する。子プロセスをシェル経由で起動せず、同梱 Electron を `ELECTRON_RUN_AS_NODE` モードで実行する。業務処理とデータアクセスは既存の Electron 向けサービス層が受け持つ。

Windows のランチャーはコンソールサブシステムでビルドし、子プロセスの終了を待って結果を呼び出し元へ返す。macOS と Linux では、ランチャーのプロセスを同梱 Electron に置き換え、標準ストリームとシグナルの扱いを引き継ぐ。GUI と CLI が独立して起動しても、同じ保存先の整合性は SQLite のトランザクションで守る。

#### 背景（Context）

自動処理から呼び出す際に OS ごとのシェルスクリプトや PowerShell の引数渡しに依存すると、文字列の保持と実行結果の取得を環境ごとに確かめる必要がある。一方で、CLI には Electron 向けネイティブモジュールとの ABI 互換性と、Linux で画面サーバーを使わずに起動できることが必要である。

#### 影響（Consequences）

配布対象と同じ OS・CPU アーキテクチャのランチャーを、固定した Rust ツールチェーンで配布ビルド前に作成する。配布形式ごとの同梱には `electron-builder` を使い、対応するランチャーが欠落した成果物は配布しない。利用者側の実行環境は同梱物で完結する。CLI を提供する Linux 配布形式は deb と AppImage とし、Snap のデスクトップ起動は既存の Snap 配布経路を使う。

#### 他に検討したもの（Alternatives Considered）

- GUI 実行ファイルの引数で CLI に分岐する案には、Windows の GUI サブシステムで終了待ちと標準ストリームを扱うための追加設計が必要になる。Linux では、通常の Electron 起動が画面サーバーへ接続する前に分岐できることも保証する必要がある。
- FP 計算・Excel 出力・保存処理を別言語の CLI に移す案は、算出規則の共有と既存 DB の互換性の再検証が必要になる。ランチャーだけをネイティブ化すれば、配布時の入口を変えて既存の処理を再利用できる。

### ADR-013: デスクトップ基盤を Electron から Tauri v2 へ移行し、Rust を 3 クレートに分離する

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

[ADR-001](#adr-001-デスクトップアプリelectronを選ぶ) の Electron 基盤と [ADR-011](#adr-011-cli-と-gui-は-sqlite-を共有しコミット済みの変更を検知する)・[ADR-012](#adr-012-cli-の起動を各-os-向けのネイティブランチャーに任せる) の `ELECTRON_RUN_AS_NODE` + ネイティブランチャー構成を廃止し、Tauri v2（Rust バックエンド + React / Fluent UI フロントエンド）へ移行する。[ADR-004](#adr-004-ui-に-fluent-ui-react-components-を使う) の Fluent UI React Components は継続使用する。

- フロントエンドは Electron 由来のブリッジ層（`preload` / `contextBridge` / `window.fpStudio` / `IPC_CHANNELS`）を廃止し、`@tauri-apps/api` の `invoke` / `listen` を `commands/` 経由で直接呼ぶ。
- Rust バックエンドは `src/Cargo.toml` の Cargo ワークスペースで以下の 3 クレートに分離する。
  - `crates/fp-studio-core`: UI・CLI・Tauri 非依存の純粋 Rust コア（`domain` / `database` / `repositories` / `services` / `export` / `update` / `app_paths`）。
  - `crates/fp-studio-cli`: `fp-studio-core` のみに依存する単体 CLI バイナリ（`fp-studio-cli`）。WebView や GUI ライブラリに依存しない。配布物へは Tauri の `bundle.externalBin` で同梱する。
  - `src-tauri`: Tauri コマンド・保存ダイアログ・プラグイン・外部変更監視を束ねる薄い GUI クレート。
- 対象プラットフォームは macOS / Windows を前提とし、Linux は動作すれば十分とする。OS 標準 WebView の差異（macOS WKWebView と Windows WebView2）は、余白に余裕を持たせ、Fluent UI と標準 Flex/Grid に任せる方針で吸収する。
- 単一起動の制御には `tauri-plugin-single-instance` を用いる（アプリ ID 単位での制御となる）。

#### 背景（Context）

Electron 構成には、`better-sqlite3` の ABI 不一致により DB 層を単体テストできない問題（[ADR-003](#adr-003-永続化は-sqlitebetter-sqlite3--drizzle-orm)）、`ELECTRON_RUN_AS_NODE` と OS 別ネイティブランチャーを維持する複雑さ（[ADR-012](#adr-012-cli-の起動を各-os-向けのネイティブランチャーに任せる)）、`preload` / `contextBridge` のボイラープレートという保守上の課題があった。Tauri v2 と GPUI の両方でフル機能プロトタイプを作成して比較した結果、継続的な保守容易性と Electron 課題の解消バランスから Tauri v2 を採用した。

#### 影響（Consequences）

- `fp-studio-cli` が単体の Rust バイナリになり、Electron の RunAsNode やランチャーが不要になる。Linux のヘッドレス環境でも WebKitGTK や画面サーバーなしで CLI を実行できる。
- `bundle.externalBin` で同梱するため、Windows / macOS / Linux ともにバイナリ名は `fp-studio-cli`（Windows は `fp-studio-cli.exe`）に統一され、GUI 実行ファイルと同じ階層へ配置しても衝突しない。
- `tauri-plugin-single-instance` はデータ格納先（`FP_STUDIO_APP_DATA_PATH`）ごとではなくアプリ ID ごとに単一起動を判定する。
- macOS WKWebView が WebDriver 非対応のため、GUI の自動 E2E 検証は Vite + Tauri IPC モックと `cargo test` 側結合テストの分担に変わる（[tests.md](tests.md)）。
- Windows の WebView2 と macOS の WKWebView 間の描画差は、実機確認で担保する必要がある。
- 配布形式は Windows が NSIS インストーラー、macOS がアプリバンドル（`.app`、配布は `.dmg`）、Linux が deb と AppImage になる。Electron 版で提供していた Snap は提供しない。

#### 他に検討したもの（Alternatives Considered）

- **Electron 継続**: ネイティブ ABI 管理、RunAsNode + ランチャー、IPC ブリッジの保守負荷が残るため却下。
- **GPUI への全面移行（プロトタイプで比較）**: `fluentui-tokens` + `gpui-fluentui` を自作する 5 クレート構成でプロトタイプを作成した。GPU 自前描画で OS WebView 差異が無い利点はあるものの、GPUI 0.3 系の破壊的変更への追随と Fluent 2 コンポーネント群の自作・保守負荷が個人開発に対して重すぎるため見送った。なお、プロトタイプで得た Core / CLI / GUI のクレート分離の知見を Tauri v2 側へ取り込んだ。
- **Tauri 単一クレート構成**: `src-tauri` 内に CLI バイナリを同居させると、CLI ビルドにも Tauri や Linux WebKitGTK 等の GUI 依存が引き込まれるため、3 クレートに分離した。

### ADR-014: 永続化を rusqlite（bundled）に移行し、Excel 出力を rust_xlsxwriter に移す

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

[ADR-003](#adr-003-永続化は-sqlitebetter-sqlite3--drizzle-orm) の `better-sqlite3` + Drizzle ORM を廃止し、`fp-studio-core` で `rusqlite`（`bundled` フィーチャー）を用いてローカル SQLite にアクセスする。Excel 出力（[ADR-005](#adr-005-excel-出力は値ではなく数式で書き出す)）の実装は `rust_xlsxwriter` へ移し、既存と同じ 4 シート構成・数式（`LET` / `INDEX` / `MATCH`）を出力する。

物理スキーマ（4 テーブル・スキーマ版数 `1.1.0`）とデータ格納先（Electron 版と同じ `FP Studio/`）は維持し、既存データをそのまま引き継ぐ。

#### 背景（Context）

[ADR-013](#adr-013-デスクトップ基盤を-electron-から-tauri-v2-へ移行しrust-を-3-クレートに分離する) でバックエンドと CLI を Rust へ移すにあたり、ネイティブ ABI 不一致を解消して実 SQLite を直接 `cargo test` で検証できるようにする必要があった。また、Excel 出力を Node ランタイムなしで GUI・CLI 双方から呼び出せるようにするため、Rust 完結の生成手段が必要だった。

#### 影響（Consequences）

- `rusqlite`（`bundled`）により SQLite が静的リンクされ、OS 同梱の SQLite バージョン差や Electron ABI 不一致が無くなる。リポジトリ層・スキーマ移行・トランザクション・外部変更検知を実 SQLite に対して `cargo test` で直接テストできる。
- ORM を使わず明示的な SQL で読み書きするため、カラム対応やトランザクション制御は `repositories/` と `database/` で直接管理する。
- Excel 数式の一致検証は、`rust_xlsxwriter` で生成した `.xlsx` をテストコード内で展開（`zip` + `roxmltree`）し、数式文字列の完全一致をアサートして担保する。

#### 他に検討したもの（Alternatives Considered）

- **sqlx**: 非同期ランタイム前提であり、ローカル単一ファイル SQLite を同期トランザクションで扱う本アプリには過剰なため却下。
- **Excel 出力のみ TypeScript（ExcelJS）を残す**: CLI やバックエンドから実行するために Node 実行環境が必要になり、Rust 移行の利点を損なうため却下。

### ADR-015: 確定算出の正本を Rust コアに置き、入力中プレビュー用の TypeScript 算出をテストで同期する

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

難易度・FP・集計の確定算出の正本は `fp-studio-core`（`domain/fp.rs`）に置く。一方で、GUI の機能入力フォームにおける入力中リアルタイムプレビューのために、フロントエンドにも TypeScript の算出関数（`src/domain/fp.ts`）を残す。計算規則を変更するときは、`domain/fp.rs`・`src/domain/fp.ts`・Excel 数式（[ADR-005](#adr-005-excel-出力は値ではなく数式で書き出す)）の 3 箇所を必ず同時に更新し、それぞれの境界値テストとプロパティベーステストで一致を担保する。

#### 背景（Context）

入力中のキーストロークごとに Tauri コマンドを非同期呼び出しする構成にすると、非同期状態の管理や入力追い越し対策、フォームフック単体テストでのコマンドモックが必要になる。一方、FP Studio の IFPUG 難易度ルールと重み表は読み取り専用（[ADR-007](#adr-007-難易度ルールと重み表を読み取り専用にする)）であり、算出規則の変更頻度は極めて低い。

#### 影響（Consequences）

- フォーム入力中のプレビューが IPC 往復なしで同期的に即時表示され、操作性要件（10 秒以内の登録）とフォームフックの単純な単体テスト・変異テストを維持できる。
- 算出ロジックが Rust コア・TypeScript プレビュー・Excel 数式の 3 箇所に存在する。境界条件（DET は `<`、参照数は `<=`）が食い違わないよう、Rust（`proptest`）と TypeScript（`fast-check`）の双方で境界値と性質を検証し続ける必要がある。

#### 他に検討したもの（Alternatives Considered）

- **フロントエンドの算出を廃止し、プレビューも Tauri コマンドで呼ぶ**: 算出実装を Rust と Excel 数式の 2 箇所に抑えられる利点があるが、入力ごとの非同期通信・レースコンディション制御・テスト時のモック増加というコストが生じるため、変更頻度の低い算出規則に対しては過大と判断して見送った。

### ADR-016: 自動アップデートを tauri-plugin-updater と GitHub Releases（latest.json）へ移行する

#### ステータス（Status）

Accepted

#### 意思決定内容（Decision）

[ADR-006](#adr-006-自動アップデートを-electron-updater-と-github-releases-で行う) の `electron-updater` を廃止し、`tauri-plugin-updater` と GitHub Releases の更新マニフェスト（`latest.json`）で自動アップデートを行う。

- Tauri アップデーター用の Ed25519 署名鍵ペアを生成し、公開鍵を `tauri.conf.json` の `plugins.updater.pubkey` に、秘密鍵を GitHub Actions のシークレットに設定してリリース成果物と `latest.json` に署名する。OS のコード署名・公証（Apple Developer / Windows Authenticode）は [ADR-009](#adr-009-リリースを-github-actions-で行い当面はコード署名しない) と同様に当面行わない。
- Windows（およびベストエフォートの Linux AppImage）は自動ダウンロードと「今すぐインストール」による再起動適用を行う。macOS は OS 未署名のため自動ダウンロードせず `manual` 状態で GitHub Releases ページを案内する。
- デバッグビルド（`cfg!(debug_assertions)`）では起動時の自動更新チェックを抑止する。
- ダウンロード済みの更新は利用者が「今すぐインストール」を押したときだけ適用し、アプリ終了時の暗黙インストールは行わない。
- 旧 Electron 版（`latest*.yml`）から Tauri 版（`latest.json`）への自動更新は不可とし、切り替え版のみ GitHub Releases からの手動インストールとする（既存ローカルデータはそのまま引き継ぐ）。

#### 背景（Context）

Tauri v2 移行に伴い `electron-updater` を継続利用できない。`tauri-plugin-updater` は更新の改ざん検知のために独自の Ed25519 署名を必須としているが、鍵ペアの生成は無料で OS コード署名証明書とは独立している。また、デバッグ起動時に未公開の `latest.json` へ問い合わせてエラー通知カードが出る問題を防ぐ必要があった。

#### 影響（Consequences）

- リリースワークフローは Tauri CLI により成果物・署名ファイル・`latest.json` を生成し、GitHub Releases の draft にアップロードする（[ADR-009](#adr-009-リリースを-github-actions-で行い当面はコード署名しない) の draft 確認と手動公開の運用は維持する）。
- Electron 版の利用者は Tauri 版への初回移行時のみ手動入れ替えが必要になる。移行後は Tauri 版同士で自動更新が機能する。
- 更新フィードへの通信は引き続き唯一の外部通信であり、業務データは一切送信しない。

#### 他に検討したもの（Alternatives Considered）

- **自動アップデートを廃止し手動案内のみにする**: Windows 利用者への更新配布が滞るため却下。
- **Electron 版向けに `latest*.yml` も並行生成して自動移行を試みる**: インストーラー形式や配置先が異なるため安全性と検証コストが見合わず却下。

## 永続化・整合性・移行

データの意味と利用者から見た結果は [specification.md](specification.md#データ定義) および「業務ルール」を参照。ここには保存方式と、その理由を置く。

### 物理スキーマ

SQLite のファイル1つに4テーブルを置く。接続時に WAL モードと外部キー制約を有効にする。外部キー制約を有効にしないと `ON DELETE CASCADE` が働かない。

| テーブル | カラム | 型・制約 |
| :--- | :--- | :--- |
| `projects` | `id` | `TEXT` 主キー（UUID） |
| | `name` | `TEXT NOT NULL` |
| | `description` | `TEXT NOT NULL DEFAULT ''` |
| | `created_at` / `updated_at` | `TEXT NOT NULL`（ISO 8601） |
| | `productivity` | `REAL NOT NULL DEFAULT 1` |
| `function_entries` | `id` | `TEXT` 主キー（UUID） |
| | `project_id` | `TEXT NOT NULL`、`projects(id)` への外部キー、`ON DELETE CASCADE` |
| | `name` | `TEXT NOT NULL` |
| | `function_type` | `TEXT NOT NULL`（`EI` / `EO` / `EQ` / `ILF` / `EIF`） |
| | `det` / `reference_count` | `INTEGER NOT NULL` |
| | `difficulty` | `TEXT NOT NULL`（`Low` / `Average` / `High`） |
| | `function_points` | `INTEGER NOT NULL` |
| | `note` | `TEXT NOT NULL DEFAULT ''` |
| | `created_at` / `updated_at` | `TEXT NOT NULL`（ISO 8601） |
| `settings` | `key` | `TEXT` 主キー（`defaultProductivity` / `difficultyRules` / `weightTable`） |
| | `value` | `TEXT NOT NULL`。数値の文字列表現、または JSON 文字列 |
| | `updated_at` | `TEXT NOT NULL`（ISO 8601） |
| `schema_version` | `id` | `INTEGER` 主キー。常に `1`（1行だけを許す） |
| | `version` | `TEXT NOT NULL`。スキーマ版数 |
| | `updated_at` | `TEXT NOT NULL`（ISO 8601） |

機能種別・難易度の区分と、DET・参照数の下限はアプリ側（型と `services/` の検証）で守る。DB の CHECK 制約にはしていない。

### アクセスの方針

- **同期 API を使う。** `rusqlite` は同期呼び出しで、`services/` と `repositories/` も同期で書く。フロントエンドから見た非同期性は Tauri コマンド（IPC）由来であって、DB 由来ではない
- **接続はプロセスごとに 1 本開き、終了時に閉じる。** GUI は起動時に `tauri-plugin-single-instance` でアプリ単位の二重起動を抑止し、起動済みのウィンドウを前面へ復元する
- **プロジェクト削除は外部キーの `ON DELETE CASCADE` に任せる。** 機能を個別に消す処理を重ねて書かない
- **外部変更は、現在の GUI 操作や選択に対して結果が有効な場合に表示する。** `DataVersionWatcher` が 250 ミリ秒ごとに `PRAGMA data_version` を確認し、他プロセス（CLI 等）のコミットを検知したら `studio:data-changed` イベントをフロントエンドへ送る。通知を受けた `useFpStudioApp` が再読込と再試行を担当し、新しい通知や GUI 操作によって古くなった結果を適用しない
- **集計はアプリ側で行う。** SQL に `SUM` を書かず、取得した機能の一覧を `fp-studio-core` の `domain/` の集計関数へ渡す。算出規則を 1 箇所に集めるための意図的な選択で、想定件数（1 プロジェクトあたり数十〜数百件）ではこれで十分。件数の前提が変わったら見直す
- **設定はキーと値のテーブルから読み、型のある設定へ組み立てる。** 値が JSON として壊れている・欠けている・型が違う場合は既定値へフォールバックし、例外にしない。設定が読めないだけでアプリが起動不能になることを避けるため
- **難易度ルールと重みの形の検証と、標準値での補完は `fp-studio-core` の `domain/` に置く。** 設定の読み取り・難易度と FP の算出・Excel に同梱する表の 3 箇所が同じ関数を使う。読み取った設定は、全 Function Type・全難易度がそろった補完後の値として返す。補完の規則が場所ごとに食い違うと、設定ビューの表示・算出結果・Excel の表が一致しなくなるため

### トランザクションと整合性

- **1 つの操作に伴う書き込みは、1 つのトランザクションにまとめる。** プロジェクトの複製（プロジェクト 1 行と機能の全行）、機能の追加・編集・削除（機能の行とプロジェクトの更新日時）が複数の書き込みを伴う。途中で失敗したら、その操作の書き込みをすべて取り消す。複製の途中で失敗して、機能の欠けたプロジェクトが残ることを防ぐため
- 書き込み操作と初期化は `BEGIN IMMEDIATE` で直列化し、一覧・詳細・Excel に使うデータは読み取りトランザクション内で取得する。`services/` が SQL を書かないという分担は変えない。同期 API のため、トランザクションの中で非同期処理を挟まない
- スキーマ移行時のデータ復元も 1 つのトランザクションで行う（[スキーマ移行](#スキーマ移行)）

### スキーマ移行

起動時に次の順で行う。**既存データを消さないこと**を最優先にした順序である。

1. テーブルが無ければ作る
2. 記録されたスキーマ版数を読む
3. 移行の要否を決める。版数が現在値と同じなら行わない。異なる場合は、データが1行でもあるか、版数が記録済みであるときだけ行う（初回起動の空の DB では行わない）
4. 移行する場合は、全テーブルの全行を読み出し、`migration-backups/migration-backup-<タイムスタンプ>.json` として書き出す。**バックアップを書き終えてからテーブルを触る**
5. 同じトランザクション内でテーブルを削除して作り直し、読み出した行を戻す
6. 現在の版数を記録する

- バックアップファイルは消さない
- 初期化・移行は、テーブルの作成、版数の確認、移行、版数の記録までを1つの書き込みトランザクションで実行する。途中で失敗した場合は DB の変更を取り消す
- 旧データから値を読み替える規則（生産性が数値として読めない行の扱い）は [specification.md](specification.md#旧形式データの引き継ぎ) を参照

## 共通実装規約

| 対象 | 規約 |
| :--- | :--- |
| ID | UUID v4 文字列（Rust の `uuid` クレート） |
| 日時 | ISO 8601 文字列（UTC）で保存。DB の型は `TEXT` |
| 命名（DB・Rust・JSON） | DB カラム名と Rust フィールド名はスネークケース（`created_at`）。Tauri コマンドおよび CLI の JSON 入出力は `#[serde(rename_all = "camelCase")]` でキャメルケース（`createdAt`）に統一し、フロントエンドの TypeScript 型と一致させる |
| パス操作 | Rust は `Path` / `PathBuf::join`、TypeScript は `path.join()` を使う。区切り文字 `/` を直書きすると Windows 環境のテスト・実行で壊れる |
| エラー伝播 | `fp-studio-core` の `services/` が日本語のメッセージを持つ `StudioError` を返す。Tauri コマンド経由でフロントエンドへ伝わり、`useFpStudioApp` の `runAction` が捕捉してメッセージバーに出す。フロントエンド側でメッセージを組み立て直さない |
| 利用者向け文言 | 日本語とする。文面の正は [specification.md](specification.md#エラー通知仕様) とする |
| スタイル | Fluent UI の `makeStyles` と `tokens.*`。色・余白の直値を書かない。WKWebView / WebView2 間の差異を吸収するため、余白に余裕を持たせ標準 Flex/Grid に委ねる |
| コマンド契約 | フロントエンドの Tauri 呼び出しと型は `src/src/commands/` と `src/src/domain/fp.ts` に集約する |
| テスト名 | TypeScript の `describe` / `it` はすべて日本語の自然文で書き、入れ子の `describe` で機能・操作ごとに束ねる。Rust のテスト関数は検証対象と条件が読める関数名にする |

## 非機能の実現方式

各目標の定義は [requirements.md](requirements.md#非機能要件) を参照する。

### 操作性

- 入力中の難易度・FP プレビューをフロントエンド内で `src/domain/fp.ts` から即時算出し、Tauri IPC 往復を待たずにフィードバックする（[ADR-015](#adr-015-確定算出の正本を-rust-コアに置き入力中プレビュー用の-typescript-算出をテストで同期する)）
- プロジェクト選択・集計サマリー・機能入力・機能一覧を単一画面に収め、画面遷移なしで連続登録できるようにする

### オフライン完結・機密性

- 業務データの入出力先はローカルの SQLite ファイルと、利用者が保存先を指定した `.xlsx` のみ
- フロントエンド（WebView）は Tauri Capabilities で許可された範囲と明示登録された Tauri コマンドのみを呼び出せる
- 外部リンクは `tauri-plugin-opener` で既定ブラウザへ委譲し、アプリ内で別ウィンドウを開かない

### 可搬性

- Tauri CLI で Windows / macOS 向けに配布物を作る（Linux は動作すれば十分とし、CLI は deb と AppImage で画面サーバーなしの実行を確かめる）
- `rusqlite`（`bundled`）によりネイティブ依存の ABI 不一致を排除し、`PathBuf::join` / `path.join()` で OS 間のパス差異を吸収する

### データ保全

- スキーマが変わっても既存データを引き継ぐ。移行の要否の判定、バックアップを先に書く手順は「永続化・整合性・移行」の [スキーマ移行](#スキーマ移行) を参照

### 見積り精度

- FP 算出ロジックは純粋関数として `fp-studio-core`（`domain/fp.rs`）とフロントエンド（`src/domain/fp.ts`）に隔離し、単体テストとプロパティベーステスト（Rust `proptest`、TypeScript `fast-check`）の両方をかける
- Excel 数式との同期は、`rust_xlsxwriter` で生成した `.xlsx` を展開して数式文字列の完全一致アサーションで固定する

# SC-004: CLI・Agent Skill による非対話見積り操作と GUI への反映

## ステータス（Status）

Active

## 概要

- **目的**: 見積り担当者や AI エージェントが配布版同梱の `fp-studio-cli` を非対話で実行して試算・保存・集計確認・Excel 出力を行い、同じ SQLite を使う起動中の GUI に変更を自動反映する。
- **開始条件**: 配布版（Windows / macOS / Linux）が導入されており、CLI がデータ格納先（既定パスまたは `FP_STUDIO_APP_DATA_PATH`）へアクセスできる。
- **完了時の状態**: CLI が JSON 形式で結果を返して終了し、保存操作を行った場合は起動中の GUI に最新のプロジェクト・機能・集計が自動で表示される。

## 業務フロー

```mermaid
flowchart TD
    a1["CLI を起動し --help で引数を確認する"] --> a2{"操作種別"}
    a2 -->|試算のみ| b1["function preview を実行"]
    b1 --> b2["DB を変更せず難易度・FP の JSON を返す"]
    a2 -->|保存・編集| c1["project list / get で対象 ID を特定する"]
    c1 --> c2["project / function コマンドで保存する"]
    c2 --> c3["共有 SQLite へ書き込み、project get で集計を読み戻す"]
    c3 --> c4["起動中 GUI が PRAGMA data_version で検知し表示を更新する"]
    a2 -->|Excel 出力| d1["未使用の .xlsx パスを指定して project export を実行"]
    d1 --> d2["数式入り .xlsx を書き出し絶対パスを JSON で返す"]
```

## 手順

1. 呼び出し元（シェルまたは Agent Skill に従う AI エージェント）が配布版同梱の `fp-studio-cli --help` を実行し、起動とオプション仕様を確認する。
2. 試算のみの依頼では、`function preview --type ... --det ... --reference-count ...` を実行し、DB に書き込まず難易度と FP の JSON を受け取る。
3. 既存見積りへの保存・編集では、`project list`・`project get` で対象プロジェクト ID（および機能 ID）を一意に特定する。
   - 3a. 対象を一意に特定できない場合、エージェントは更新を保留し担当者へ確認する。
4. `project create` / `function add` / `function edit` / `function delete` 等を実行して共有 SQLite へ保存し、`project get` で最新の合計 UFP と概算工数を読み戻す。
   - 4a. コマンド構文誤り時は終了コード `2`、業務ルール違反・入出力失敗時は終了コード `1` と標準エラーの JSON `{"error":"..."}` を返す。
5. 起動中の GUI は 250ms 間隔の `PRAGMA data_version` 監視で他接続のコミットを検知し、プロジェクト一覧・選択中の詳細・集計・設定を自動再読込する。
6. Excel 出力の依頼を受けた場合のみ、未使用の `.xlsx` パスを指定して `project export` を実行する。
   - 6a. 指定先に同名ファイルが既に存在する場合、エラーを返し上書きしない。

## 合格条件（Given-When-Then）

```gherkin
Scenario: CLI で試算するとデータを変更せずに難易度と FP が返る
  Given 配布版の fp-studio-cli が利用可能である
  When `fp-studio-cli function preview --type EI --det 15 --reference-count 2` を実行する
  Then 終了コード 0 で難易度 Average・FP 4 を含む JSON が標準出力に返る
  And ローカル SQLite のデータは変更されない

Scenario: CLI でプロジェクトと機能を登録すると起動中 GUI に反映される
  Given FP Studio の GUI が同じデータ格納先で起動している
  When CLI で `project create` と `function add` を実行し、`project get` で確認する
  Then CLI が終了コード 0 と集計入り JSON を返す
  And 起動中の GUI に新しいプロジェクト・機能・集計が自動で反映される

Scenario: 不正な引数や既存ファイルへの Excel 出力はエラー JSON と非ゼロ終了コードを返す
  Given 既存の .xlsx ファイルが指定パスに存在する
  When CLI でそのパスを指定して `project export` を実行する
  Then 終了コード 1 と `{"error":"..."}` が標準エラーに返り、既存ファイルは上書きされない
```

## 関連する機能要件・受け入れ基準

- [FR-8 CLI によるローカル見積り操作](../requirements.md#fr-8-cli-によるローカル見積り操作)
- [FR-9 配布版からの CLI 起動](../requirements.md#fr-9-配布版からの-cli-起動)
- [FR-10 Agent Skill による CLI の利用](../requirements.md#fr-10-agent-skill-による-cli-の利用)

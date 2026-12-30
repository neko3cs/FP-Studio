# FP Studio

## Estimate, purely.

FP Studioは、ソフトウェア開発の規模計測を、もっともシンプルで、もっとも正確な体験へと変えるデスクトップアプリケーションです。IFPUGの標準的なファンクション・ポイント（FP）法を、洗練されたインターフェイスに凝縮しました。

- **Precision.** DETとFTRを入力するだけで、複雑度を自動判定。
- **Native.** デスクトップならではの軽快なレスポンス。
- **Private.** 重要な見積もりデータは、ローカルのSQLiteに安全に保存。
- **Standard.** IFPUG準拠のロジックを搭載。

製品サイト: https://fp-studio.neko3cs.net/

![](docs/app_screenshot/MainWindow.png)

## これは何ができるアプリ？

FP Studioは、業務システムや業務アプリの規模をファンクション・ポイント法で見積もるためのデスクトップアプリです。プロジェクトを作成し、EI / EO / EQ / ILF / EIFごとの機能を登録すると、難易度・UFP・概算工数をまとめて確認できます。

主な用途は次のとおりです。

- 要件定義や見積作成時の初期規模把握
- 複数機能を横並びで整理しながらのFP計測
- チーム内での見積根拠の明文化
- ローカル保存によるオフライン前提の安全な運用

## 主な機能

- プロジェクトの作成、選択、削除
- Function TypeごとのFPエントリ登録
- DET / FTR / RETの入力による難易度自動判定
- 合計UFPの自動集計
- 生産性設定に基づく概算工数の自動計算
- SQLiteによるローカル永続化

## 使い方

基本的な流れは次の4ステップです。

1. プロジェクト名を入力して見積対象の案件を作成します。
2. 画面右側のフォームから機能名、Function Type、DET、FTRまたはRETを入力します。
3. 自動判定された難易度とFPを確認して、機能を追加します。
4. 画面上部の集計カードで合計UFPと概算工数を確認します。

生産性設定を変更すると、UFPはそのままに工数だけを再計算できます。また、登録したプロジェクトや機能はアプリを再起動しても保持されます。

## インストール方法

> [!IMPORTANT]
> Electron 版（0.4.x 以前）からはアプリ内の自動更新で移行できません。Releases から新しい版を一度手動でインストールしてください。保存データはそのまま引き継がれます。

配布済みのアプリは、GitHub Releasesからダウンロードして利用できます。

- [Releases - neko3cs/FP-Studio](https://github.com/neko3cs/FP-Studio/releases)

お使いのOS向けの配布ファイルを取得し、展開またはインストールして起動してください。通常利用であれば、ソースコードの取得や手動ビルドは不要です。起動後の操作は、上記の「使い方」に沿って進められます。

## CLI と Agent Skill

CLI からプロジェクトや機能を編集し、集計や Excel 出力を行えます。GUI と同じローカルデータを使い、GUI が開いていれば保存済みの変更が自動で表示されます。

インストールしたアプリに同梱されている `fp-studio-cli` を使用します。以下のパスは実際の配置先に置き換えてください。

| 環境 | ヘルプの表示 |
| --- | --- |
| Windows（PowerShell） | `& "$env:LOCALAPPDATA\FP Studio\fp-studio-cli.exe" --help` |
| macOS | `"/Applications/FP Studio.app/Contents/MacOS/fp-studio-cli" --help` |
| Linux（deb） | `/usr/bin/fp-studio-cli --help` |
| Linux（AppImage） | `--appimage-extract` で展開し、`./squashfs-root/usr/bin/fp-studio-cli --help` |

CLI は単体の実行ファイルで、Linux では画面サーバーなしで実行できます。

Windows PowerShell 5.1 から引用符付きの値を直接渡す場合は、PowerShell による再解釈を避けるため、たとえば `fp-studio-cli.exe --% project create --name "Project \"A\""` と指定します。

各コマンドの詳細は `project create --help` のように表示できます。たとえば `project list` で ID を取得し、`project get --project-id PROJECT_ID` で機能一覧と集計を確認します。操作結果は JSON で返ります。Excel の出力先に同名ファイルがある場合はエラーになります。

### Agent Skill の導入

AI エージェントで使う Agent Skill は、次のコマンドでインストールできます。

```sh
npx skills add neko3cs/FP-Studio --skill fp-studio
```

手動で導入する場合は、[skills/fp-studio](skills/fp-studio) ディレクトリを利用するエージェントの Skills ディレクトリにコピーしてください。Codex ならリポジトリの `.agents/skills/`、Claude Code なら `.claude/skills/` に置きます。エージェントに CLI の場所を伝えると、ヘルプを参照して操作できます。

## データ保存先

FP StudioはローカルのSQLiteを使ってデータを保存します。

- macOS: `~/Library/Application Support/FP Studio/`
- Windows: `~/AppData/Roaming/FP Studio/`
- Linux: `${XDG_CONFIG_HOME:-$HOME/.config}/FP Studio/`

GUI と CLI の保存先を切り替えるには、両方の起動環境で `FP_STUDIO_APP_DATA_PATH` に同じ絶対パスを設定します。

業務データをクラウドへ送信しないため、社内見積や機微な要件情報もローカル中心で扱えます。

## トラブルシューティング

### アプリが起動しない・開けない場合

- ダウンロードしたファイルがお使いのOS向けか確認してください。
- 以前の版が残っている場合は、いったん削除して最新のリリースを入れ直してください。
- セキュリティ警告が表示された場合は、OSの設定画面からアプリの実行許可を確認してください。
- **macOS（Apple Silicon）で「“FP Studio.app” は壊れているため開けません」と表示される場合**: 配布版はコード署名・公証を行っていないため、ブラウザ経由でダウンロードした際に付与される隔離属性（`com.apple.quarantine`）によって Gatekeeper が起動をブロックします。ダイアログをキャンセルし、アプリを配置したパスに対してターミナルで以下を実行してから起動してください。

```bash
xattr -cr "/Applications/FP Studio.app"
```

### macOSでアップデートできない場合

macOS版はアプリ内のアップデートに対応していません。新しい版は、GitHub Releasesから最新の配布ファイルをダウンロードして入れ直してください。保存データはそのまま引き継がれます。

### 保存データが見つからない場合

- 保存先は上記の「データ保存先」を確認してください。
- アプリの再インストール後も、同じユーザー領域にデータが残っている場合があります。

## 補足

このアプリは、FP計測の入力負荷を下げつつ、見積の根拠を残しやすくすることを目的にしています。まずは小さな案件で試し、チームの見積ルールに合わせて生産性設定を調整しながら使うのがオススメです。

## 開発者向け情報

詳細な開発や検証、配布手順は `src/README.md` にまとめています。ソースコードやテストに関わる作業の際はそちらを参照してください。

設計ドキュメントは `docs/` 配下にあります。

- [要件定義](docs/requirements.md) — 目的、想定利用者、利用シナリオ、機能要件と受け入れ基準、スコープ外
- [仕様](docs/specification.md) — 機能一覧、業務ルール、画面、状態遷移、データ定義、入出力、エラーメッセージ
- [アーキテクチャ](docs/architecture.md) — 技術選定の理由（ADR）、責務と依存、不変条件、永続化と移行
- [テスト計画](docs/tests.md) — テストの範囲とレベル、テスト環境、品質ゲートと CI、重点リスクと検証限界

## 免責事項

本製品の利用により発生した直接的または間接的な損害（見積りの差異、データ損失、運用上の不都合等）について、開発者または配布者はいかなる責任も負いません。利用者は自己の責任において本アプリケーションを導入・使用するものとし、必要に応じて別途バックアップや検証手順を講じてください。

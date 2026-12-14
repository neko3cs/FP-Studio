# ADR-015: 自動アップデートを tauri-plugin-updater と GitHub Releases（latest.json）へ移行する

## ステータス（Status）

Accepted

## 意思決定内容（Decision）

[ADR-006](ADR-006-auto-update-electron-updater.md) の `electron-updater` を廃止し、`tauri-plugin-updater` と GitHub Releases の更新マニフェスト（`latest.json`）で自動アップデートを行う。

- Tauri アップデーター用の Ed25519 署名鍵ペアを生成し、公開鍵を `tauri.conf.json` の `plugins.updater.pubkey` に、秘密鍵を GitHub Actions のシークレットに設定してリリース成果物と `latest.json` に署名する。OS のコード署名・公証（Apple Developer / Windows Authenticode）は [ADR-009](ADR-009-github-actions-release-unsigned.md) と同様に当面行わない。
- Windows（およびベストエフォートの Linux AppImage）は自動ダウンロードと「今すぐインストール」による再起動適用を行う。macOS は OS 未署名のため自動ダウンロードせず `manual` 状態で GitHub Releases ページを案内する。
- デバッグビルド（`cfg!(debug_assertions)`）では起動時の自動更新チェックを抑止する。
- ダウンロード済みの更新は利用者が「今すぐインストール」を押したときだけ適用し、アプリ終了時の暗黙インストールは行わない。
- 旧 Electron 版（`latest*.yml`）から Tauri 版（`latest.json`）への自動更新は不可とし、切り替え版のみ GitHub Releases からの手動インストールとする（既存ローカルデータはそのまま引き継ぐ）。

## 背景（Context）

Tauri v2 移行に伴い `electron-updater` を継続利用できない。`tauri-plugin-updater` は更新の改ざん検知のために独自の Ed25519 署名を必須としているが、鍵ペアの生成は無料で OS コード署名証明書とは独立している。また、デバッグ起動時に未公開の `latest.json` へ問い合わせてエラー通知カードが出る問題を防ぐ必要があった。

## 影響（Consequences）

- リリースワークフローは Tauri CLI により成果物・署名ファイル・`latest.json` を生成し、GitHub Releases の draft にアップロードする（[ADR-009](ADR-009-github-actions-release-unsigned.md) の draft 確認と手動公開の運用は維持する）。
- Electron 版の利用者は Tauri 版への初回移行時のみ手動入れ替えが必要になる。移行後は Tauri 版同士で自動更新が機能する。
- 更新フィードへの通信は引き続き唯一の外部通信であり、業務データは一切送信しない。

## 他に検討したもの（Alternatives Considered）

- **自動アップデートを廃止し手動案内のみにする**: Windows 利用者への更新配布が滞るため却下。
- **Electron 版向けに `latest*.yml` も並行生成して自動移行を試みる**: インストーラー形式や配置先が異なるため安全性と検証コストが見合わず却下。

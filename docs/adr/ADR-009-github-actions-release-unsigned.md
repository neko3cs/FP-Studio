# ADR-009: リリースを GitHub Actions で行い、当面はコード署名しない

> [ADR-015](ADR-015-tauri-plugin-updater-github-releases.md) により成果物と更新情報の生成を Tauri CLI へ移行（OS コード署名をしない方針と draft 運用は継続）。

## ステータス（Status）

Accepted

## 意思決定内容（Decision）

`release-*` タグの push を起点に、[Release ワークフロー](../../.github/workflows/release.yml) が Windows / macOS / Linux それぞれのランナーでパッケージングし、`electron-builder --publish always` で GitHub Releases の draft に成果物と更新情報（`latest*.yml`・`.blockmap`）を上げる。公開（draft 解除）は手動で行う。コード署名・公証は行わない。

## 背景（Context）

手動アップロードでは `latest*.yml` が添付されず、[ADR-006](ADR-006-auto-update-electron-updater.md) の自動更新が機能していなかった。`better-sqlite3` はネイティブモジュールのためクロスビルドできず、OS ごとのランナーが必要。署名証明書（Apple Developer Program、Windows のコード署名証明書）は費用がかかるため個人開発の現段階では見送る。

## 影響（Consequences）

未署名のため、Windows では初回起動時に SmartScreen の警告が出る（自動更新は動く）。macOS では Gatekeeper の許可操作が必要で、**Squirrel.Mac が署名を要求するため自動更新は動かない**。署名を導入するときは新しい ADR を足し、シークレット登録と `mac.notarize` / `win.sign` の設定を追加する。成果物名はスペースを含む `productName` ではなく `name`（`fp-studio`）を使い、GitHub 上のファイル名と `latest*.yml` の URL を一致させる。

## 他に検討したもの（Alternatives Considered）

- **手動ビルドとアップロードの継続**: 更新情報の添付漏れが起きるため却下。
- **タグ名を electron-builder 既定の `vx.y.z` に変える**: 既存の `release-x.y.z` と並びが崩れる。`tagNamePrefix` で接頭辞を合わせられるため変える理由がない。
- **最初から署名する**: 費用に見合う利用者規模がまだないため却下。

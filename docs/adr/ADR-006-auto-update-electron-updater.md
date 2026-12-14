# ADR-006: 自動アップデートを electron-updater と GitHub Releases で行う

> [ADR-016](ADR-016-tauri-plugin-updater-github-releases.md) により `tauri-plugin-updater` へ移行。

## ステータス（Status）

Deprecated

## 意思決定内容（Decision）

`electron-updater` を使い、更新フィードを GitHub Releases（`neko3cs/FP-Studio`）に置く。

## 背景（Context）

個人開発で配布インフラを持たずに Windows / macOS へ更新を届けたい。

## 影響（Consequences）

これが唯一の外部通信になる。**業務データは一切送らない**という境界を保つこと。確認処理で Main プロセスをブロックしない。

## 他に検討したもの（Alternatives Considered）

- **手動ダウンロード案内のみ**: 更新が行き渡らないため却下。
- **自前の配信サーバー**: 運用負荷に見合わないため却下。

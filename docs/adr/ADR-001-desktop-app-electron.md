# ADR-001: デスクトップアプリ（Electron）を選ぶ

> [ADR-012](ADR-012-tauri-v2-three-crates.md) により Tauri v2 へ移行。

## ステータス（Status）

Deprecated

## 意思決定内容（Decision）

Web アプリではなく Electron 製デスクトップアプリとして作る。ビルドは `electron-vite` を使用する。

## 背景（Context）

見積りデータは秘匿性が高く、インターネット接続なしで扱えることが要件である。かつ Windows / macOS 双方へ配布したい。

## 影響（Consequences）

配布サイズと起動時間で不利になる。ネイティブモジュール（`better-sqlite3`）の ABI 管理という手間を引き受ける（[ADR-003](ADR-003-sqlite-better-sqlite3-drizzle.md)）。

## 他に検討したもの（Alternatives Considered）

- **Web アプリ**: サーバーを置くと業務データが利用者の管理外へ出る。ローカルファイル（SQLite・Excel）への直接アクセスも得られないため却下。
- **OS ネイティブ（WinUI / SwiftUI）**: 2プラットフォーム分の実装を個人開発で維持できないため却下。

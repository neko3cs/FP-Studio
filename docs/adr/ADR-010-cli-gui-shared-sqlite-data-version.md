# ADR-010: CLI と GUI は SQLite を共有し、コミット済みの変更を検知する

> [ADR-012](ADR-012-tauri-v2-three-crates.md) により CLI の実行基盤を純粋な Rust バイナリへ移行（SQLite 共有と `PRAGMA data_version` による変更検知は継続）。

## ステータス（Status）

Accepted

## 意思決定内容（Decision）

CLI は同梱 Electron の `ELECTRON_RUN_AS_NODE` モードで専用エントリーポイントを実行する。GUI の起動状態に関係なく同じサービス、リポジトリ、Excel 生成、SQLite ファイルを使う。CLI は更新フィードへアクセスしない。GUI は同じ接続上の SQLite `PRAGMA data_version` を 250 ミリ秒ごとに確認し、他の接続のコミットを検知したら Renderer に通知する。Renderer は GUI 内の処理が終わってからデータを取得し直す。書き込み操作と初期化は `BEGIN IMMEDIATE` で直列化し、一覧・詳細・Excel に使うデータは読み取りトランザクション内で取得する。

## 背景（Context）

起動中の GUI へ結果を反映しながら、GUI ウィンドウや更新通信を伴わない非対話実行と、Electron 向けのネイティブ ABI が必要だった。

## 影響（Consequences）

CLI 用のランチャーを同梱し、配布ビルドで Electron の RunAsNode fuse を有効に保つ。GUI の単一起動ロックは GUI 起動に適用し、CLI の書き込みは SQLite のロックに従う。変更の表示にはポーリング間隔と再読込にかかる時間が加わる。

## 他に検討したもの（Alternatives Considered）

起動済み GUI へのローカル IPC 転送は、GUI の起動・終了と競合する接続処理や、GUI 不在時の別経路が必要になる。一方、SQLite の変更検知を使えば、接続先の探索やローカル IPC サーバーを設けずに同じ書き込み経路を使える。

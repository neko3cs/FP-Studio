# ADR-008: 設計ドキュメントの図を draw.io から Mermaid へ移す

## ステータス（Status）

Accepted

## 意思決定内容（Decision）

設計ドキュメントの図はすべて Markdown 内の Mermaid で書く。`.drawio` と書き出し `.png` の運用をやめる。

## 背景（Context）

draw.io 形式は差分が読めず、図を直すたびに PNG を書き出して 2 ファイルを揃える必要があった。片方だけ更新されて図と説明がずれる。

## 影響（Consequences）

Mermaid はユースケース図をネイティブに描けないため、フローチャートで代用する。込み入ったレイアウトの細かい制御はできない。

## 他に検討したもの（Alternatives Considered）

- **draw.io 継続**: レビューで図の変更点を確認できないため却下。
- **画像を手描き**: 更新されなくなるため却下。

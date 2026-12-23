# FP Studio LP の DNS

LP（`https://fp-studio.neko3cs.net/`）の `CNAME` レコードを管理します。`neko3cs.net` ゾーンの共通設定は `neko3cs/neko3csnet-infra` の担当です。

State は R2 バケット `neko3cs-terraform-state` の `fp-studio/terraform.tfstate` に置きます。CI では実行せず、作業のたびに最小権限の一時トークンを発行して、ローカルから適用します。

## 必要なトークン

- Cloudflare API トークン: `neko3cs.net` ゾーンの DNS 編集
- R2 API トークン: `neko3cs-terraform-state` バケットのオブジェクト読み書き

## 公開と停止の順序

`CNAME` だけが残ると、第三者が自分の GitHub Pages に `fp-studio.neko3cs.net` を設定し、サブドメインを乗っ取るおそれがあります。次の順序を守ってください。

公開するとき:

1. GitHub アカウントの Settings > Pages で、`neko3cs.net` が検証済みであることを確認する。検証用の TXT レコード `_github-pages-challenge-neko3cs.neko3cs.net` は `neko3cs/neko3csnet-infra` で管理しており、検証後も消さない
2. リポジトリの Settings > Pages で、Source を「GitHub Actions」にし、Custom domain に `fp-studio.neko3cs.net` を設定する（GitHub Actions で公開する場合、`site/CNAME` だけでは設定されない）
3. 下の「適用手順」で `CNAME` を適用する
4. DNS の確認と証明書の発行が終わったら「Enforce HTTPS」を有効にする

停止するときは、先に `CNAME` を削除してから、Custom domain の解除や GitHub Pages の無効化を行います。

## 適用手順

リポジトリのルートで実行します。

```bash
export CLOUDFLARE_API_TOKEN="<Cloudflare API Token>"
export CLOUDFLARE_ACCOUNT_ID="<Cloudflare Account ID>"
export AWS_ACCESS_KEY_ID="<R2 Access Key ID>"
export AWS_SECRET_ACCESS_KEY="<R2 Secret Access Key>"

sed "s/<CLOUDFLARE_ACCOUNT_ID>/${CLOUDFLARE_ACCOUNT_ID}/g" \
  terraform/backend.hcl.example > terraform/backend.hcl
terraform -chdir=terraform init -backend-config=backend.hcl
terraform -chdir=terraform plan
terraform -chdir=terraform apply
```

作業後は環境変数と `backend.hcl` を消し、Cloudflare のダッシュボードで一時トークンを失効させます。

```bash
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY
rm -f terraform/backend.hcl
```

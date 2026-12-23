# LP（GitHub Pages）の独自ドメイン。
# GitHub Pages が証明書を発行・更新できるように、Cloudflare のプロキシは通さない。
resource "cloudflare_dns_record" "fp_studio" {
  zone_id = var.zone_id
  name    = "fp-studio.neko3cs.net"
  type    = "CNAME"
  content = "neko3cs.github.io"
  proxied = false
  ttl     = 1
  comment = "GitHub Pages for neko3cs/FP-Studio"
}

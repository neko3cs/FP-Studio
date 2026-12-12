// リリース成果物の名前をそろえ、tauri-plugin-updater が読む latest.json を作る。
//
//   node scripts/release-assets.mjs check-key
//   node scripts/release-assets.mjs collect <bundle ディレクトリ> <platform> <出力先>
//   node scripts/release-assets.mjs latest-json <成果物ディレクトリ> <tag> <owner/repo>

import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const BUNDLE_SUFFIXES = ['-setup.exe', '.app.tar.gz', '.dmg', '.AppImage', '.deb']

const UPDATER_PACKAGES = {
  'windows-x86_64': '-setup.exe',
  'darwin-aarch64': '.app.tar.gz',
  'linux-x86_64': '.AppImage'
}

const config = new URL('../src-tauri/tauri.conf.json', import.meta.url)
const manifest = new URL('../package.json', import.meta.url)

/** 空白を含む名前は GitHub 上で置き換わり、latest.json の URL と食い違う。 */
export function assetName(fileName, platform, version) {
  const signature = fileName.endsWith('.sig') ? '.sig' : ''
  const base = fileName.slice(0, fileName.length - signature.length)
  const suffix = BUNDLE_SUFFIXES.find((candidate) => base.endsWith(candidate))
  if (!suffix) throw new Error(`想定外の成果物です: ${fileName}`)
  return `fp-studio-${version}-${platform}${suffix}${signature}`
}

export function buildLatestJson({ version, tag, repository, publishedAt, assets, readSignature }) {
  const platforms = {}
  for (const [platform, suffix] of Object.entries(UPDATER_PACKAGES)) {
    const name = assetName(suffix, platform, version)
    if (!assets.includes(name) || !assets.includes(`${name}.sig`)) {
      throw new Error(`${platform} の更新パッケージか署名がありません: ${name}`)
    }
    platforms[platform] = {
      url: `https://github.com/${repository}/releases/download/${tag}/${name}`,
      signature: readSignature(`${name}.sig`).trim()
    }
  }
  return { version, pub_date: publishedAt, platforms }
}

export function checkUpdaterKey(publicKey, privateKey) {
  if (!publicKey) {
    throw new Error('src-tauri/tauri.conf.json の plugins.updater.pubkey が未設定です。')
  }
  if (!privateKey) {
    throw new Error('シークレット TAURI_SIGNING_PRIVATE_KEY が未設定です。')
  }
}

function readJson(url) {
  return JSON.parse(readFileSync(url, 'utf8'))
}

function collect(bundleDirectory, platform, output) {
  const { version } = readJson(manifest)
  mkdirSync(output, { recursive: true })
  const files = readdirSync(bundleDirectory, { recursive: true, withFileTypes: true }).filter(
    (entry) =>
      entry.isFile() &&
      BUNDLE_SUFFIXES.some((suffix) => entry.name.replace(/\.sig$/, '').endsWith(suffix))
  )
  if (files.length === 0) throw new Error(`成果物がありません: ${bundleDirectory}`)
  for (const file of files) {
    copyFileSync(
      join(file.parentPath, file.name),
      join(output, assetName(file.name, platform, version))
    )
  }
}

function writeLatestJson(directory, tag, repository) {
  const latest = buildLatestJson({
    version: readJson(manifest).version,
    tag,
    repository,
    publishedAt: new Date().toISOString(),
    assets: readdirSync(directory),
    readSignature: (name) => readFileSync(join(directory, name), 'utf8')
  })
  writeFileSync(join(directory, 'latest.json'), `${JSON.stringify(latest, null, 2)}\n`)
}

function main([command, ...args]) {
  if (command === 'check-key') {
    checkUpdaterKey(readJson(config).plugins.updater.pubkey, process.env.TAURI_SIGNING_PRIVATE_KEY)
  } else if (command === 'collect') {
    collect(...args)
  } else if (command === 'latest-json') {
    writeLatestJson(...args)
  } else {
    throw new Error(`未対応のコマンドです: ${command}`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2))

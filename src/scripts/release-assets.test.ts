import { describe, expect, it } from 'vitest'

import { assetName, buildLatestJson, checkUpdaterKey } from './release-assets.mjs'

describe('リリース成果物の名前', () => {
  it('GitHub が置き換える空白を含まない名前にする', () => {
    expect(assetName('FP Studio_0.5.0_x64-setup.exe', 'windows-x86_64', '0.5.0')).toBe(
      'fp-studio-0.5.0-windows-x86_64-setup.exe'
    )
    expect(assetName('FP Studio.app.tar.gz.sig', 'darwin-aarch64', '0.5.0')).toBe(
      'fp-studio-0.5.0-darwin-aarch64.app.tar.gz.sig'
    )
    expect(assetName('FP Studio_0.5.0_aarch64.dmg', 'darwin-aarch64', '0.5.0')).toBe(
      'fp-studio-0.5.0-darwin-aarch64.dmg'
    )
    expect(assetName('FP Studio_0.5.0_amd64.AppImage', 'linux-x86_64', '0.5.0')).toBe(
      'fp-studio-0.5.0-linux-x86_64.AppImage'
    )
    expect(assetName('FP Studio_0.5.0_amd64.deb', 'linux-x86_64', '0.5.0')).toBe(
      'fp-studio-0.5.0-linux-x86_64.deb'
    )
  })

  it('想定外の成果物は拒否する', () => {
    expect(() => assetName('notes.txt', 'linux-x86_64', '0.5.0')).toThrow('notes.txt')
  })
})

describe('latest.json', () => {
  const signed = [
    'fp-studio-0.5.0-windows-x86_64-setup.exe',
    'fp-studio-0.5.0-darwin-aarch64.app.tar.gz',
    'fp-studio-0.5.0-linux-x86_64.AppImage'
  ]
  const files = new Map(signed.map((name) => [`${name}.sig`, `signature of ${name}\n`]))
  const assets = [...signed, ...files.keys(), 'fp-studio-0.5.0-linux-x86_64.deb']
  const build = (names: string[]): unknown =>
    buildLatestJson({
      version: '0.5.0',
      tag: 'release-0.5.0',
      repository: 'neko3cs/FP-Studio',
      publishedAt: '2026-12-12T00:00:00.000Z',
      assets: names,
      readSignature: (name: string) => files.get(name) ?? ''
    })

  it('OS ごとの更新パッケージの URL と署名を持つ', () => {
    const url = 'https://github.com/neko3cs/FP-Studio/releases/download/release-0.5.0/'
    expect(build(assets)).toEqual({
      version: '0.5.0',
      pub_date: '2026-12-12T00:00:00.000Z',
      platforms: {
        'windows-x86_64': { url: url + signed[0], signature: `signature of ${signed[0]}` },
        'darwin-aarch64': { url: url + signed[1], signature: `signature of ${signed[1]}` },
        'linux-x86_64': { url: url + signed[2], signature: `signature of ${signed[2]}` }
      }
    })
  })

  it('更新パッケージか署名が欠けていれば失敗する', () => {
    expect(() => build(assets.filter((name) => name !== signed[1]))).toThrow('darwin-aarch64')
    expect(() => build(assets.filter((name) => name !== `${signed[2]}.sig`))).toThrow(
      'linux-x86_64'
    )
  })
})

describe('更新署名の設定確認', () => {
  it('公開鍵と秘密鍵がそろっていれば通る', () => {
    expect(() => checkUpdaterKey('public', 'private')).not.toThrow()
  })

  it('どちらかが未設定ならリリースを止める', () => {
    expect(() => checkUpdaterKey('', 'private')).toThrow('pubkey')
    expect(() => checkUpdaterKey('public', undefined)).toThrow('TAURI_SIGNING_PRIVATE_KEY')
  })
})

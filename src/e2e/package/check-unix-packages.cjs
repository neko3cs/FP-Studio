const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const {
  accessSync,
  closeSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  rmSync
} = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const { checkLauncher } = require('./check-packaged-cli.cjs')

const bundle = resolve('target/release/bundle')

// CLI は GUI の実行ファイルと同じ階層に置く。
function checkBinaries(directory) {
  accessSync(join(directory, 'fp-studio'))
  checkLauncher(join(directory, 'fp-studio-cli'))
}

function onlyFile(directory, extension) {
  const files = readdirSync(directory).filter((name) => name.endsWith(extension))
  assert.equal(files.length, 1, `Expected one ${extension}`)
  return join(directory, files[0])
}

if (process.platform === 'darwin') {
  checkBinaries(join(bundle, 'macos/FP Studio.app/Contents/MacOS'))
} else if (process.platform === 'linux') {
  const absoluteDeb = onlyFile(join(bundle, 'deb'), '.deb')
  const appImage = onlyFile(join(bundle, 'appimage'), '.AppImage')

  const directory = mkdtempSync(join(tmpdir(), 'FP Studio packages '))
  try {
    const payload = execFileSync('ar', ['t', absoluteDeb], { encoding: 'utf8' })
      .split(/\r?\n/)
      .find((name) => /^data\.tar(?:\.|$)/.test(name))
    assert.ok(payload, 'The deb is missing its data archive')
    const archive = join(directory, payload)
    const fd = openSync(archive, 'wx')
    try {
      execFileSync('ar', ['p', absoluteDeb, payload], { stdio: ['ignore', fd, 'inherit'] })
    } finally {
      closeSync(fd)
    }
    const debRoot = join(directory, 'deb')
    mkdirSync(debRoot)
    execFileSync('tar', ['-xf', archive, '-C', debRoot])
    console.log('Checking deb without an X11 or Wayland display.')
    checkBinaries(join(debRoot, 'usr', 'bin'))

    execFileSync(appImage, ['--appimage-extract'], {
      cwd: directory,
      stdio: ['ignore', 'ignore', 'inherit']
    })
    console.log('Checking extracted AppImage without an X11 or Wayland display.')
    checkBinaries(join(directory, 'squashfs-root/usr/bin'))
  } finally {
    rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
} else {
  throw new Error('Run these checks on macOS or Linux.')
}

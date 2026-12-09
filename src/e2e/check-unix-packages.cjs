const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { closeSync, mkdirSync, mkdtempSync, openSync, readdirSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const { checkLauncher } = require('./check-packaged-cli.cjs')

const dist = resolve('dist')
const entries = readdirSync(dist)
if (process.platform === 'darwin') {
  const bundle = entries
    .filter((name) => /^mac(?:-|$)/.test(name))
    .map((name) => join(dist, name, 'FP Studio.app'))
  assert.equal(bundle.length, 1, 'Expected one packaged macOS application')
  checkLauncher(join(bundle[0], 'Contents/Resources/fp-studio-cli'))
} else if (process.platform === 'linux') {
  const paths = (extension) => entries.filter((name) => name.endsWith(extension))
  const [deb] = paths('.deb')
  const [appImage] = paths('.AppImage')
  assert.equal(paths('.deb').length, 1, 'Expected one deb')
  assert.equal(paths('.AppImage').length, 1, 'Expected one AppImage')

  const directory = mkdtempSync(join(tmpdir(), 'FP Studio packages '))
  try {
    const absoluteDeb = join(dist, deb)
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
    checkLauncher(join(debRoot, 'opt', 'FP Studio', 'resources', 'fp-studio-cli'))

    execFileSync(join(dist, appImage), ['--appimage-extract'], {
      cwd: directory,
      stdio: ['ignore', 'ignore', 'inherit']
    })
    console.log('Checking extracted AppImage without an X11 or Wayland display.')
    checkLauncher(join(directory, 'squashfs-root/resources/fp-studio-cli'))
  } finally {
    rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
} else {
  throw new Error('Run these checks on macOS or Linux.')
}

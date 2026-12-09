const { execFileSync } = require('node:child_process')
const { chmodSync, copyFileSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')
const { Arch } = require('electron-builder')

const requireWindowsBuildHost = require('./require-windows-build-host.cjs')

const targets = {
  win32: {
    x64: 'x86_64-pc-windows-msvc',
    arm64: 'aarch64-pc-windows-msvc',
    ia32: 'i686-pc-windows-msvc'
  },
  darwin: { x64: 'x86_64-apple-darwin', arm64: 'aarch64-apple-darwin' },
  linux: {
    x64: 'x86_64-unknown-linux-gnu',
    arm64: 'aarch64-unknown-linux-gnu',
    armv7l: 'armv7-unknown-linux-gnueabihf'
  }
}

module.exports = (context) => {
  requireWindowsBuildHost(context)
  const platform = context.electronPlatformName
  const arch = Arch[context.arch]
  const target = targets[platform]?.[arch]
  if (!target || platform !== process.platform) {
    throw new Error(
      `Build the ${platform}/${arch} CLI on its supported host with a matching Rust target.`
    )
  }

  const project = join(__dirname, '../native-cli')
  const targetDirectory = join(project, 'target')
  execFileSync('cargo', ['build', '--locked', '--release', '--target', target], {
    cwd: project,
    env: { ...process.env, CARGO_TARGET_DIR: targetDirectory },
    stdio: 'inherit'
  })

  const executable = platform === 'win32' ? 'fp-studio-cli.exe' : 'fp-studio-cli'
  const packaged = platform === 'win32' ? 'fp-studio.exe' : executable
  const destination = join(targetDirectory, 'package', arch)
  mkdirSync(destination, { recursive: true })
  const launcher = join(destination, packaged)
  copyFileSync(join(targetDirectory, target, 'release', executable), launcher)
  if (platform !== 'win32') chmodSync(launcher, 0o755)
}

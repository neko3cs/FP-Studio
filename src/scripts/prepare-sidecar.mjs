// bundle.externalBin が同梱する CLI を、配布対象のターゲット向けにビルドして配置する。
// Tauri は `binaries/fp-studio-cli-<target triple>` を読む。

import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const target =
  process.env.TAURI_ENV_TARGET_TRIPLE ??
  execFileSync('rustc', ['--print', 'host-tuple'], { encoding: 'utf8' }).trim()
const extension = target.includes('windows') ? '.exe' : ''

execFileSync(
  'cargo',
  ['build', '--release', '--locked', '-p', 'fp-studio-cli', '--target', target],
  {
    cwd: root,
    stdio: 'inherit'
  }
)

const binaries = join(root, 'src-tauri', 'binaries')
mkdirSync(binaries, { recursive: true })
copyFileSync(
  join(
    process.env.CARGO_TARGET_DIR ?? join(root, 'target'),
    target,
    'release',
    `fp-studio-cli${extension}`
  ),
  join(binaries, `fp-studio-cli-${target}${extension}`)
)

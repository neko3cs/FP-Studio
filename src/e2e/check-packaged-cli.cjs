const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { basename, join, resolve } = require('node:path')

function checkLauncher(executable) {
  const launcher = resolve(executable)
  const directory = mkdtempSync(join(tmpdir(), 'FP Studio CLI '))
  try {
    const env = { ...process.env, FP_STUDIO_APP_DATA_PATH: join(directory, 'data') }
    delete env.ELECTRON_RUN_AS_NODE
    if (process.platform === 'linux') {
      delete env.DISPLAY
      delete env.WAYLAND_DISPLAY
      delete env.WAYLAND_SOCKET
      env.XDG_RUNTIME_DIR = join(directory, 'runtime')
      mkdirSync(env.XDG_RUNTIME_DIR, { mode: 0o700 })
    }

    function invoke(args, expectedCode = 0, binary = launcher) {
      const result = spawnSync(binary, args, {
        cwd: directory,
        env,
        encoding: 'utf8',
        timeout: 15000
      })
      if (result.error) throw result.error
      assert.equal(result.status, expectedCode, JSON.stringify(result))
      if (expectedCode !== 0) {
        assert.equal(result.stdout, '')
        assert.equal(typeof JSON.parse(result.stderr).error, 'string')
      }
      return result.stdout
    }

    assert.match(invoke(['--help']), /project list/)
    const description = '受注 "A" uses \\"quoted path" and ends with C:\\Folder\\'
    const project = JSON.parse(
      invoke(['project', 'create', '--name', '配布版 CLI', '--description', description])
    )
    const stored = JSON.parse(invoke(['project', 'get', '--project-id', project.id]))
    assert.equal(stored.name, '配布版 CLI')
    assert.equal(stored.description, description)
    assert.equal(stored.productivity, 1.25)
    assert.deepEqual(
      JSON.parse(invoke(['project', 'list'])).map(({ id }) => id),
      [project.id]
    )
    invoke(['project', 'get', '--project-id', 'does-not-exist'], 1)
    invoke(['project', 'create'], 2)
    invoke(['project', 'export', '--project-id', project.id, '--output', 'CLI result.xlsx'])
    assert.equal(readFileSync(join(directory, 'CLI result.xlsx')).subarray(0, 2).toString(), 'PK')

    const incomplete = join(directory, 'incomplete', 'resources')
    mkdirSync(incomplete, { recursive: true })
    const orphan = join(incomplete, basename(launcher))
    copyFileSync(launcher, orphan)
    invoke(['--help'], 1, orphan)
    console.log('Packaged CLI preserved arguments, exit codes, and relative Excel output.')
  } finally {
    rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

if (require.main === module) checkLauncher(process.argv[2])

module.exports = { checkLauncher }

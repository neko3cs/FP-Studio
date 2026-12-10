const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { mkdtemp, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { dirname, join, resolve } = require('node:path')
const { _electron } = require('playwright')

async function check(executable) {
  const executablePath = resolve(executable)
  const launcher = join(dirname(executablePath), 'resources', 'fp-studio.exe')
  const dataRoot = await mkdtemp(join(tmpdir(), 'FP Studio packaged GUI '))
  try {
    const env = { ...process.env, FP_STUDIO_APP_DATA_PATH: dataRoot }
    delete env.ELECTRON_RUN_AS_NODE
    const application = await _electron.launch({ executablePath, env })
    try {
      const page = await application.firstWindow()
      await page.getByTestId('fp-studio-app').waitFor({ state: 'visible' })
      const project = JSON.parse(
        execFileSync(launcher, ['project', 'create', '--name', 'Packaged CLI update'], {
          env,
          encoding: 'utf8',
          timeout: 15000
        })
      )
      assert.ok(project.id)
      await page.getByTestId('project-list').getByText(project.name).waitFor({ state: 'visible' })
      console.log('The installed GUI reflected a change from the native CLI.')
    } finally {
      await application.close()
    }
  } finally {
    await rm(dataRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

check(process.argv[2]).catch((error) => {
  console.error(error)
  process.exitCode = 1
})

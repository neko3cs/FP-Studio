import { spawn, type ChildProcess } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

import {
  closeStudioApp,
  createAppDataRoot,
  launchStudioApp,
  removeAppDataRoot
} from './helpers/electron-app'

const electronPath: string = createRequire(__filename)('electron')

function startStudioProcess(appDataRoot: string): ChildProcess {
  return spawn(electronPath, ['.'], {
    env: { ...process.env, FP_STUDIO_APP_DATA_PATH: appDataRoot },
    stdio: 'ignore'
  })
}

async function stopStudioProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return

  await new Promise<void>((resolve) => {
    child.once('exit', () => resolve())
    child.kill()
  })
}

test('同じデータ保存先で同時に起動するとアプリは1つだけ残る', async () => {
  const appDataRoot = await createAppDataRoot()
  const launches = [startStudioProcess(appDataRoot), startStudioProcess(appDataRoot)]

  try {
    await expect.poll(() => launches.filter((child) => child.exitCode === 0).length).toBe(1)
    const running = launches.filter((child) => child.exitCode === null && child.signalCode === null)
    expect(running).toHaveLength(1)
    await expect
      .poll(() =>
        stat(join(appDataRoot, 'FP Studio', 'FP Studio.db')).then(
          () => true,
          () => false
        )
      )
      .toBe(true)
  } finally {
    await Promise.all(launches.map(stopStudioProcess))
    await removeAppDataRoot(appDataRoot)
  }
})

test('起動済みの状態で再度起動すると最小化したウィンドウが復元される', async () => {
  const appDataRoot = await createAppDataRoot()
  const context = await launchStudioApp(appDataRoot)

  try {
    const originalWindow = await context.electronApp.browserWindow(context.page)
    await originalWindow.evaluate((window) => window.minimize())
    await expect.poll(() => originalWindow.evaluate((window) => window.isMinimized())).toBe(true)

    const duplicate = startStudioProcess(appDataRoot)
    try {
      await expect.poll(() => duplicate.exitCode).toBe(0)
      await expect.poll(() => originalWindow.evaluate((window) => window.isFocused())).toBe(true)
      expect(await originalWindow.evaluate((window) => window.isMinimized())).toBe(false)
      expect(context.electronApp.windows()).toEqual([context.page])
    } finally {
      await stopStudioProcess(duplicate)
    }
  } finally {
    await closeStudioApp(context)
    await removeAppDataRoot(appDataRoot)
  }
})

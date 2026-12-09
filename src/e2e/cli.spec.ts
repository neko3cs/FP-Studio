import { execFile } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

import {
  closeStudioApp,
  createAppDataRoot,
  launchStudioApp,
  removeAppDataRoot
} from './helpers/electron-app'

const electronPath: string = createRequire(__filename)('electron')
const exec = promisify(execFile)

function runCli(appDataRoot: string, ...args: string[]): ReturnType<typeof exec> {
  return exec(electronPath, [join(process.cwd(), 'out', 'main', 'cli.js'), ...args], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', FP_STUDIO_APP_DATA_PATH: appDataRoot },
    timeout: 15000
  })
}

test('ヘルプと引数エラーはデータベースを開かずに返る', async () => {
  const appDataRoot = await createAppDataRoot()
  const unusedRoot = join(appDataRoot, 'unused')
  try {
    const help = await runCli(unusedRoot, '--help')
    expect(help.stdout).toContain('function')
    const subcommandHelp = await runCli(unusedRoot, 'function', 'add', '--type', 'EI', '--help')
    expect(subcommandHelp.stdout).toContain('EI, EO, EQ, ILF, EIF')
    expect(subcommandHelp.stdout).toContain('--reference-count')
    await expect(runCli(unusedRoot, 'project', 'create')).rejects.toMatchObject({
      code: 2,
      stdout: '',
      stderr: expect.stringContaining('--name')
    })
    await expect(readFile(join(unusedRoot, 'FP Studio', 'FP Studio.db'))).rejects.toMatchObject({
      code: 'ENOENT'
    })
  } finally {
    await removeAppDataRoot(appDataRoot)
  }
})

test('同じデータベースへの初回起動とスキーマ移行が競合しても変更が残る', async () => {
  const appDataRoot = await createAppDataRoot()
  const create = (name: string): Promise<unknown> =>
    runCli(appDataRoot, 'project', 'create', '--name', name)
  const createConcurrently = async (names: string[]): Promise<void> => {
    const results = await Promise.allSettled(names.map(create))
    expect(
      results.map((result) => (result.status === 'rejected' ? String(result.reason) : null))
    ).toEqual(names.map(() => null))
  }
  try {
    await createConcurrently(['初回 A', '初回 B'])
    const studioDirectory = join(appDataRoot, 'FP Studio')
    const legacy = new DatabaseSync(join(studioDirectory, 'FP Studio.db'))
    try {
      legacy.exec("UPDATE schema_version SET version = '1.0.0'")
    } finally {
      legacy.close()
    }

    await createConcurrently(['移行 A', '移行 B'])
    const { stdout } = await runCli(appDataRoot, 'project', 'list')
    expect(JSON.parse(stdout)).toEqual(
      expect.arrayContaining(
        ['初回 A', '初回 B', '移行 A', '移行 B'].map((name) => expect.objectContaining({ name }))
      )
    )
    expect(await readdir(join(studioDirectory, 'migration-backups'))).toHaveLength(1)
  } finally {
    await removeAppDataRoot(appDataRoot)
  }
})

test('ヘッドレスで登録した内容と起動中の変更が同じ GUI に反映される', async () => {
  const appDataRoot = await createAppDataRoot()
  const cli = async (...args: string[]): Promise<string> =>
    (await runCli(appDataRoot, ...args)).stdout
  try {
    const project = JSON.parse(await cli('project', 'create', '--name', '受注システム'))
    const fields = ['--name', '受注登録', '--type', 'EI', '--det', '4', '--reference-count', '1']
    const added = JSON.parse(await cli('function', 'add', '--project-id', project.id, ...fields))
    const entry = added.entries[0]
    expect(added.totalFunctionPoints).toBe(3)
    expect(JSON.parse(await cli('function', 'list', '--project-id', project.id))).toEqual([entry])
    expect(
      JSON.parse(
        await cli('function', 'preview', '--type', 'EI', '--det', '4', '--reference-count', '1')
      )
    ).toMatchObject({
      difficulty: entry.difficulty,
      functionPoints: entry.functionPoints
    })
    await expect(
      cli(
        'function',
        'add',
        '--project-id',
        project.id,
        '--name=不正',
        '--type=EI',
        '--det=0',
        '--reference-count=1'
      )
    ).rejects.toMatchObject({
      code: 1,
      stdout: '',
      stderr: expect.stringContaining('DET')
    })
    expect(JSON.parse(await cli('project', 'get', '--project-id', project.id))).toEqual(added)
    const duplicate = JSON.parse(await cli('project', 'duplicate', '--project-id', project.id))
    expect(duplicate.id).not.toBe(project.id)
    expect(duplicate.entries).toHaveLength(1)
    await cli('project', 'delete', '--project-id', duplicate.id)
    const settingsBefore = JSON.parse(await cli('settings', 'get'))
    expect(settingsBefore.weightTable.EI.Low).toBe(3)

    const app = await launchStudioApp(appDataRoot)
    try {
      const { page } = app
      const entries = page.getByTestId('function-entry-table-body')
      await expect(entries.getByText('受注登録')).toBeVisible()
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('3')

      await cli('project', 'rename', '--project-id', project.id, '--name', '受注管理システム')
      await expect(page.getByTestId('project-list').getByText('受注管理システム')).toBeVisible()

      await cli(
        'function',
        'edit',
        '--project-id',
        project.id,
        '--entry-id',
        entry.id,
        '--name',
        '受注修正',
        '--type',
        'EI',
        '--det',
        '5',
        '--reference-count',
        '2'
      )
      await expect(entries.getByText('受注修正')).toBeVisible()
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('4')
      await cli('project', 'set-productivity', '--project-id', project.id, '--productivity', '1.5')
      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('6 人日')

      const output = join(appDataRoot, '受注見積り.xlsx')
      await cli('project', 'export', '--project-id', project.id, '--output', output)
      const workbook = await readFile(output)
      expect(workbook.subarray(0, 2).toString()).toBe('PK')
      await expect(
        cli('project', 'export', '--project-id', project.id, '--output', output)
      ).rejects.toMatchObject({ code: 1, stdout: '', stderr: expect.stringContaining('EEXIST') })
      expect(await readFile(output)).toEqual(workbook)

      await cli('function', 'delete', '--project-id', project.id, '--entry-id', entry.id)
      await expect(entries.getByText('受注修正')).toHaveCount(0)
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('0')

      const settings = page.getByTestId('side-menu-settings')
      if (!(await settings.isVisible())) await page.getByTestId('side-menu-toggle').click()
      await settings.click()
      await cli('settings', 'set-default-productivity', '--productivity', '2.5')
      await expect(page.getByTestId('default-productivity-input')).toHaveValue('2.50')

      await page.getByTestId('side-menu-projects').click()
      await expect(page.getByTestId('project-list').getByText('受注管理システム')).toBeVisible()
      await cli('project', 'delete', '--project-id', project.id)
      await expect(page.getByTestId('project-list').getByText('受注管理システム')).toHaveCount(0)
      expect(JSON.parse(await cli('project', 'list'))).toEqual([])
    } finally {
      await closeStudioApp(app)
    }
  } finally {
    await removeAppDataRoot(appDataRoot)
  }
})

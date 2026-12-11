import { test, expect, type Page } from '@playwright/test'

import { mockTauri } from './tauri-mock'

async function createProject(page: Page, name: string, description: string): Promise<void> {
  await page.getByTestId('open-create-project-dialog-button').click()
  await page.getByTestId('project-name-input').fill(name)
  await page.getByTestId('project-description-input').fill(description)
  await page.getByTestId('create-project-button').click()

  await expect(page.getByTestId('project-list').getByText(name)).toBeVisible()
  await expect(page.getByTestId('summary-project-name')).toHaveText(name)
  await expect(page.getByRole('heading', { name: '機能を追加' })).toBeVisible()
}

async function addFunctionEntry(
  page: Page,
  input: {
    name: string
    functionType: 'EI' | 'EO' | 'EQ' | 'ILF' | 'EIF'
    det: string
    referenceCount: string
    note: string
    expectedPreview?: string
  }
): Promise<void> {
  await page.getByTestId('function-name-input').fill(input.name)
  await page.getByTestId('function-type-select').selectOption(input.functionType)
  await page.getByTestId('det-input').fill(input.det)
  await page.getByTestId('reference-count-input').fill(input.referenceCount)
  await page.getByTestId('function-note-input').fill(input.note)

  if (input.expectedPreview) {
    await expect(page.getByTestId('function-preview')).toContainText(input.expectedPreview)
  }

  await page.getByTestId('add-function-button').click()

  await expect(page.getByTestId('function-entry-table-body').getByText(input.name)).toBeVisible()
}

async function openView(page: Page, view: 'projects' | 'settings'): Promise<void> {
  const menuItem = page.getByTestId(`side-menu-${view}`)

  // メニュー項目はサイドメニューを展開している間だけ表示される
  if (!(await menuItem.isVisible())) {
    await page.getByTestId('side-menu-toggle').click()
  }

  await menuItem.click()
}

test.beforeEach(async ({ page }) => {
  await mockTauri(page)
  await page.goto('/')
  await expect(page.getByTestId('fp-studio-app')).toBeVisible()
})

test.describe('サイドメニュー', () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`ツールチップが作業領域を覆わない (${colorScheme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.emulateMedia({ colorScheme })
      const createProjectButton = page.getByTestId('open-create-project-dialog-button')

      for (const [item, label] of [
        ['toggle', 'メニューを展開する'],
        ['settings', '設定'],
        ['projects', 'プロジェクト']
      ]) {
        await page.getByTestId(`side-menu-${item}`).hover()
        await expect(page.getByRole('tooltip').filter({ hasText: label })).toBeVisible()

        const isUncovered = await createProjectButton.evaluate((button) => {
          const { x, y, width, height } = button.getBoundingClientRect()
          return button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
        })
        expect(isUncovered, `side-menu-${item} のツールチップが作業領域を覆った`).toBe(true)
      }

      const unusedHeight = await page
        .getByTestId('fp-studio-app')
        .evaluate(
          (shell) => document.documentElement.clientHeight - shell.getBoundingClientRect().bottom
        )
      expect(Math.abs(unusedHeight)).toBeLessThanOrEqual(1)
    })
  }
})

test.describe('FP Studio 業務シナリオ', () => {
  test('プロジェクト作成から FP 集計まで完了できる', async ({ page }) => {
    await createProject(page, '販売管理システム刷新', '受注から請求までの見積')

    await addFunctionEntry(page, {
      name: '受注登録',
      functionType: 'EI',
      det: '12',
      referenceCount: '2',
      note: '受注入力画面',
      expectedPreview: 'Average / 4 FP'
    })
    await addFunctionEntry(page, {
      name: '顧客マスタ',
      functionType: 'ILF',
      det: '30',
      referenceCount: '3',
      note: '顧客属性管理',
      expectedPreview: 'Average / 10 FP'
    })

    await expect(page.getByTestId('summary-total-ufp')).toHaveText('14')
    await expect(page.getByTestId('summary-estimated-effort')).toHaveText('17.5 人日')
    await expect(page.getByTestId('summary-function-count')).toHaveText('2')

    await page.reload()
    await expect(page.getByTestId('summary-total-ufp')).toHaveText('14')
  })

  test('コマンドの失敗メッセージを表示し、正しい値なら設定を保存できる', async ({ page }) => {
    await openView(page, 'settings')
    await expect(page.getByTestId('default-productivity-input')).toHaveValue('1.25')

    await page.getByTestId('default-productivity-input').fill('0.004')
    await page.getByTestId('default-productivity-save-button').click()
    await expect(page.getByTestId('app-error-message')).toContainText(
      '生産性は0より大きい数値で入力してください。'
    )

    await page.getByTestId('default-productivity-input').fill('1.00')
    await page.getByTestId('default-productivity-save-button').click()
    await expect(page.getByTestId('default-productivity-input')).toHaveValue('1.00')
    await expect(page.getByTestId('default-productivity-save-button')).toBeDisabled()
  })
})

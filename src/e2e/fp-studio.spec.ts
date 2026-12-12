import { test, expect, type Page } from '@playwright/test'

import { mockTauri, type FakeBackend } from './tauri-mock'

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

let backend: FakeBackend

test.beforeEach(async ({ page }) => {
  backend = await mockTauri(page)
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
  test.describe('プロジェクト作成と FP 計測', () => {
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
      await expect(page.getByTestId('function-help-button-functionType')).toBeVisible()
      await page.getByTestId('function-help-button-functionType').click()
      await expect(page.getByTestId('function-help-dialog-title')).toHaveText(
        'Function Type とは？'
      )
      await expect(page.getByTestId('function-help-dialog-description')).toContainText('EI')
      await page.getByTestId('function-help-dialog-close').click()
      await expect(page.getByTestId('function-help-dialog')).toBeHidden()
    })
  })

  test.describe('生産性の設定', () => {
    test('生産性設定の変更が再読込後も表示される', async ({ page }) => {
      await createProject(page, '在庫管理クラウド', '在庫照会と入出庫管理')
      await addFunctionEntry(page, {
        name: '在庫照会',
        functionType: 'EQ',
        det: '8',
        referenceCount: '2',
        note: '検索条件あり'
      })

      await expect(page.getByTestId('summary-total-ufp')).toHaveText('4')
      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('5 人日')

      await page.getByTestId('project-productivity-accordion-button').click()
      await page.getByTestId('project-productivity-input').fill('1.5')
      await page.getByTestId('project-productivity-save-button').click()

      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('6 人日')
      await page.reload()
      await expect(page.getByTestId('project-list').getByText('在庫管理クラウド')).toBeVisible()
      await expect(
        page.getByTestId('function-entry-table-body').getByText('在庫照会')
      ).toBeVisible()
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('4')
      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('6 人日')
    })

    test('デフォルト生産性の変更は以後に新規作成するプロジェクトにだけ効く', async ({ page }) => {
      await createProject(page, '既存プロジェクト', '変更前に作成')
      await addFunctionEntry(page, {
        name: '受注登録',
        functionType: 'EI',
        det: '4',
        referenceCount: '1',
        note: ''
      })
      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('3.75 人日')

      await openView(page, 'settings')
      await expect(page.getByTestId('default-productivity-input')).toHaveValue('1.25')

      // 丸めると 0 になる値は保存されず、入力エラーがメッセージバーに出る
      await page.getByTestId('default-productivity-input').fill('0.004')
      await page.getByTestId('default-productivity-save-button').click()
      await expect(page.getByTestId('app-error-message')).toContainText(
        '生産性は0より大きい数値で入力してください。'
      )

      await page.getByTestId('default-productivity-input').fill('1.00')
      await page.getByTestId('default-productivity-save-button').click()
      await expect(page.getByTestId('default-productivity-input')).toHaveValue('1.00')
      await expect(page.getByTestId('default-productivity-save-button')).toBeDisabled()

      await openView(page, 'projects')
      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('3.75 人日')

      await createProject(page, '新規プロジェクト', '変更後に作成')
      await addFunctionEntry(page, {
        name: '受注登録',
        functionType: 'EI',
        det: '4',
        referenceCount: '1',
        note: ''
      })
      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('3 人日')
      await page.reload()
      await expect(page.getByTestId('summary-project-name')).toHaveText('新規プロジェクト')
      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('3 人日')
      await openView(page, 'settings')
      await expect(page.getByTestId('default-productivity-input')).toHaveValue('1.00')
    })
  })

  test.describe('プロジェクトの複製・編集・削除', () => {
    test('プロジェクトを複製すると全機能が引き継がれる', async ({ page }) => {
      await createProject(page, '基幹刷新', '複製元')
      await addFunctionEntry(page, {
        name: '受注登録',
        functionType: 'EI',
        det: '12',
        referenceCount: '2',
        note: ''
      })
      await addFunctionEntry(page, {
        name: '顧客マスタ',
        functionType: 'ILF',
        det: '30',
        referenceCount: '3',
        note: ''
      })

      await page.getByRole('button', { name: '基幹刷新 のオプション' }).click()
      await page.getByRole('menuitem', { name: '基幹刷新 を複製' }).click()

      await expect(page.getByTestId('summary-project-name')).toHaveText('基幹刷新 コピー')
      await expect(page.getByTestId('summary-function-count')).toHaveText('2')
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('14')
    })

    test('登録済み機能を編集できる', async ({ page }) => {
      await createProject(page, '営業支援システム', '案件管理と商談照会')
      await addFunctionEntry(page, {
        name: '商談照会',
        functionType: 'EQ',
        det: '8',
        referenceCount: '2',
        note: '一覧検索',
        expectedPreview: 'Average / 4 FP'
      })

      await expect(page.getByTestId('summary-total-ufp')).toHaveText('4')
      await page.getByTestId('function-form-accordion-button').click()
      await expect(page.getByTestId('function-name-input')).toHaveCount(0)
      await page.getByRole('button', { name: '商談照会 を編集' }).click()
      await expect(
        page.getByRole('heading', { name: '営業支援システム の機能を編集' })
      ).toBeVisible()
      await expect(page.getByTestId('function-name-input')).toBeVisible()

      await page.getByTestId('function-name-input').fill('商談詳細照会')
      await page.getByTestId('function-type-select').selectOption('EO')
      await page.getByTestId('det-input').fill('25')
      await page.getByTestId('reference-count-input').fill('4')
      await page.getByTestId('function-note-input').fill('詳細画面と履歴表示')
      await expect(page.getByTestId('function-preview')).toContainText('High / 7 FP')
      await page.getByTestId('add-function-button').click()

      await expect(page.getByTestId('summary-total-ufp')).toHaveText('7')
      await expect(
        page.getByTestId('function-entry-table-body').getByText('商談詳細照会')
      ).toBeVisible()
      await expect(page.getByTestId('function-entry-table-body').getByText('商談照会')).toHaveCount(
        0
      )
      await page.getByTestId(/function-entry-note-detail-/).click()
      await expect(page.getByTestId('function-note-dialog-content')).toContainText(
        '詳細画面と履歴表示'
      )
      await page.getByRole('button', { name: '閉じる' }).click()
    })

    test('機能とプロジェクトを削除できる', async ({ page }) => {
      await createProject(page, '会計基盤更新', '伝票登録と照会')
      await addFunctionEntry(page, {
        name: '伝票登録',
        functionType: 'EI',
        det: '20',
        referenceCount: '4',
        note: '仕訳入力'
      })

      await expect(page.getByTestId('summary-total-ufp')).toHaveText('6')
      await page.getByRole('button', { name: '伝票登録 を削除' }).click()
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('0')
      await expect(
        page.getByText(
          'まだ機能が登録されていません。上のフォームから最初の FP エントリを追加してください。'
        )
      ).toBeVisible()

      await page.getByRole('button', { name: '会計基盤更新 のオプション' }).click()
      await page.getByRole('menuitem', { name: '会計基盤更新 プロジェクトを削除' }).click()
      await expect(page.getByText('プロジェクトを削除しますか？')).toBeVisible()
      await page.getByRole('button', { name: '削除する' }).click()
      await expect(page.getByText('最初のプロジェクトを作成してください')).toBeVisible()
      await expect(page.getByTestId('project-list').getByText('会計基盤更新')).toHaveCount(0)
    })
  })

  test.describe('初回起動と参照値', () => {
    test('初期値のデフォルト生産性が設定画面と新規プロジェクトに反映される', async ({ page }) => {
      await openView(page, 'settings')
      await expect(page.getByTestId('default-productivity-input')).toHaveValue('1.25')

      await openView(page, 'projects')
      await createProject(page, '初回見積', '初期値の確認')
      await page.getByTestId('project-productivity-accordion-button').click()
      await expect(page.getByTestId('project-productivity-input')).toHaveValue('1.25')
    })

    test('難易度ルールと重みは読み取り専用で表示される', async ({ page }) => {
      await openView(page, 'settings')

      await expect(page.getByRole('table').first()).toBeVisible()
      // 画面全体で編集できる欄はデフォルト生産性だけ。
      const editable = page.locator('input, textarea, select, [contenteditable="true"]')
      await expect(editable).toHaveCount(1)
      await expect(editable).toHaveAttribute('data-testid', 'default-productivity-input')
    })
  })

  test.describe('名前の変更と共有', () => {
    test('名前を変更して Excel 出力を依頼できる', async ({ page }) => {
      await createProject(page, '旧名称', '共有前の確認')

      await page.getByRole('button', { name: '旧名称 のオプション' }).click()
      await page.getByRole('menuitem', { name: '旧名称 の名前を変更' }).click()
      await page.getByRole('dialog').getByRole('textbox').fill('新名称')
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /保存|変更/ })
        .click()
      await expect(page.getByTestId('summary-project-name')).toHaveText('新名称')

      await page.getByRole('button', { name: '新名称 のオプション' }).click()
      await page.getByRole('menuitem', { name: '新名称 をExcelへエクスポート' }).click()
      await expect.poll(() => backend.commands).toContain('export_project_to_excel')
    })
  })

  test.describe('表示の安定性', () => {
    test('長い備考でも画面表示を維持できる', async ({ page }) => {
      const longNote = '長文備考'.repeat(2000)

      await createProject(page, '長文備考検証', '長文表示の確認')
      await addFunctionEntry(page, {
        name: '長文備考機能',
        functionType: 'EI',
        det: '4',
        referenceCount: '1',
        note: longNote,
        expectedPreview: 'Low / 3 FP'
      })

      await expect(page.getByTestId('fp-studio-app')).toBeVisible()
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('3')

      await page.getByTestId(/function-entry-note-detail-/).click()
      await expect(page.getByTestId('function-note-dialog-content')).toContainText('長文備考')
      await page.getByRole('button', { name: '閉じる' }).click()
      await expect(page.getByTestId('project-list').getByText('長文備考検証')).toBeVisible()
    })
  })
})

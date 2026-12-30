import { test, expect, type Page, type Locator } from '@playwright/test'

import { mockTauri, type FakeBackend } from './tauri-mock'

// data-testid は Fluent コンポーネントの外枠に付くため、入力は内側の要素を操作する。
function field(page: Page, testId: string): Locator {
  return page.getByTestId(testId).locator('input, textarea, select')
}

async function createProject(page: Page, name: string, description: string): Promise<void> {
  await page.getByTestId('open-create-project-dialog-button').click()
  await field(page, 'project-name-input').fill(name)
  await field(page, 'project-description-input').fill(description)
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
  await field(page, 'function-name-input').fill(input.name)
  await field(page, 'function-type-select').selectOption(input.functionType)
  await field(page, 'det-input').fill(input.det)
  await field(page, 'reference-count-input').fill(input.referenceCount)
  await field(page, 'function-note-input').fill(input.note)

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

test.describe('起動の失敗', () => {
  test('画面を作れなかったときは、真っ白にせず案内を表示する', async ({ page }) => {
    // 配色の監視を始められず、AppComponent の生成に失敗する。
    await page.addInitScript(() =>
      Object.assign(window, { matchMedia: () => ({ matches: false }) })
    )

    await page.reload()

    await expect(page.getByRole('alert')).toContainText('FP Studio を起動できませんでした。')
  })
})

test.describe('FP Studio 業務シナリオ', () => {
  test.describe('SC-001 プロジェクト作成・FP 計測・Excel 出力', () => {
    test('プロジェクト作成から FP 集計まで完了できる', async ({ page }) => {
      await createProject(page, '販売管理システム刷新', '受注から請求までの見積')

      await field(page, 'function-name-input').fill('受注登録')
      await field(page, 'function-type-select').selectOption('EI')
      await field(page, 'det-input').fill('0')
      await field(page, 'reference-count-input').fill('2')
      await expect(page.getByTestId('function-preview')).toContainText('入力待ち')
      await expect(page.getByTestId('add-function-button')).toBeDisabled()

      await field(page, 'det-input').fill('12')
      await field(page, 'reference-count-input').fill('-1')
      await expect(page.getByTestId('function-preview')).toContainText('入力待ち')
      await expect(page.getByTestId('add-function-button')).toBeDisabled()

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

      await page.getByRole('button', { name: '販売管理システム刷新 のオプション' }).click()
      await page
        .getByRole('menuitem', { name: '販売管理システム刷新 をExcelへエクスポート' })
        .click()
      await expect.poll(() => backend.commands).toContain('export_project_to_excel')
    })
  })

  test.describe('SC-001 入力欄での Enter', () => {
    test('Enter を押しても保存せず、ボタンを押したときだけ保存する', async ({ page }) => {
      const saved = (command: string): number =>
        backend.commands.filter((called) => called === command).length
      await createProject(page, '日本語変換の確認', '')

      await field(page, 'function-name-input').fill('受注登録')
      await field(page, 'function-name-input').press('Enter')
      await page.getByTestId('add-function-button').click()
      await expect(page.getByTestId('summary-function-count')).toHaveText('1')
      expect(saved('create_function_entry')).toBe(1)

      await page.getByTestId('project-productivity-accordion-button').click()
      await field(page, 'project-productivity-input').fill('2')
      await field(page, 'project-productivity-input').press('Enter')
      await page.getByTestId('project-productivity-save-button').click()
      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('6 人日')
      expect(saved('update_project_productivity')).toBe(1)

      await openView(page, 'settings')
      await field(page, 'default-productivity-input').fill('3')
      await field(page, 'default-productivity-input').press('Enter')
      await page.getByTestId('default-productivity-save-button').click()
      await expect(field(page, 'default-productivity-input')).toHaveValue('3.00')
      expect(saved('update_settings')).toBe(1)
    })
  })

  test.describe('SC-001 プロジェクト作成と Excel 出力の分岐', () => {
    test('名前が空または空白のみの場合はプロジェクトを作成できない', async ({ page }) => {
      await page.getByTestId('open-create-project-dialog-button').click()
      const name = field(page, 'project-name-input')
      const create = page.getByTestId('create-project-button')

      await expect(create).toBeDisabled()
      await name.fill('有効な名前')
      await expect(create).toBeEnabled()
      await name.fill('   ')
      await expect(create).toBeDisabled()
      await page.getByRole('dialog').getByRole('button', { name: 'キャンセル' }).click()

      await expect(page.getByText('最初のプロジェクトを作成してください')).toBeVisible()
      await expect(page.getByTestId('app-error-message')).toHaveCount(0)
      expect(backend.commands).not.toContain('create_project')
    })

    test('Excel の保存ダイアログをキャンセルして見積り作業に戻れる', async ({ page }) => {
      await createProject(page, '共有用見積り', '')
      await addFunctionEntry(page, {
        name: '受注登録',
        functionType: 'EI',
        det: '12',
        referenceCount: '2',
        note: ''
      })
      const cancelExport = backend.deferExcelExport()

      await page.getByRole('button', { name: '共有用見積り のオプション' }).click()
      await page.getByRole('menuitem', { name: '共有用見積り をExcelへエクスポート' }).click()
      await expect.poll(() => backend.commands).toContain('export_project_to_excel')
      await expect(page.getByTestId('open-create-project-dialog-button')).toBeDisabled()
      cancelExport()

      await expect(page.getByTestId('open-create-project-dialog-button')).toBeEnabled()
      await expect(page.getByTestId('app-error-message')).toHaveCount(0)
      await expect(page.getByTestId('summary-project-name')).toHaveText('共有用見積り')
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('4')
    })
  })

  test.describe('SC-001 プロジェクト個別の生産性', () => {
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
      await field(page, 'project-productivity-input').fill('0.004')
      await page.getByTestId('project-productivity-save-button').click()
      await expect(page.getByTestId('app-error-message')).toContainText(
        '生産性は0より大きい数値で入力してください。'
      )
      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('5 人日')

      await field(page, 'project-productivity-input').fill('1.5')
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
  })

  test.describe('SC-003 デフォルト生産性の変更', () => {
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
      await expect(field(page, 'default-productivity-input')).toHaveValue('1.25')

      // 丸めると 0 になる値は保存されず、入力エラーがメッセージバーに出る
      await field(page, 'default-productivity-input').fill('0.004')
      await page.getByTestId('default-productivity-save-button').click()
      await expect(page.getByTestId('app-error-message')).toContainText(
        '生産性は0より大きい数値で入力してください。'
      )

      await field(page, 'default-productivity-input').fill('1.00')
      await page.getByTestId('default-productivity-save-button').click()
      await expect(field(page, 'default-productivity-input')).toHaveValue('1.00')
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
      await expect(field(page, 'default-productivity-input')).toHaveValue('1.00')
    })
  })

  test.describe('SC-002 プロジェクトの複製・機能編集・削除', () => {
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
      await expect(field(page, 'function-name-input')).toBeVisible()

      await field(page, 'function-name-input').fill('商談詳細照会')
      await field(page, 'function-type-select').selectOption('EO')
      await field(page, 'det-input').fill('25')
      await field(page, 'reference-count-input').fill('4')
      await field(page, 'function-note-input').fill('詳細画面と履歴表示')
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

    test('機能の編集をキャンセルすると追加モードに戻る', async ({ page }) => {
      await createProject(page, '会計見積り', '')
      await addFunctionEntry(page, {
        name: '伝票登録',
        functionType: 'EI',
        det: '4',
        referenceCount: '1',
        note: ''
      })
      await page.getByRole('button', { name: '伝票登録 を編集' }).click()
      await field(page, 'function-name-input').fill('変更後の機能')
      await field(page, 'det-input').fill('25')
      await page.getByRole('button', { name: '編集をキャンセル' }).click()

      await expect(page.getByRole('heading', { name: '機能を追加' })).toBeVisible()
      await expect(field(page, 'function-name-input')).toHaveValue('')
      const entries = page.getByTestId('function-entry-table-body')
      await expect(entries.getByText('伝票登録')).toBeVisible()
      await expect(entries.getByText('変更後の機能')).toHaveCount(0)
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('3')
      expect(backend.commands).not.toContain('update_function_entry')
    })

    test('プロジェクト削除をキャンセルすると機能と集計も残る', async ({ page }) => {
      await createProject(page, '削除確認の見積り', '')
      await addFunctionEntry(page, {
        name: '伝票登録',
        functionType: 'EI',
        det: '4',
        referenceCount: '1',
        note: ''
      })
      await page.getByRole('button', { name: '削除確認の見積り のオプション' }).click()
      await page.getByRole('menuitem', { name: '削除確認の見積り プロジェクトを削除' }).click()
      const dialog = page.getByRole('dialog', { name: 'プロジェクトを削除しますか？' })
      await dialog.getByRole('button', { name: 'キャンセル' }).click()

      await expect(dialog).toBeHidden()
      await expect(page.getByTestId('project-list').getByText('削除確認の見積り')).toBeVisible()
      await expect(
        page.getByTestId('function-entry-table-body').getByText('伝票登録')
      ).toBeVisible()
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('3')
      expect(backend.commands).not.toContain('delete_project')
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

  test.describe('SC-003 初回起動と IFPUG 参照値', () => {
    test('初期値のデフォルト生産性が設定画面と新規プロジェクトに反映される', async ({ page }) => {
      await openView(page, 'settings')
      await expect(field(page, 'default-productivity-input')).toHaveValue('1.25')

      await openView(page, 'projects')
      await createProject(page, '初回見積', '初期値の確認')
      await page.getByTestId('project-productivity-accordion-button').click()
      await expect(field(page, 'project-productivity-input')).toHaveValue('1.25')
    })

    test('難易度ルールと重みは読み取り専用で表示される', async ({ page }) => {
      await openView(page, 'settings')

      await expect(page.getByRole('table').first()).toBeVisible()
      // 画面全体で編集できる欄はデフォルト生産性だけ。
      const editable = page.locator('input, textarea, select, [contenteditable="true"]')
      await expect(editable).toHaveCount(1)
      await expect(
        page.getByTestId('default-productivity-input').locator('input, textarea, select')
      ).toHaveCount(1)
    })
  })

  test.describe('SC-002 プロジェクト名の変更', () => {
    test('新しい名前が空または空白のみの場合は改名できない', async ({ page }) => {
      await createProject(page, '保存済みの名前', '')
      await page.getByRole('button', { name: '保存済みの名前 のオプション' }).click()
      await page.getByRole('menuitem', { name: '保存済みの名前 の名前を変更' }).click()
      const dialog = page.getByRole('dialog', { name: 'プロジェクト名を変更' })
      const name = dialog.getByRole('textbox', { name: '新しいプロジェクト名' })
      const rename = dialog.getByRole('button', { name: '変更する' })

      await expect(rename).toBeEnabled()
      await name.fill('')
      await expect(rename).toBeDisabled()
      await name.fill('   ')
      await expect(rename).toBeDisabled()
      await dialog.getByRole('button', { name: 'キャンセル' }).click()

      await expect(page.getByTestId('summary-project-name')).toHaveText('保存済みの名前')
      await expect(page.getByTestId('app-error-message')).toHaveCount(0)
      expect(backend.commands).not.toContain('rename_project')
    })

    test('名前を変更できる', async ({ page }) => {
      await createProject(page, '旧名称', '共有前の確認')

      await page.getByRole('button', { name: '旧名称 のオプション' }).click()
      await page.getByRole('menuitem', { name: '旧名称 の名前を変更' }).click()
      await page.getByRole('dialog').getByRole('textbox').fill('新名称')
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /保存|変更/ })
        .click()
      await expect(page.getByTestId('summary-project-name')).toHaveText('新名称')

      const projectList = page.getByTestId('project-list')
      await expect(projectList.getByText('新名称', { exact: true })).toBeVisible()
      await expect(projectList.getByText('旧名称', { exact: true })).toHaveCount(0)
    })
  })

  test.describe('SC-001 備考の表示', () => {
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

  test.describe('SC-004 CLI の保存結果を起動中の GUI へ反映', () => {
    test('外部変更通知で一覧と選択中の明細・集計を再読込する', async ({ page }) => {
      await createProject(page, '試算中の案件', '')
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('0')

      await backend.applyExternalChange({
        selectedProjectName: '試算中の案件',
        newProjectName: 'CLI で作成した案件',
        entryName: 'CLI で登録した機能'
      })

      await expect(page.getByTestId('project-list').getByText('CLI で作成した案件')).toBeVisible()
      await expect(page.getByTestId('summary-project-name')).toHaveText('試算中の案件')
      await expect(
        page.getByTestId('function-entry-table-body').getByText('CLI で登録した機能')
      ).toBeVisible()
      await expect(page.getByTestId('summary-function-count')).toHaveText('1')
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('4')
      await expect(page.getByTestId('summary-estimated-effort')).toHaveText('5 人日')
    })
  })

  test.describe('SC-005 自動アップデート', () => {
    test('確認・ダウンロード中も計測でき、取得後にインストールを要求できる', async ({ page }) => {
      const check = page.getByRole('button', { name: '更新を確認' })
      const install = page.getByRole('button', { name: '今すぐインストール' })

      await backend.setUpdateState({ status: 'checking', message: '更新を確認しています。' })
      await expect(page.getByText('更新を確認しています。')).toBeVisible()
      await expect(check).toBeDisabled()
      await expect(install).toBeDisabled()
      await createProject(page, '更新確認中の見積り', '')

      await backend.setUpdateState({
        status: 'available',
        version: '0.6.0',
        message: '新しいバージョンを検出しました。'
      })
      await expect(page.getByText('新しいバージョンを検出しました。')).toBeVisible()
      await expect(install).toBeDisabled()

      await backend.setUpdateState({
        status: 'downloading',
        version: '0.6.0',
        message: '更新をダウンロードしています。',
        progress: { percent: 50, transferred: 50, total: 100 }
      })
      await expect(page.getByText('更新をダウンロードしています。')).toBeVisible()
      await expect(check).toBeDisabled()
      await expect(install).toBeDisabled()
      await addFunctionEntry(page, {
        name: '受注登録',
        functionType: 'EI',
        det: '12',
        referenceCount: '2',
        note: ''
      })
      await expect(page.getByTestId('summary-total-ufp')).toHaveText('4')

      await backend.setUpdateState({
        status: 'ready',
        version: '0.6.0',
        message: '更新を適用できます。'
      })
      await expect(page.getByText('0.6.0', { exact: true })).toBeVisible()
      await expect(check).toBeDisabled()
      await expect(install).toBeEnabled()
      expect(backend.commands).not.toContain('install_update')
      await install.click()
      await expect.poll(() => backend.commands).toContain('install_update')
    })

    test('macOS では手動ダウンロードのページを開ける', async ({ page }) => {
      await backend.setUpdateState({
        status: 'manual',
        version: '0.6.0',
        message: '手動で更新できます。'
      })

      await expect(page.getByText('0.6.0', { exact: true })).toBeVisible()
      await expect(page.getByText('手動で更新できます。')).toBeVisible()
      await expect(page.getByRole('button', { name: '今すぐインストール' })).toHaveCount(0)
      await expect(page.getByRole('button', { name: '更新を確認' })).toBeDisabled()
      await page.getByRole('button', { name: 'ダウンロードページを開く' }).click()
      await expect.poll(() => backend.commands).toContain('open_release_page')
      expect(backend.commands).not.toContain('install_update')
    })

    test('確認失敗後も作業を続けられ、再確認で最新版ならカードが消える', async ({ page }) => {
      const check = page.getByRole('button', { name: '更新を確認' })
      await backend.setUpdateState({
        status: 'error',
        message: '更新フィードへの接続に失敗しました。'
      })

      await expect(page.getByText('更新フィードへの接続に失敗しました。')).toBeVisible()
      await expect(check).toBeEnabled()
      await expect(page.getByRole('button', { name: '今すぐインストール' })).toBeDisabled()
      await createProject(page, '更新エラー中の見積り', '')

      await check.click()
      await expect.poll(() => backend.commands).toContain('check_for_updates')
      await expect(page.getByText('更新を確認しています。')).toBeVisible()
      await expect(check).toBeDisabled()
      await backend.setUpdateState({ status: 'idle' })

      await expect(page.getByText('アプリの更新')).toHaveCount(0)
      await expect(page.getByTestId('summary-project-name')).toHaveText('更新エラー中の見積り')
    })
  })
})

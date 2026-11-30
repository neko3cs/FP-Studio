import '../../../test/setup'
import { FluentProvider, webLightTheme } from '@fluentui/react-components'
import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { describe, expect, it } from 'vitest'

import { FunctionEntryForm } from './FunctionEntryForm'

type FormProps = React.ComponentProps<typeof FunctionEntryForm>

const noopFieldChange: FormProps['onFieldChange'] = () => undefined
const noop = (): void => undefined

function renderForm(overrides: Partial<FormProps> = {}): void {
  const props: FormProps = {
    projectName: 'プロジェクト',
    values: {
      name: '',
      functionType: 'EI',
      det: '4',
      referenceCount: '1',
      note: ''
    },
    preview: null,
    canSubmit: false,
    isEditing: false,
    isBusy: false,
    onFieldChange: noopFieldChange,
    onCancel: noop,
    onSubmit: noop,
    ...overrides
  }

  render(
    <FluentProvider theme={webLightTheme}>
      <FunctionEntryForm {...props} />
    </FluentProvider>
  )
}

describe('機能入力フォーム', () => {
  describe('モードによる見出しの切り替え', () => {
    it('機能追加モードでは見出しに「機能を追加」と表示する', () => {
      renderForm()

      const heading = screen.getByRole('heading', {
        name: /機能を追加$/
      })
      expect(heading.textContent).toBe('機能を追加')
    })

    it('機能編集モードでは見出しに「機能を編集」と表示する', () => {
      renderForm({ isEditing: true })

      const heading = screen.getByRole('heading', {
        name: /機能を編集$/
      })
      expect(heading.textContent).toBe('機能を編集')
    })
  })

  describe('用語ヘルプダイアログの表示', () => {
    it.each([
      [
        'Function Type',
        'function-help-button-functionType',
        'Function Type とは？',
        'EI（External Input）'
      ],
      [
        'FTR/RET',
        'function-help-button-reference',
        'FTR/RET とは？',
        'FTR（File Type Referenced）'
      ],
      ['DET', 'function-help-button-det', 'DET とは？', 'Data Element']
    ] as const)(
      '%s のヘルプボタンをクリックすると説明ダイアログが開閉する',
      (_label, buttonTestId, expectedTitle, expectedDescription) => {
        renderForm()

        const [helpButton] = screen.getAllByTestId(buttonTestId)
        expect(screen.queryByTestId('function-help-dialog-title')).toBeNull()

        fireEvent.click(helpButton)

        expect(screen.getByTestId('function-help-dialog-title').textContent).toBe(expectedTitle)
        expect(screen.getByTestId('function-help-dialog-description').textContent).toContain(
          expectedDescription
        )

        fireEvent.click(screen.getByTestId('function-help-dialog-close'))

        expect(screen.queryByTestId('function-help-dialog-title')).toBeNull()
      }
    )
  })

  describe('難易度と FP のプレビュー表示', () => {
    it('プレビューがあるときは難易度と FP をバッジに表示する', () => {
      renderForm({ preview: { difficulty: 'Average', functionPoints: 4 } })
      expect(screen.getByTestId('function-preview').textContent).toBe('Average / 4 FP')
    })

    it('プレビューが無いときはバッジに「入力待ち」を表示する', () => {
      renderForm({ preview: null })
      expect(screen.getByTestId('function-preview').textContent).toBe('入力待ち')
    })
  })

  describe('アコーディオンの折りたたみ制御', () => {
    it('追加モードで折りたたむと入力フォームを隠す', () => {
      renderForm()
      expect(screen.getByTestId('det-input')).toBeTruthy()

      fireEvent.click(screen.getByTestId('function-form-accordion-button'))

      expect(screen.queryByTestId('det-input')).toBeNull()
    })

    it('編集モードでは折りたたみ操作をしても入力フォームを表示し続ける', () => {
      renderForm({ isEditing: true })

      fireEvent.click(screen.getByTestId('function-form-accordion-button'))

      expect(screen.getByTestId('det-input')).toBeTruthy()
      expect(screen.getByTestId('cancel-edit-button')).toBeTruthy()
    })
  })

  describe('送信ボタンの有効・無効', () => {
    it('送信できない入力のときは追加ボタンを無効化する', () => {
      renderForm({ canSubmit: false, isBusy: false })
      expect(screen.getByTestId('add-function-button')).toHaveProperty('disabled', true)
    })

    it('処理中は送信できる入力でも追加ボタンを無効化する', () => {
      renderForm({ canSubmit: true, isBusy: true })
      expect(screen.getByTestId('add-function-button')).toHaveProperty('disabled', true)
    })

    it('送信できる入力かつ処理中でないときは追加ボタンを有効化する', () => {
      renderForm({ canSubmit: true, isBusy: false })
      expect(screen.getByTestId('add-function-button')).toHaveProperty('disabled', false)
    })
  })
})

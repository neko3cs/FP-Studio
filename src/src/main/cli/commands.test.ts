import { describe, expect, it } from 'vitest'

import { parseCommand } from './commands'

describe('CLI の引数解析', () => {
  describe('案内するコマンドの範囲', () => {
    it.each([{ args: [] }, { args: ['--help'] }])(
      'ルートのヘルプはコマンド一覧を表示する（$args）',
      ({ args }) => {
        expect(parseCommand(args)).toEqual(expect.stringContaining('function preview'))
      }
    )

    it('グループのヘルプはそのグループのコマンドを表示する', () => {
      const result = parseCommand(['settings', '--help'])

      expect(result).toEqual(expect.stringContaining('set-default-productivity'))
      expect(result).not.toEqual(expect.stringContaining('function preview'))
    })

    it('必須オプションの無いコマンドにも使用例がある', () => {
      expect(parseCommand(['project', 'list', '--help'])).toEqual(
        expect.stringContaining('例: fp-studio project list')
      )
    })

    it.each([
      { args: ['missing'], message: '不明なコマンドグループ' },
      { args: ['project', 'missing'], message: '不明なコマンド' }
    ])('$args を指定した場合は $message として扱う', ({ args, message }) => {
      expect(() => parseCommand(args)).toThrow(message)
    })
  })

  describe('サブコマンドのヘルプ', () => {
    it.each(['--help', '-h'])('%s と通常のオプションを併用してヘルプを表示できる', (help) => {
      const result = parseCommand(['function', 'add', '--type', 'EI', help])

      expect(result).toEqual(expect.stringContaining('使用法: fp-studio function add'))
      expect(result).toEqual(expect.stringContaining('--reference-count'))
    })

    it('等号で指定した --help は名前の値として受け取る', () => {
      expect(parseCommand(['project', 'create', '--name=--help'])).toMatchObject({
        writes: true
      })
    })

    it('構文が不正なオプションはヘルプと併用してもエラーになる', () => {
      expect(() => parseCommand(['project', 'list', '--typo', '--help'])).toThrow('--typo')
    })
  })

  describe('コマンドごとの入力制約', () => {
    it.each([
      { name: '必須の名称を省略した', args: ['project', 'create'], message: '--name は必須' },
      {
        name: '同じオプションを繰り返した',
        args: ['project', 'create', '--name=案件A', '--name=案件B'],
        message: '--name が重複'
      },
      {
        name: '無効な機能種別を指定した',
        args: ['function', 'preview', '--type=不明', '--det=1', '--reference-count=0'],
        message: '--type は EI, EO, EQ, ILF, EIF'
      },
      {
        name: 'Excel 以外の拡張子を指定した',
        args: ['project', 'export', '--project-id=1', '--output=result.csv'],
        message: '--output は .xlsx'
      }
    ])('$name 場合は操作を組み立てずにエラーを返す', ({ args, message }) => {
      expect(() => parseCommand(args)).toThrow(message)
    })
  })
})

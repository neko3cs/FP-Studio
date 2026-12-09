import { parseArgs } from 'node:util'
import { open, unlink } from 'node:fs/promises'
import { extname, resolve } from 'node:path'

import {
  FUNCTION_TYPES,
  type FunctionEntry,
  type FunctionPointAnalysis,
  type FunctionType,
  type ProjectDetail,
  type ProjectSummary,
  type StudioSettings
} from '@shared/fp'

import { buildProjectWorkbook } from '../export/project-excel'
import { previewFunctionEntry, type StudioService } from '../services/studio-service'

type Options = Record<string, string>
type CommandResult =
  | ProjectSummary[]
  | ProjectDetail
  | FunctionEntry[]
  | StudioSettings
  | FunctionPointAnalysis
  | void
  | (() => Promise<{ output: string }>)

interface Command {
  description: string
  required?: string[]
  optional?: string[]
  example?: string[]
  writes?: boolean
  run: (studio: StudioService, values: Options) => CommandResult
}

const optionHelp: Record<string, string> = {
  'project-id': 'プロジェクト ID（project list の id）',
  'entry-id': '機能 ID（function list の id）',
  name: '名称（空白のみは不可）',
  description: 'プロジェクトの説明（省略時は空文字）',
  type: `Function Type（${FUNCTION_TYPES.join(', ')}）`,
  det: 'DET（1 以上の整数）',
  'reference-count': 'FTR（EI/EO/EQ）または RET（ILF/EIF）。0 以上の整数',
  note: '備考（省略時は空文字）',
  productivity: '生産性（人日/FP）。小数第2位に丸めた結果が 0 より大きい数値',
  output: '出力先の .xlsx パス（親ディレクトリは作成済みで、ファイルは未作成）'
}

function getProject(
  studio: StudioService,
  projectId: string
): NonNullable<ReturnType<StudioService['getProjectDetail']>> {
  const project = studio.getProjectDetail(projectId)
  if (!project) throw new Error('対象のプロジェクトが見つかりません。')
  return project
}

function counts(values: Options): {
  functionType: FunctionType
  det: number
  referenceCount: number
} {
  return {
    functionType: values.type as FunctionType,
    det: Number(values.det),
    referenceCount: Number(values['reference-count'])
  }
}

const entryFields = ['name', 'type', 'det', 'reference-count']
const entryExample = ['受注登録', 'EI', '4', '1']

const commands: Record<string, Record<string, Command>> = {
  project: {
    list: {
      description: 'プロジェクト一覧と各プロジェクトの集計を取得する',
      run: (studio) => studio.listProjects()
    },
    get: {
      description: '指定したプロジェクトの詳細・機能一覧・集計を取得する',
      required: ['project-id'],
      run: (studio, values) => getProject(studio, values['project-id'])
    },
    create: {
      description: 'プロジェクトを作成する',
      required: ['name'],
      optional: ['description'],
      example: ['受注管理'],
      writes: true,
      run: (studio, values) =>
        studio.createProject({ name: values.name, description: values.description ?? '' })
    },
    rename: {
      description: 'プロジェクト名を変更する',
      required: ['project-id', 'name'],
      example: ['PROJECT_ID', '受注管理'],
      writes: true,
      run: (studio, values) =>
        studio.renameProject({ projectId: values['project-id'], name: values.name })
    },
    duplicate: {
      description: '機能と生産性を含めてプロジェクトを複製する',
      required: ['project-id'],
      writes: true,
      run: (studio, values) => studio.duplicateProject({ projectId: values['project-id'] })
    },
    delete: {
      description: 'プロジェクトと所属する機能を削除する',
      required: ['project-id'],
      writes: true,
      run: (studio, values) => studio.deleteProject(values['project-id'])
    },
    'set-productivity': {
      description: 'プロジェクトの生産性を設定する',
      required: ['project-id', 'productivity'],
      example: ['PROJECT_ID', '1.5'],
      writes: true,
      run: (studio, values) =>
        studio.updateProjectProductivity({
          projectId: values['project-id'],
          productivity: Number(values.productivity)
        })
    },
    export: {
      description: 'プロジェクトを Excel に出力する',
      required: ['project-id', 'output'],
      example: ['PROJECT_ID', '"受注見積り.xlsx"'],
      run: (studio, values) => {
        const output = resolve(values.output)
        const workbook = buildProjectWorkbook(
          getProject(studio, values['project-id']),
          studio.getSettings()
        )
        return async () => {
          const buffer = await workbook.xlsx.writeBuffer()
          const file = await open(output, 'wx')
          try {
            try {
              await file.writeFile(new Uint8Array(buffer))
            } finally {
              await file.close()
            }
          } catch (error) {
            await unlink(output)
            throw error
          }
          return { output }
        }
      }
    }
  },
  function: {
    list: {
      description: '指定したプロジェクトの機能一覧を取得する',
      required: ['project-id'],
      run: (studio, values) => getProject(studio, values['project-id']).entries
    },
    add: {
      description: '機能を登録し、更新後のプロジェクト詳細を返す',
      required: ['project-id', ...entryFields],
      optional: ['note'],
      example: ['PROJECT_ID', ...entryExample],
      writes: true,
      run: (studio, values) =>
        studio.createFunctionEntry({
          projectId: values['project-id'],
          name: values.name,
          note: values.note ?? '',
          ...counts(values)
        })
    },
    edit: {
      description: '機能の入力項目を置き換え、更新後のプロジェクト詳細を返す',
      required: ['project-id', 'entry-id', ...entryFields],
      optional: ['note'],
      example: ['PROJECT_ID', 'ENTRY_ID', ...entryExample],
      writes: true,
      run: (studio, values) =>
        studio.updateFunctionEntry({
          projectId: values['project-id'],
          entryId: values['entry-id'],
          name: values.name,
          note: values.note ?? '',
          ...counts(values)
        })
    },
    delete: {
      description: '機能を削除し、更新後のプロジェクト詳細を返す',
      required: ['project-id', 'entry-id'],
      writes: true,
      run: (studio, values) =>
        studio.deleteFunctionEntry({
          projectId: values['project-id'],
          entryId: values['entry-id']
        })
    },
    preview: {
      description: '保存せずに難易度と FP を算出する',
      required: ['type', 'det', 'reference-count'],
      example: ['EI', '4', '1'],
      run: (studio, values) => previewFunctionEntry(counts(values), studio.getSettings())
    }
  },
  settings: {
    get: {
      description: 'デフォルト生産性と読み取り専用の IFPUG 難易度ルール・重み表を取得する',
      run: (studio) => studio.getSettings()
    },
    'set-default-productivity': {
      description: '以後に作成するプロジェクトのデフォルト生産性を設定する',
      required: ['productivity'],
      example: ['1.5'],
      writes: true,
      run: (studio, values) =>
        studio.updateSettings({ defaultProductivity: Number(values.productivity) })
    }
  }
}

const outputHelp = [
  '標準出力: 成功時は JSON（--help はテキスト）。プロジェクト削除の成功は {"ok":true}。',
  '標準エラー: 失敗時は {"error":"メッセージ"}。終了コード: 0 成功、1 操作エラー、2 引数エラー。',
  '確認プロンプトはありません。削除は指定した ID に対して即座に実行されます。',
  'ヘルプ: --help または -h。ハイフンから始まる値は --名前=値 で指定してください。'
]

function help(group?: string, action?: string, command?: Command): string {
  if (!group) {
    return [
      '使用法: fp-studio <project|function|settings> <command> [options]',
      '各コマンドのオプションと使用例: fp-studio <group> <command> --help',
      '例: fp-studio project list',
      '',
      ...Object.entries(commands).flatMap(([name, groupCommands]) =>
        Object.entries(groupCommands).map(
          ([verb, item]) => `  ${name} ${verb}  ${item.description}`
        )
      ),
      '',
      ...outputHelp,
      'データ保存先は GUI と共通です。FP_STUDIO_APP_DATA_PATH に絶対パスを指定して変更できます。'
    ].join('\n')
  }

  if (!command) {
    return [
      `使用法: fp-studio ${group} <command> [options]`,
      ...Object.entries(commands[group]).map(([verb, item]) => `  ${verb}  ${item.description}`),
      `詳細: fp-studio ${group} <command> --help`,
      '',
      ...outputHelp
    ].join('\n')
  }

  const prefix = `fp-studio ${group} ${action}`
  const required = command.required ?? []
  const optional = command.optional ?? []
  const example = required.map(
    (option, index) =>
      `--${option} ${command.example?.[index] ?? option.toUpperCase().replaceAll('-', '_')}`
  )
  return [
    command.description,
    `使用法: ${[
      prefix,
      ...required.map((option) => `--${option} <値>`),
      ...optional.map((option) => `[--${option} <値>]`)
    ].join(' ')}`,
    ...required.map((option) => `  --${option}  必須。 ${optionHelp[option]}`),
    ...optional.map((option) => `  --${option}  任意。 ${optionHelp[option]}`),
    `例: ${[prefix, ...example].join(' ')}`,
    '',
    ...outputHelp
  ].join('\n')
}

export function parseCommand(args: string[]):
  | string
  | {
      writes: boolean
      run: (studio: StudioService) => CommandResult
    } {
  const [group, action, ...options] = args
  if (!group || (args.length === 1 && ['--help', '-h'].includes(group))) return help()
  if (!Object.hasOwn(commands, group))
    throw new Error(`不明なコマンドグループ: ${group}。--help を参照してください。`)
  if (!action || (args.length === 2 && ['--help', '-h'].includes(action))) return help(group)
  if (!Object.hasOwn(commands[group], action))
    throw new Error(`不明なコマンド: ${group} ${action}。--help を参照してください。`)

  const command = commands[group][action]
  const required = command.required ?? []
  const parsed = parseArgs({
    args: options,
    options: {
      ...Object.fromEntries(
        [...required, ...(command.optional ?? [])].map((name) => [name, { type: 'string' }])
      ),
      help: { type: 'boolean', short: 'h' }
    },
    tokens: true
  })
  if (parsed.values.help) return help(group, action, command)

  const values: Options = {}
  for (const token of parsed.tokens) {
    if (token.kind !== 'option' || token.value === undefined) continue
    if (Object.hasOwn(values, token.name)) throw new Error(`--${token.name} が重複しています。`)
    values[token.name] = token.value
  }

  for (const name of required) {
    if (!values[name]?.trim()) throw new Error(`--${name} は必須です。`)
  }
  if (values.type && !FUNCTION_TYPES.some((type) => type === values.type)) {
    throw new Error(`--type は ${FUNCTION_TYPES.join(', ')} から指定してください。`)
  }
  if (values.output && extname(values.output).toLowerCase() !== '.xlsx') {
    throw new Error('--output は .xlsx ファイルを指定してください。')
  }

  return { writes: command.writes === true, run: (studio) => command.run(studio, values) }
}

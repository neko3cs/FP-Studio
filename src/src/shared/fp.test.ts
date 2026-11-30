import { describe, expect, it } from 'vitest'

import {
  DEFAULT_DIFFICULTY_RULES,
  DEFAULT_WEIGHT_TABLE,
  FUNCTION_TYPES,
  analyzeFunctionPoint,
  buildProjectSummary,
  buildProjectTotals,
  getReferenceLabel,
  isDataFunction,
  resolveDifficultyRules,
  resolveWeightTable,
  type FunctionEntry
} from './fp'

// specification.md「難易度と FP の決定規則」
// DET は境界値未満（<）、参照数は境界値以下（<=）でバケットを判定する。
// 3×3 マトリクス（行=参照数バケット, 列=DET バケット）:
//   Low/Low/Average, Low/Average/High, Average/High/High
describe('ファンクションポイントの分析', () => {
  describe('境界値の両側判定（DET は <、参照数は <=）', () => {
    // 参照数を中バケットに固定し、DET の各境界値の両側で難易度が切り替わることを検証する
    it.each(DEFAULT_DIFFICULTY_RULES)(
      '$functionType の DET 境界（$det.0, $det.1）を < で判定する',
      ({ functionType, det: [mediumStart, highStart], reference: [lowUpper] }) => {
        const midRef = lowUpper + 1
        const weights = DEFAULT_WEIGHT_TABLE[functionType]

        expect(analyzeFunctionPoint(functionType, mediumStart - 1, midRef)).toEqual({
          difficulty: 'Low',
          functionPoints: weights.Low
        })
        expect(analyzeFunctionPoint(functionType, mediumStart, midRef)).toEqual({
          difficulty: 'Average',
          functionPoints: weights.Average
        })
        expect(analyzeFunctionPoint(functionType, highStart - 1, midRef)).toEqual({
          difficulty: 'Average',
          functionPoints: weights.Average
        })
        expect(analyzeFunctionPoint(functionType, highStart, midRef)).toEqual({
          difficulty: 'High',
          functionPoints: weights.High
        })
      }
    )

    // DET を中バケットに固定し、参照数の各境界値の両側で難易度が切り替わることを検証する
    it.each(DEFAULT_DIFFICULTY_RULES)(
      '$functionType の参照数境界（$reference.0, $reference.1）を <= で判定する',
      ({ functionType, det: [mediumStart], reference: [lowUpper, midUpper] }) => {
        const weights = DEFAULT_WEIGHT_TABLE[functionType]

        expect(analyzeFunctionPoint(functionType, mediumStart, lowUpper)).toEqual({
          difficulty: 'Low',
          functionPoints: weights.Low
        })
        expect(analyzeFunctionPoint(functionType, mediumStart, lowUpper + 1)).toEqual({
          difficulty: 'Average',
          functionPoints: weights.Average
        })
        expect(analyzeFunctionPoint(functionType, mediumStart, midUpper)).toEqual({
          difficulty: 'Average',
          functionPoints: weights.Average
        })
        expect(analyzeFunctionPoint(functionType, mediumStart, midUpper + 1)).toEqual({
          difficulty: 'High',
          functionPoints: weights.High
        })
      }
    )
  })

  describe('3×3 難易度マトリクスと重み表の網羅', () => {
    const expectedMatrix = [
      ['Low', 'Low', 'Average'],
      ['Low', 'Average', 'High'],
      ['Average', 'High', 'High']
    ] as const

    it.each(FUNCTION_TYPES)(
      '%s の全 9 バケット組み合わせで難易度と重みが一致する',
      (functionType) => {
        const rule = DEFAULT_DIFFICULTY_RULES.find((r) => r.functionType === functionType)!
        const [mediumStart, highStart] = rule.det
        const [lowUpper, midUpper] = rule.reference
        const detValues = [mediumStart - 1, mediumStart, highStart]
        const referenceValues = [lowUpper, lowUpper + 1, midUpper + 1]

        referenceValues.forEach((ref, refIdx) => {
          detValues.forEach((det, detIdx) => {
            const difficulty = expectedMatrix[refIdx][detIdx]
            expect(analyzeFunctionPoint(functionType, det, ref)).toEqual({
              difficulty,
              functionPoints: DEFAULT_WEIGHT_TABLE[functionType][difficulty]
            })
          })
        })
      }
    )
  })

  describe('カスタム設定の適用とフォールバック', () => {
    it('指定した機能種別だけ難易度ルールを上書きでき、未指定は既定値を使う', () => {
      const customRules = DEFAULT_DIFFICULTY_RULES.map((rule) =>
        rule.functionType === 'EI'
          ? { functionType: 'EI' as const, det: [10, 20] as const, reference: [2, 4] as const }
          : rule
      )

      expect(analyzeFunctionPoint('EI', 10, 3, { difficultyRules: customRules })).toEqual({
        difficulty: 'Average',
        functionPoints: 4
      })
      expect(analyzeFunctionPoint('EO', 6, 2, { difficultyRules: customRules })).toEqual({
        difficulty: 'Average',
        functionPoints: 5
      })
    })

    it('指定した重みを上書きでき、NaN など無効な値は既定値にフォールバックする', () => {
      const customWeightTable = {
        ...DEFAULT_WEIGHT_TABLE,
        EI: { Low: 30, Average: Number.NaN, High: 60 }
      }

      expect(analyzeFunctionPoint('EI', 4, 1, { weightTable: customWeightTable })).toEqual({
        difficulty: 'Low',
        functionPoints: 30
      })
      expect(analyzeFunctionPoint('EI', 5, 2, { weightTable: customWeightTable })).toEqual({
        difficulty: 'Average',
        functionPoints: 4
      })
      expect(analyzeFunctionPoint('EO', 6, 2, { weightTable: customWeightTable })).toEqual({
        difficulty: 'Average',
        functionPoints: 5
      })
    })
  })
})

describe('プロジェクト集計', () => {
  describe('機能件数・合計UFP・概算工数の算出', () => {
    it('複数の機能エントリと生産性から集計値を正確に計算する', () => {
      const entries: FunctionEntry[] = [
        {
          id: '1',
          projectId: 'p1',
          name: '顧客登録',
          functionType: 'EI',
          det: 12,
          referenceCount: 2,
          difficulty: 'Average',
          functionPoints: 4,
          note: '',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        },
        {
          id: '2',
          projectId: 'p1',
          name: '顧客マスタ',
          functionType: 'ILF',
          det: 30,
          referenceCount: 3,
          difficulty: 'Average',
          functionPoints: 10,
          note: '',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        }
      ]

      expect(buildProjectTotals(entries, 1.25)).toEqual({
        functionCount: 2,
        totalFunctionPoints: 14,
        estimatedEffortDays: 17.5
      })
    })

    it('機能が0件のときは全ての集計値が0になる', () => {
      expect(buildProjectTotals([], 1.5)).toEqual({
        functionCount: 0,
        totalFunctionPoints: 0,
        estimatedEffortDays: 0
      })
    })
  })

  describe('プロジェクトサマリーの構築', () => {
    it('プロジェクト情報に集計結果を合わせて返す', () => {
      expect(
        buildProjectSummary(
          {
            id: 'p1',
            name: '案件A',
            description: '説明',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
            productivity: 1.333
          },
          [
            {
              id: '1',
              projectId: 'p1',
              name: '照会',
              functionType: 'EQ',
              det: 8,
              referenceCount: 2,
              difficulty: 'Average',
              functionPoints: 4,
              note: '',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z'
            }
          ]
        )
      ).toEqual({
        id: 'p1',
        name: '案件A',
        description: '説明',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        productivity: 1.333,
        functionCount: 1,
        totalFunctionPoints: 4,
        estimatedEffortDays: 5.33
      })
    })
  })
})

describe('機能の分類', () => {
  describe('データ機能かどうかの判定', () => {
    it.each([
      ['ILF', true],
      ['EIF', true],
      ['EI', false],
      ['EO', false],
      ['EQ', false]
    ] as const)('%s がデータ機能かどうかは %s と判定する', (functionType, expected) => {
      expect(isDataFunction(functionType)).toBe(expected)
    })
  })

  describe('参照ラベルの取得', () => {
    it.each([
      ['ILF', 'RET'],
      ['EIF', 'RET'],
      ['EI', 'FTR'],
      ['EO', 'FTR'],
      ['EQ', 'FTR']
    ] as const)('%s の参照ラベルは %s である', (functionType, expected) => {
      expect(getReferenceLabel(functionType)).toBe(expected)
    })
  })
})

// specification.md「難易度と FP の決定規則」「設定の読み取りと復旧」
describe('算出に使う難易度ルールと重みの決定', () => {
  describe('難易度ルール', () => {
    it('一覧でないときは IFPUG 標準の難易度ルールを使う', () => {
      expect(resolveDifficultyRules(undefined)).toEqual(DEFAULT_DIFFICULTY_RULES)
      expect(resolveDifficultyRules({ functionType: 'EI' })).toEqual(DEFAULT_DIFFICULTY_RULES)
    })

    it('オブジェクトでない要素（null・文字列・数値）は無視して標準値で補う', () => {
      expect(resolveDifficultyRules([null, 'EI', 3])).toEqual(DEFAULT_DIFFICULTY_RULES)
    })

    it('未知の Function Type のルールは無視する', () => {
      expect(
        resolveDifficultyRules([{ functionType: 'XX', det: [1, 2], reference: [1, 2] }])
      ).toEqual(DEFAULT_DIFFICULTY_RULES)
    })

    it('設定にある Function Type は設定の値を、無い Function Type は標準値を、Function Type の順に返す', () => {
      const customEq = { functionType: 'EQ', det: [7, 21], reference: [2, 4] }

      expect(resolveDifficultyRules([customEq])).toEqual([
        DEFAULT_DIFFICULTY_RULES[0],
        DEFAULT_DIFFICULTY_RULES[1],
        customEq,
        DEFAULT_DIFFICULTY_RULES[3],
        DEFAULT_DIFFICULTY_RULES[4]
      ])
    })
  })

  describe('重み', () => {
    it('表でないときは IFPUG 標準の重みを使う', () => {
      expect(resolveWeightTable(undefined)).toEqual(DEFAULT_WEIGHT_TABLE)
      expect(resolveWeightTable(null)).toEqual(DEFAULT_WEIGHT_TABLE)
      expect(resolveWeightTable([1, 2, 3])).toEqual(DEFAULT_WEIGHT_TABLE)
    })

    it('数値でない項目と、行がオブジェクトでない Function Type だけ標準値を使う', () => {
      expect(
        resolveWeightTable({ EI: { Low: 30, Average: '40', High: null }, EO: 5, EQ: null })
      ).toEqual({ ...DEFAULT_WEIGHT_TABLE, EI: { Low: 30, Average: 4, High: 6 } })
    })
  })
})

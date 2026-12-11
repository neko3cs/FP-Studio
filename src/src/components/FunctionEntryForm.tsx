import { useState, type ReactNode } from 'react'

import '../setup/node-filter'

import {
  Badge,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Input,
  makeStyles,
  mergeClasses,
  Select,
  Text,
  Textarea,
  Title3,
  tokens
} from '@fluentui/react-components'

import type { FunctionPointAnalysis, FunctionType } from '../domain/fp'
import { FUNCTION_TYPES, getReferenceLabel } from '../domain/fp'

type HelpTopic = 'functionType' | 'det' | 'reference'

const difficultyColorMap: Record<
  FunctionPointAnalysis['difficulty'],
  'success' | 'warning' | 'danger'
> = {
  Low: 'success',
  Average: 'warning',
  High: 'danger'
}

interface FunctionEntryFormProps {
  projectName: string
  values: {
    name: string
    functionType: FunctionType
    det: string
    referenceCount: string
    note: string
  }
  preview: FunctionPointAnalysis | null
  canSubmit: boolean
  isEditing: boolean
  isBusy: boolean
  onFieldChange: (
    field: 'name' | 'functionType' | 'det' | 'referenceCount' | 'note',
    value: string
  ) => void
  onCancel: () => void
  onSubmit: () => void
}

const useStyles = makeStyles({
  surface: {
    flexShrink: 0,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow2
  },
  surfaceEditing: {
    border: `1px solid ${tokens.colorBrandStroke1}`
  },
  headerButton: {
    width: '100%',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: '44px',
    paddingTop: tokens.spacingVerticalXS,
    paddingRight: tokens.spacingHorizontalL,
    paddingBottom: tokens.spacingVerticalXS,
    paddingLeft: tokens.spacingHorizontalL,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: 'transparent',
    fontWeight: tokens.fontWeightRegular
  },
  headerButtonEditing: {
    backgroundColor: tokens.colorBrandBackground2,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0
  },
  headerContent: {
    minWidth: 0,
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalM
  },
  sectionTitle: {
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    fontWeight: tokens.fontWeightSemibold
  },
  previewBadge: {
    maxWidth: '100%',
    fontVariantNumeric: 'tabular-nums'
  },
  chevron: {
    display: 'inline-block',
    color: tokens.colorNeutralForeground3,
    transitionDuration: '160ms',
    transitionProperty: 'transform'
  },
  chevronOpen: {
    transform: 'rotate(180deg)'
  },
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    paddingTop: tokens.spacingVerticalM,
    paddingRight: tokens.spacingHorizontalL,
    paddingBottom: tokens.spacingVerticalM,
    paddingLeft: tokens.spacingHorizontalL,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`
  },
  grid: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'minmax(0, 2.2fr) minmax(0, 1fr) minmax(0, 0.75fr) minmax(0, 0.75fr)'
  },
  gridField: {
    minWidth: 0
  },
  fullWidthControl: {
    width: '100%',
    minWidth: 0
  },
  fieldLabel: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXS
  },
  helpButton: {
    minWidth: '20px',
    width: '20px',
    height: '20px',
    padding: 0,
    borderRadius: tokens.borderRadiusCircular,
    fontSize: tokens.fontSizeBase100,
    color: tokens.colorNeutralForeground3
  },
  bottomRow: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: tokens.spacingHorizontalM
  },
  noteField: {
    flex: 1,
    minWidth: 0
  },
  noteInput: {
    minHeight: '44px'
  },
  actions: {
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS
  },
  helpBody: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    lineHeight: tokens.lineHeightBase300
  },
  helpParagraph: {
    margin: 0
  },
  helpTable: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: tokens.fontSizeBase200
  },
  helpTh: {
    textAlign: 'left',
    paddingTop: tokens.spacingVerticalXS,
    paddingRight: tokens.spacingHorizontalS,
    paddingBottom: tokens.spacingVerticalXS,
    paddingLeft: tokens.spacingHorizontalS,
    borderBottom: `1px solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
    fontWeight: tokens.fontWeightSemibold
  },
  helpTd: {
    paddingTop: tokens.spacingVerticalXS,
    paddingRight: tokens.spacingHorizontalS,
    paddingBottom: tokens.spacingVerticalXS,
    paddingLeft: tokens.spacingHorizontalS,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    verticalAlign: 'top'
  }
})

export function FunctionEntryForm({
  projectName,
  values,
  preview,
  canSubmit,
  isEditing,
  isBusy,
  onFieldChange,
  onCancel,
  onSubmit
}: FunctionEntryFormProps): React.JSX.Element {
  const styles = useStyles()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [activeHelp, setActiveHelp] = useState<HelpTopic | null>(null)
  const isOpen = isEditing || !isCollapsed
  const headingLabel = `${projectName} の機能を${isEditing ? '編集' : '追加'}`
  const referenceLabel = getReferenceLabel(values.functionType)

  const helpContentMap: Record<HelpTopic, { title: string; description: ReactNode }> = {
    functionType: {
      title: 'Function Type とは？',
      description: (
        <div className={styles.helpBody}>
          <p className={styles.helpParagraph}>
            Function Type
            は、機能を入力処理/出力処理/参照処理/内部データ/外部データのどこに当てはまるかで分類するものです。
          </p>
          <table className={styles.helpTable}>
            <thead>
              <tr>
                <th className={styles.helpTh}>種類</th>
                <th className={styles.helpTh}>内容</th>
                <th className={styles.helpTh}>例</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={styles.helpTd}>
                  <strong>EI（External Input）</strong>
                </td>
                <td className={styles.helpTd}>
                  ユーザーや外部バッチからシステムが受け取る入力処理
                </td>
                <td className={styles.helpTd}>設定・登録フォーム、受注データ取り込み</td>
              </tr>
              <tr>
                <td className={styles.helpTd}>
                  <strong>EO（External Output）</strong>
                </td>
                <td className={styles.helpTd}>処理結果を画面や帳票として出力する処理</td>
                <td className={styles.helpTd}>期間別集計帳票、発送完了画面</td>
              </tr>
              <tr>
                <td className={styles.helpTd}>
                  <strong>EQ（External Inquiry）</strong>
                </td>
                <td className={styles.helpTd}>画面で既存データを検索・参照するだけの機能</td>
                <td className={styles.helpTd}>データベース検索画面、取引履歴照会</td>
              </tr>
              <tr>
                <td className={styles.helpTd}>
                  <strong>ILF（Internal Logical File）</strong>
                </td>
                <td className={styles.helpTd}>
                  アプリ内で保持し管理するマスタやトランザクションデータ
                </td>
                <td className={styles.helpTd}>顧客マスタ、受注・請求の内部ファイル</td>
              </tr>
              <tr>
                <td className={styles.helpTd}>
                  <strong>EIF（External Interface File）</strong>
                </td>
                <td className={styles.helpTd}>他システムや部署に提供する読み取り専用のデータ</td>
                <td className={styles.helpTd}>他システム連携用の仕入先参照、外部レポート</td>
              </tr>
            </tbody>
          </table>
        </div>
      )
    },
    det: {
      title: 'DET とは？',
      description: (
        <div className={styles.helpBody}>
          <p className={styles.helpParagraph}>
            <strong>内容:</strong> Data Element
            Type。1つの機能の中で識別できる固有のデータ項目の数で、数字が大きいほど処理が複雑になります。
          </p>
          <p className={styles.helpParagraph}>
            <strong>例:</strong>{' '}
            顧客登録処理なら「氏名」「住所」「連絡先」など複数の入力項目が判別されると DET
            は増えます。
          </p>
        </div>
      )
    },
    reference: {
      title: 'FTR/RET とは？',
      description: (
        <div className={styles.helpBody}>
          <p className={styles.helpParagraph}>
            FP法では、データファンクション（ILF・EIF）の内部構造を見る指標として FTR と RET
            を使い、それぞれトランザクション視点とデータ視点の両方から難易度を評価します。
          </p>
          <p className={styles.helpParagraph}>
            <strong>FTR（File Type Referenced）</strong>：トランザクション（EI/EO/EQ）が読み書きする
            ILF または EIF
            の数を数えます。処理がどれだけ多くのデータを参照するかを示すため、扱うデータ種類の多さが分かります。
          </p>
          <p className={styles.helpParagraph}>
            <strong>RET（Record Element Type）</strong>：ILF・EIF
            の中にある論理的なレコードのまとまり（サブグループ）の数を数えます。ファイル内の構造が複雑なほど
            RET が増え、必要な情報がどれだけ細かく分かれているかが分かります。
          </p>
          <p className={styles.helpParagraph}>
            <strong>例：</strong>
            注文情報を扱う処理が「顧客ファイル」と「注文ファイル」を参照すれば
            FTR=2、注文ファイルが「ヘッダ」と「明細」の 2種類のレコードを持つなら RET=2 になります。
          </p>
        </div>
      )
    }
  }

  const helpContent = activeHelp ? helpContentMap[activeHelp] : null

  return (
    <section className={mergeClasses(styles.surface, isEditing && styles.surfaceEditing)}>
      <Button
        aria-controls="function-entry-form-content"
        aria-expanded={isOpen}
        aria-label={headingLabel}
        appearance="subtle"
        className={mergeClasses(styles.headerButton, isEditing && styles.headerButtonEditing)}
        data-testid="function-form-accordion-button"
        onClick={() => setIsCollapsed((current) => !current)}
      >
        <div className={styles.headerContent}>
          <Title3 as="h3" className={styles.sectionTitle} aria-label={headingLabel}>
            {isEditing ? '機能を編集' : '機能を追加'}
          </Title3>
          <Badge
            appearance={preview ? 'tint' : 'outline'}
            color={preview ? difficultyColorMap[preview.difficulty] : 'subtle'}
            className={styles.previewBadge}
            data-testid="function-preview"
            shape="rounded"
            size="medium"
          >
            {preview ? `${preview.difficulty} / ${preview.functionPoints} FP` : '入力待ち'}
          </Badge>
        </div>
        <span className={mergeClasses(styles.chevron, isOpen && styles.chevronOpen)}>▾</span>
      </Button>

      {isOpen ? (
        <div className={styles.panel} id="function-entry-form-content">
          <div className={styles.grid}>
            <Field className={styles.gridField} label="機能名">
              <Input
                className={styles.fullWidthControl}
                data-testid="function-name-input"
                disabled={isBusy}
                placeholder="例: 顧客登録、売上照会"
                value={values.name}
                onChange={(_, data) => onFieldChange('name', data.value)}
              />
            </Field>

            <Field
              className={styles.gridField}
              label={
                <div className={styles.fieldLabel}>
                  <Text>Function Type</Text>
                  <Button
                    appearance="subtle"
                    className={styles.helpButton}
                    data-testid="function-help-button-functionType"
                    aria-label="Function Type の説明"
                    disabled={isBusy}
                    size="small"
                    onClick={() => setActiveHelp('functionType')}
                  >
                    ?
                  </Button>
                </div>
              }
            >
              <Select
                className={styles.fullWidthControl}
                data-testid="function-type-select"
                disabled={isBusy}
                value={values.functionType}
                onChange={(_, data) => onFieldChange('functionType', data.value)}
              >
                {FUNCTION_TYPES.map((functionType) => (
                  <option key={functionType} value={functionType}>
                    {functionType}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              className={styles.gridField}
              label={
                <div className={styles.fieldLabel}>
                  <Text>DET</Text>
                  <Button
                    appearance="subtle"
                    className={styles.helpButton}
                    data-testid="function-help-button-det"
                    aria-label="DET の説明"
                    disabled={isBusy}
                    size="small"
                    onClick={() => setActiveHelp('det')}
                  >
                    ?
                  </Button>
                </div>
              }
            >
              <Input
                className={styles.fullWidthControl}
                data-testid="det-input"
                disabled={isBusy}
                inputMode="numeric"
                value={values.det}
                onChange={(_, data) => onFieldChange('det', data.value)}
              />
            </Field>

            <Field
              className={styles.gridField}
              label={
                <div className={styles.fieldLabel}>
                  <Text>{referenceLabel}</Text>
                  <Button
                    appearance="subtle"
                    className={styles.helpButton}
                    data-testid="function-help-button-reference"
                    aria-label="FTR/RET の説明"
                    disabled={isBusy}
                    size="small"
                    onClick={() => setActiveHelp('reference')}
                  >
                    ?
                  </Button>
                </div>
              }
            >
              <Input
                className={styles.fullWidthControl}
                data-testid="reference-count-input"
                disabled={isBusy}
                inputMode="numeric"
                value={values.referenceCount}
                onChange={(_, data) => onFieldChange('referenceCount', data.value)}
              />
            </Field>
          </div>

          <div className={styles.bottomRow}>
            <Field className={styles.noteField} label="備考">
              <Textarea
                className={styles.noteInput}
                data-testid="function-note-input"
                disabled={isBusy}
                placeholder="判断根拠や対象画面などをメモ"
                resize="none"
                rows={1}
                value={values.note}
                onChange={(_, data) => onFieldChange('note', data.value)}
              />
            </Field>

            <div className={styles.actions}>
              {isEditing ? (
                <Button
                  appearance="secondary"
                  data-testid="cancel-edit-button"
                  disabled={isBusy}
                  onClick={onCancel}
                >
                  編集をキャンセル
                </Button>
              ) : null}
              <Button
                appearance="primary"
                data-testid="add-function-button"
                disabled={isBusy || !canSubmit}
                onClick={onSubmit}
              >
                <Text>{isEditing ? '変更を保存' : '機能を追加'}</Text>
              </Button>
            </div>
          </div>

          <Dialog
            open={Boolean(helpContent)}
            onOpenChange={(_, data) => {
              if (!data.open) {
                setActiveHelp(null)
              }
            }}
            data-testid="function-help-dialog"
          >
            <DialogSurface>
              <DialogBody>
                <DialogTitle data-testid="function-help-dialog-title">
                  {helpContent?.title}
                </DialogTitle>
                <DialogContent data-testid="function-help-dialog-description">
                  {helpContent?.description}
                </DialogContent>
                <DialogActions>
                  <Button
                    appearance="primary"
                    data-testid="function-help-dialog-close"
                    onClick={() => setActiveHelp(null)}
                  >
                    閉じる
                  </Button>
                </DialogActions>
              </DialogBody>
            </DialogSurface>
          </Dialog>
        </div>
      ) : null}
    </section>
  )
}

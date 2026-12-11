import {
  Badge,
  Body1Strong,
  Body2,
  Button,
  Caption1,
  Field,
  Input,
  makeStyles,
  Subtitle2,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Title2,
  tokens
} from '@fluentui/react-components'

import {
  COMPLEXITY_LEVELS,
  FUNCTION_TYPES,
  getReferenceLabel,
  type StudioSettings
} from '../domain/fp'

interface SettingsPanelProps {
  settings: StudioSettings
  defaultProductivity: string
  canSubmitDefaultProductivity: boolean
  isBusy: boolean
  onDefaultProductivityChange: (value: string) => void
  onSubmitDefaultProductivity: () => void
}

const useStyles = makeStyles({
  scroller: {
    width: '100%',
    height: '100%',
    overflowY: 'auto',
    paddingTop: tokens.spacingVerticalXL,
    paddingRight: tokens.spacingHorizontalXXL,
    paddingBottom: tokens.spacingVerticalXXL,
    paddingLeft: tokens.spacingHorizontalXXL
  },
  container: {
    maxWidth: '880px',
    margin: '0 auto',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL
  },
  header: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS
  },
  subtitle: {
    color: tokens.colorNeutralForeground3
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    paddingTop: tokens.spacingVerticalL,
    paddingRight: tokens.spacingHorizontalL,
    paddingBottom: tokens.spacingVerticalL,
    paddingLeft: tokens.spacingHorizontalL,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow2
  },
  sectionHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalM,
    flexWrap: 'wrap'
  },
  sectionTitleGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px'
  },
  sectionCaption: {
    color: tokens.colorNeutralForeground3
  },
  productivityRow: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: tokens.spacingHorizontalM,
    flexWrap: 'wrap'
  },
  productivityField: {
    minWidth: '240px'
  },
  tableWrapper: {
    overflowX: 'auto',
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium
  },
  tableHeader: {
    backgroundColor: tokens.colorNeutralBackground2
  },
  headerCell: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold
  },
  numericHeader: {
    width: '100%',
    textAlign: 'right'
  },
  numericCell: {
    width: '100%',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  }
})

export function SettingsPanel({
  settings,
  defaultProductivity,
  canSubmitDefaultProductivity,
  isBusy,
  onDefaultProductivityChange,
  onSubmitDefaultProductivity
}: SettingsPanelProps): React.JSX.Element {
  const styles = useStyles()

  return (
    <div className={styles.scroller}>
      <div className={styles.container}>
        <header className={styles.header}>
          <Title2 as="h1">設定</Title2>
          <Body2 className={styles.subtitle}>
            デフォルト生産性の設定と、IFPUG の難易度ルールと重みの参照値です。
          </Body2>
        </header>

        <section className={styles.section}>
          <div className={styles.sectionTitleGroup}>
            <Subtitle2 as="h2">デフォルト生産性</Subtitle2>
            <Caption1 className={styles.sectionCaption}>
              以後に新規作成するプロジェクトの生産性になります。既存のプロジェクトは変わりません。
            </Caption1>
          </div>
          <div className={styles.productivityRow}>
            <Field className={styles.productivityField} label="デフォルト生産性 (人日 / FP)">
              <Input
                data-testid="default-productivity-input"
                disabled={isBusy}
                inputMode="decimal"
                value={defaultProductivity}
                onChange={(_, data) => onDefaultProductivityChange(data.value)}
              />
            </Field>
            <Button
              appearance="primary"
              data-testid="default-productivity-save-button"
              disabled={isBusy || !canSubmitDefaultProductivity}
              onClick={onSubmitDefaultProductivity}
            >
              値を更新
            </Button>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitleGroup}>
              <Subtitle2 as="h2">難易度ルール</Subtitle2>
              <Caption1 className={styles.sectionCaption}>IFPUG 標準ルール</Caption1>
            </div>
            <Badge appearance="tint" color="subtle" shape="rounded" size="small">
              読み取り専用
            </Badge>
          </div>
          <div className={styles.tableWrapper}>
            <Table size="small">
              <TableHeader className={styles.tableHeader}>
                <TableRow>
                  <TableHeaderCell className={styles.headerCell}>機能種別</TableHeaderCell>
                  <TableHeaderCell className={styles.headerCell}>
                    <span className={styles.numericHeader}>DET 最小</span>
                  </TableHeaderCell>
                  <TableHeaderCell className={styles.headerCell}>
                    <span className={styles.numericHeader}>DET 最大</span>
                  </TableHeaderCell>
                  <TableHeaderCell className={styles.headerCell}>
                    <span className={styles.numericHeader}>参照数 最小</span>
                  </TableHeaderCell>
                  <TableHeaderCell className={styles.headerCell}>
                    <span className={styles.numericHeader}>参照数 最大</span>
                  </TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {settings.difficultyRules.map((rule) => (
                  <TableRow key={rule.functionType}>
                    <TableCell>
                      <Body1Strong>
                        {rule.functionType}（{getReferenceLabel(rule.functionType)}）
                      </Body1Strong>
                    </TableCell>
                    <TableCell>
                      <div className={styles.numericCell}>{rule.det[0]}</div>
                    </TableCell>
                    <TableCell>
                      <div className={styles.numericCell}>{rule.det[1]}</div>
                    </TableCell>
                    <TableCell>
                      <div className={styles.numericCell}>{rule.reference[0]}</div>
                    </TableCell>
                    <TableCell>
                      <div className={styles.numericCell}>{rule.reference[1]}</div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitleGroup}>
              <Subtitle2 as="h2">重み</Subtitle2>
              <Caption1 className={styles.sectionCaption}>IFPUG デフォルト重み</Caption1>
            </div>
            <Badge appearance="tint" color="subtle" shape="rounded" size="small">
              読み取り専用
            </Badge>
          </div>
          <div className={styles.tableWrapper}>
            <Table size="small">
              <TableHeader className={styles.tableHeader}>
                <TableRow>
                  <TableHeaderCell className={styles.headerCell}>機能種別</TableHeaderCell>
                  {COMPLEXITY_LEVELS.map((level) => (
                    <TableHeaderCell key={level} className={styles.headerCell}>
                      <span className={styles.numericHeader}>{level}</span>
                    </TableHeaderCell>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {FUNCTION_TYPES.map((type) => (
                  <TableRow key={type}>
                    <TableCell>
                      <Body1Strong>{type}</Body1Strong>
                    </TableCell>
                    {COMPLEXITY_LEVELS.map((level) => (
                      <TableCell key={`${type}-${level}`}>
                        <div className={styles.numericCell}>
                          {settings.weightTable[type][level]}
                        </div>
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      </div>
    </div>
  )
}

import { Body2, makeStyles, Title3, tokens } from '@fluentui/react-components'

const useStyles = makeStyles({
  root: {
    flex: 1,
    minHeight: '360px',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacingVerticalM,
    padding: tokens.spacingHorizontalXXL,
    textAlign: 'center'
  },
  iconWrapper: {
    width: '56px',
    height: '56px',
    borderRadius: tokens.borderRadiusXLarge,
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorBrandForeground1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    color: tokens.colorNeutralForeground1
  },
  subtitle: {
    maxWidth: '400px',
    color: tokens.colorNeutralForeground3
  }
})

export function EmptyProjectState(): React.JSX.Element {
  const styles = useStyles()

  return (
    <div className={styles.root}>
      <div className={styles.iconWrapper} aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" role="presentation">
          <rect
            x="4"
            y="3"
            width="16"
            height="18"
            rx="2.5"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            d="M8 8H16M8 12H16M8 16H12"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <Title3 as="h2" className={styles.title}>
        最初のプロジェクトを作成してください
      </Title3>
      <Body2 className={styles.subtitle}>
        左側の「新規作成」からプロジェクトを作成すると、IFPUG 標準の UFP 計測・概算工数算出・Excel
        出力を始められます。
      </Body2>
    </div>
  )
}

import {
  Body1Strong,
  Caption1,
  makeStyles,
  mergeClasses,
  Title3,
  tokens
} from '@fluentui/react-components'

import type { ProjectDetail } from '../domain/fp'

interface ProjectSummaryCardsProps {
  project: ProjectDetail
}

const useStyles = makeStyles({
  header: {
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalXL,
    flexWrap: 'wrap',
    paddingTop: tokens.spacingVerticalM,
    paddingRight: tokens.spacingHorizontalL,
    paddingBottom: tokens.spacingVerticalM,
    paddingLeft: tokens.spacingHorizontalL,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow2
  },
  identity: {
    minWidth: 0,
    flex: '1 1 260px',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px'
  },
  projectName: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: tokens.colorNeutralForeground1
  },
  description: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: tokens.colorNeutralForeground3
  },
  metrics: {
    flexShrink: 0,
    display: 'flex',
    alignItems: 'stretch',
    gap: tokens.spacingHorizontalL
  },
  metricItem: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: '2px',
    paddingLeft: tokens.spacingHorizontalL,
    borderLeft: `1px solid ${tokens.colorNeutralStroke2}`,
    ':first-child': {
      paddingLeft: 0,
      borderLeft: 'none'
    }
  },
  metricLabel: {
    color: tokens.colorNeutralForeground3
  },
  metricValue: {
    fontSize: tokens.fontSizeBase500,
    lineHeight: tokens.lineHeightBase500,
    fontVariantNumeric: 'tabular-nums',
    color: tokens.colorNeutralForeground1
  },
  metricValueAccent: {
    color: tokens.colorBrandForeground1
  }
})

export function ProjectSummaryCards({ project }: ProjectSummaryCardsProps): React.JSX.Element {
  const styles = useStyles()
  const cards = [
    {
      id: 'total-ufp',
      label: '合計 UFP',
      value: `${project.totalFunctionPoints}`,
      accent: true
    },
    {
      id: 'estimated-effort',
      label: '概算工数',
      value: `${project.estimatedEffortDays} 人日`,
      accent: false
    },
    {
      id: 'function-count',
      label: '機能数',
      value: `${project.functionCount}`,
      accent: false
    }
  ]

  return (
    <header className={styles.header}>
      <div className={styles.identity}>
        <Title3 as="h1" className={styles.projectName} data-testid="summary-project-name">
          {project.name}
        </Title3>
        <Caption1 className={styles.description}>{project.description || '説明なし'}</Caption1>
      </div>

      <div className={styles.metrics}>
        {cards.map((card) => (
          <div key={card.id} className={styles.metricItem}>
            <Caption1 className={styles.metricLabel}>{card.label}</Caption1>
            <Body1Strong
              className={mergeClasses(styles.metricValue, card.accent && styles.metricValueAccent)}
              data-testid={`summary-${card.id}`}
            >
              {card.value}
            </Body1Strong>
          </div>
        ))}
      </div>
    </header>
  )
}

import { useState } from 'react'

import {
  Badge,
  Body1Strong,
  Button,
  Caption1,
  Field,
  Input,
  makeStyles,
  mergeClasses,
  tokens
} from '@fluentui/react-components'

import type { ProjectDetail } from '../domain/fp'

interface ProjectProductivityPanelProps {
  project: ProjectDetail | null
  productivity: string
  canSubmit: boolean
  isBusy: boolean
  onChange: (value: string) => void
  onSubmit: () => void
}

const useStyles = makeStyles({
  surface: {
    flexShrink: 0,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge
  },
  headerButton: {
    width: '100%',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: '42px',
    paddingTop: tokens.spacingVerticalXS,
    paddingRight: tokens.spacingHorizontalL,
    paddingBottom: tokens.spacingVerticalXS,
    paddingLeft: tokens.spacingHorizontalL,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: 'transparent',
    fontWeight: tokens.fontWeightRegular
  },
  headerLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    minWidth: 0
  },
  rateBadge: {
    fontVariantNumeric: 'tabular-nums'
  },
  headerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    color: tokens.colorNeutralForeground3
  },
  chevron: {
    display: 'inline-block',
    transitionDuration: '160ms',
    transitionProperty: 'transform'
  },
  chevronOpen: {
    transform: 'rotate(180deg)'
  },
  panel: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: tokens.spacingHorizontalM,
    flexWrap: 'wrap',
    paddingTop: tokens.spacingVerticalM,
    paddingRight: tokens.spacingHorizontalL,
    paddingBottom: tokens.spacingVerticalM,
    paddingLeft: tokens.spacingHorizontalL,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`
  },
  field: {
    flex: '0 1 260px'
  }
})

export function ProjectProductivityPanel({
  project,
  productivity,
  canSubmit,
  isBusy,
  onChange,
  onSubmit
}: ProjectProductivityPanelProps): React.JSX.Element {
  const styles = useStyles()
  const [isOpen, setIsOpen] = useState(false)

  return (
    <section className={styles.surface}>
      <Button
        aria-controls="project-productivity-panel-content"
        aria-expanded={isOpen}
        appearance="subtle"
        className={styles.headerButton}
        data-testid="project-productivity-accordion-button"
        onClick={() => setIsOpen((current) => !current)}
      >
        <div className={styles.headerLeft}>
          <Body1Strong>プロジェクト生産性</Body1Strong>
          <Badge appearance="tint" className={styles.rateBadge} color="subtle" shape="rounded">
            {productivity} 人日 / FP
          </Badge>
        </div>
        <div className={styles.headerRight}>
          <Caption1>{isOpen ? '閉じる' : '編集'}</Caption1>
          <span className={mergeClasses(styles.chevron, isOpen && styles.chevronOpen)}>▾</span>
        </div>
      </Button>

      {isOpen ? (
        <div className={styles.panel} id="project-productivity-panel-content">
          <Field className={styles.field} label="このプロジェクトの生産性 (人日 / FP)">
            <Input
              data-testid="project-productivity-input"
              disabled={isBusy || !project}
              inputMode="decimal"
              value={productivity}
              onChange={(_, data) => onChange(data.value)}
            />
          </Field>

          <Button
            appearance="primary"
            data-testid="project-productivity-save-button"
            disabled={isBusy || !project || !canSubmit}
            onClick={onSubmit}
          >
            値を更新
          </Button>
        </div>
      ) : null}
    </section>
  )
}

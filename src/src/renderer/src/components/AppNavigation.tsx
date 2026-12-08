import {
  Body1Strong,
  Button,
  Caption1Strong,
  mergeClasses,
  makeStyles,
  tokens,
  Tooltip
} from '@fluentui/react-components'

type AppView = 'projects' | 'settings'

export const NAV_PANEL_OPEN_WIDTH = 200
export const NAV_PANEL_COLLAPSED_WIDTH = 56

interface AppNavigationProps {
  selectedView: AppView
  onChange: (view: AppView) => void
  isOpen: boolean
  onToggle: () => void
}

const useStyles = makeStyles({
  rail: {
    flexShrink: 0,
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    paddingTop: tokens.spacingVerticalM,
    paddingBottom: tokens.spacingVerticalM,
    paddingLeft: tokens.spacingHorizontalS,
    paddingRight: tokens.spacingHorizontalS,
    backgroundColor: tokens.colorNeutralBackground3,
    borderRight: `1px solid ${tokens.colorNeutralStroke2}`,
    transitionProperty: 'width',
    transitionDuration: '200ms',
    transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
    overflow: 'hidden',
    userSelect: 'none'
  },
  railOpen: {
    width: `${NAV_PANEL_OPEN_WIDTH}px`
  },
  railClosed: {
    width: `${NAV_PANEL_COLLAPSED_WIDTH}px`
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    minHeight: '36px'
  },
  headerClosed: {
    justifyContent: 'center'
  },
  brand: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minWidth: 0,
    paddingLeft: tokens.spacingHorizontalXS
  },
  brandBadge: {
    width: '24px',
    height: '24px',
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  brandTitle: {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    color: tokens.colorNeutralForeground1
  },
  toggle: {
    minWidth: '36px',
    width: '36px',
    height: '36px',
    padding: 0,
    flexShrink: 0,
    color: tokens.colorNeutralForeground2
  },
  menu: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS
  },
  navButton: {
    position: 'relative',
    width: '100%',
    minWidth: 0,
    height: '38px',
    justifyContent: 'flex-start',
    gap: tokens.spacingHorizontalS,
    paddingTop: tokens.spacingVerticalXS,
    paddingBottom: tokens.spacingVerticalXS,
    paddingLeft: tokens.spacingHorizontalS,
    paddingRight: tokens.spacingHorizontalS,
    borderRadius: tokens.borderRadiusMedium,
    color: tokens.colorNeutralForeground2,
    fontWeight: tokens.fontWeightRegular
  },
  navButtonClosed: {
    justifyContent: 'center',
    paddingLeft: 0,
    paddingRight: 0
  },
  navButtonActive: {
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorBrandForeground1,
    boxShadow: tokens.shadow2,
    ':hover': {
      backgroundColor: tokens.colorNeutralBackground1Hover,
      color: tokens.colorBrandForeground1
    },
    '::before': {
      content: '""',
      position: 'absolute',
      left: '0',
      top: '8px',
      bottom: '8px',
      width: '3px',
      borderRadius: tokens.borderRadiusCircular,
      backgroundColor: tokens.colorBrandForeground1
    }
  },
  navLabel: {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  }
})

const HamburgerIcon = (): React.JSX.Element => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" role="presentation" focusable="false">
    <path
      d="M3 5.5H17M3 10H17M3 14.5H17"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
)

const ProjectsIcon = (): React.JSX.Element => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" role="presentation" focusable="false">
    <path
      d="M2.75 5.5C2.75 4.53 3.53 3.75 4.5 3.75H7.65C8.14 3.75 8.61 3.96 8.94 4.32L10.06 5.56C10.39 5.92 10.86 6.13 11.35 6.13H15.5C16.47 6.13 17.25 6.91 17.25 7.88V14.5C17.25 15.47 16.47 16.25 15.5 16.25H4.5C3.53 16.25 2.75 15.47 2.75 14.5V5.5Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
)

const SettingsIcon = (): React.JSX.Element => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" role="presentation" focusable="false">
    <circle cx="10" cy="10" r="2.75" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M10 2.75V4.5M10 15.5V17.25M17.25 10H15.5M4.5 10H2.75M15.13 4.87L13.89 6.11M6.11 13.89L4.87 15.13M15.13 15.13L13.89 13.89M6.11 6.11L4.87 4.87"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
)

const MENU_ITEMS: { id: AppView; label: string; icon: React.JSX.Element }[] = [
  {
    id: 'projects',
    label: 'プロジェクト',
    icon: <ProjectsIcon />
  },
  {
    id: 'settings',
    label: '設定',
    icon: <SettingsIcon />
  }
]

export function AppNavigation({
  selectedView,
  onChange,
  isOpen,
  onToggle
}: AppNavigationProps): React.JSX.Element {
  const styles = useStyles()

  return (
    <nav
      aria-label="メインナビゲーション"
      className={mergeClasses(styles.rail, isOpen ? styles.railOpen : styles.railClosed)}
    >
      <div className={mergeClasses(styles.header, !isOpen && styles.headerClosed)}>
        {isOpen ? (
          <div className={styles.brand}>
            <span className={styles.brandBadge} aria-hidden="true">
              <Caption1Strong>FP</Caption1Strong>
            </span>
            <Body1Strong className={styles.brandTitle}>FP Studio</Body1Strong>
          </div>
        ) : null}
        <Tooltip
          content={isOpen ? 'メニューを折りたたむ' : 'メニューを展開する'}
          positioning="after"
          relationship="label"
        >
          <Button
            icon={<HamburgerIcon />}
            appearance="subtle"
            onClick={onToggle}
            className={styles.toggle}
            aria-label={isOpen ? 'サイドメニューを折りたたむ' : 'サイドメニューを展開する'}
            data-testid="side-menu-toggle"
          />
        </Tooltip>
      </div>

      <div className={styles.menu}>
        {MENU_ITEMS.map((item) => {
          const isActive = selectedView === item.id
          const button = (
            <Button
              key={item.id}
              appearance="subtle"
              icon={item.icon}
              onClick={() => onChange(item.id)}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={mergeClasses(
                styles.navButton,
                !isOpen && styles.navButtonClosed,
                isActive && styles.navButtonActive
              )}
              data-testid={`side-menu-${item.id}`}
            >
              {isOpen ? <span className={styles.navLabel}>{item.label}</span> : null}
            </Button>
          )

          if (isOpen) {
            return button
          }

          return (
            <Tooltip key={item.id} content={item.label} positioning="after" relationship="label">
              {button}
            </Tooltip>
          )
        })}
      </div>
    </nav>
  )
}

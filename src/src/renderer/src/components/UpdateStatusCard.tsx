import {
  Badge,
  Body1Strong,
  Body2,
  Button,
  makeStyles,
  Text,
  tokens
} from '@fluentui/react-components'

import type { UpdateState } from '@shared/ipc'

interface UpdateStatusCardProps {
  state: UpdateState
  onCheckForUpdates: () => void
  onInstallUpdate: () => void
  onOpenReleasePage: () => void
}

const useStyles = makeStyles({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    paddingTop: tokens.spacingVerticalM,
    paddingRight: tokens.spacingHorizontalL,
    paddingBottom: tokens.spacingVerticalM,
    paddingLeft: tokens.spacingHorizontalL,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow16,
    overflow: 'hidden'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    flexWrap: 'wrap'
  },
  message: {
    color: tokens.colorNeutralForeground2
  },
  progressTrack: {
    height: '6px',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorNeutralBackground5,
    overflow: 'hidden'
  },
  progressBar: {
    height: '100%',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorBrandBackground
  },
  releaseNotes: {
    whiteSpace: 'pre-wrap',
    color: tokens.colorNeutralForeground3
  },
  controls: {
    display: 'flex',
    gap: tokens.spacingHorizontalS,
    flexWrap: 'wrap',
    paddingTop: tokens.spacingVerticalXS
  }
})

function UpdateStatusCard({
  state,
  onCheckForUpdates,
  onInstallUpdate,
  onOpenReleasePage
}: UpdateStatusCardProps): React.JSX.Element {
  const styles = useStyles()
  const progressPercent = state.progress?.percent ?? 0
  // 再確認できるのは失敗したときだけ。確認はアプリの起動時に自動で始まる。
  const canCheck = state.status === 'error'
  const canInstall = state.status === 'ready'
  const isManualUpdate = state.status === 'manual'

  return (
    <section className={styles.card}>
      <div className={styles.header}>
        <Body1Strong>アプリの更新</Body1Strong>
        {state.version ? (
          <Badge appearance="tint" color="brand" shape="rounded" size="small">
            {state.version}
          </Badge>
        ) : null}
      </div>

      <Body2 className={styles.message}>{state.message ?? '状態を読み込んでいます…'}</Body2>

      {state.progress ? (
        <div className={styles.progressTrack} aria-hidden="true">
          <div className={styles.progressBar} style={{ width: `${progressPercent}%` }} />
        </div>
      ) : null}

      {state.releaseNotes ? (
        <Text className={styles.releaseNotes} size={200}>
          {state.releaseNotes}
        </Text>
      ) : null}

      <div className={styles.controls}>
        <Button
          appearance="secondary"
          disabled={!canCheck}
          size="small"
          onClick={onCheckForUpdates}
        >
          更新を確認
        </Button>
        {isManualUpdate ? (
          <Button appearance="primary" size="small" onClick={onOpenReleasePage}>
            ダウンロードページを開く
          </Button>
        ) : (
          <Button
            appearance="primary"
            disabled={!canInstall}
            size="small"
            onClick={onInstallUpdate}
          >
            今すぐインストール
          </Button>
        )}
      </div>
    </section>
  )
}

export default UpdateStatusCard

import {
  Badge,
  Body1Strong,
  Body2,
  Button,
  Caption1,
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
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Subtitle2,
  Textarea,
  tokens
} from '@fluentui/react-components'
import { useState } from 'react'

import type { ProjectSummary } from '../domain/fp'

interface ProjectSidebarProps {
  projects: ProjectSummary[]
  selectedProjectId: string | null
  projectName: string
  projectDescription: string
  isBusy: boolean
  onProjectFieldChange: (field: 'name' | 'description', value: string) => void
  onCreateProject: () => void
  onSelectProject: (projectId: string) => void
  onDuplicateProject: (projectId: string) => void
  onRenameProject: (projectId: string, name: string) => void
  onDeleteProject: (projectId: string) => void
  onExportProjectToExcel: (projectId: string) => void
}

const useStyles = makeStyles({
  root: {
    height: '100%',
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: tokens.colorNeutralBackground2,
    borderRight: `1px solid ${tokens.colorNeutralStroke2}`,
    overflow: 'hidden'
  },
  header: {
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    paddingTop: tokens.spacingVerticalM,
    paddingRight: tokens.spacingHorizontalM,
    paddingBottom: tokens.spacingVerticalM,
    paddingLeft: tokens.spacingHorizontalL,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`
  },
  headerTitleGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minWidth: 0
  },
  createButton: {
    flexShrink: 0
  },
  createDialogForm: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM
  },
  list: {
    minHeight: 0,
    flex: 1,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    paddingTop: tokens.spacingVerticalS,
    paddingRight: tokens.spacingHorizontalS,
    paddingBottom: tokens.spacingVerticalL,
    paddingLeft: tokens.spacingHorizontalS
  },
  emptyState: {
    marginTop: tokens.spacingVerticalM,
    marginRight: tokens.spacingHorizontalS,
    marginLeft: tokens.spacingHorizontalS,
    paddingTop: tokens.spacingVerticalL,
    paddingRight: tokens.spacingHorizontalM,
    paddingBottom: tokens.spacingVerticalL,
    paddingLeft: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `1px dashed ${tokens.colorNeutralStroke1}`,
    color: tokens.colorNeutralForeground3,
    textAlign: 'left'
  },
  projectItem: {
    position: 'relative',
    flexShrink: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    paddingTop: tokens.spacingVerticalS,
    paddingRight: tokens.spacingHorizontalS,
    paddingBottom: tokens.spacingVerticalS,
    paddingLeft: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: '1px solid transparent',
    backgroundColor: 'transparent',
    transitionProperty: 'background-color, border-color, box-shadow',
    transitionDuration: '120ms',
    ':hover': {
      backgroundColor: tokens.colorSubtleBackgroundHover
    }
  },
  projectItemSelected: {
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    boxShadow: tokens.shadow2,
    ':hover': {
      backgroundColor: tokens.colorNeutralBackground1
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
  itemTopRow: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalXS
  },
  selectButton: {
    flex: 1,
    minWidth: 0,
    height: 'auto',
    minHeight: 0,
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
    paddingTop: '2px',
    paddingRight: 0,
    paddingBottom: '2px',
    paddingLeft: 0,
    backgroundColor: 'transparent',
    ':hover': {
      backgroundColor: 'transparent'
    },
    ':hover:active': {
      backgroundColor: 'transparent'
    }
  },
  projectInfo: {
    width: '100%',
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    textAlign: 'left'
  },
  projectName: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: tokens.colorNeutralForeground1
  },
  projectDescription: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: tokens.colorNeutralForeground3
  },
  menuButton: {
    flexShrink: 0,
    minWidth: '28px',
    width: '28px',
    height: '28px',
    padding: 0,
    color: tokens.colorNeutralForeground3
  },
  projectMeta: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    paddingRight: tokens.spacingHorizontalXS,
    fontVariantNumeric: 'tabular-nums'
  },
  metaRight: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    color: tokens.colorNeutralForeground3
  },
  totalBadge: {
    flexShrink: 0,
    whiteSpace: 'nowrap',
    fontVariantNumeric: 'tabular-nums'
  },
  menuPopover: {
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    boxShadow: tokens.shadow16,
    zIndex: tokens.zIndexFloating
  },
  menuList: {
    minWidth: '180px'
  },
  dangerMenuItem: {
    color: tokens.colorPaletteRedForeground1
  },
  dangerConfirmButton: {
    backgroundColor: tokens.colorPaletteRedBackground3,
    color: tokens.colorNeutralForegroundOnBrand,
    ':hover': {
      backgroundColor: tokens.colorPaletteRedForeground1,
      color: tokens.colorNeutralForegroundOnBrand
    }
  },
  dialogContent: {
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere'
  }
})

const PlusIcon = (): React.JSX.Element => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" role="presentation" focusable="false">
    <path d="M8 3V13M3 8H13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

export function ProjectSidebar({
  projects,
  selectedProjectId,
  projectName,
  projectDescription,
  isBusy,
  onProjectFieldChange,
  onCreateProject,
  onSelectProject,
  onDuplicateProject,
  onRenameProject,
  onDeleteProject,
  onExportProjectToExcel
}: ProjectSidebarProps): React.JSX.Element {
  const styles = useStyles()
  const [projectPendingDeletion, setProjectPendingDeletion] = useState<ProjectSummary | null>(null)
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
  const [projectPendingRename, setProjectPendingRename] = useState<ProjectSummary | null>(null)
  const [renameValue, setRenameValue] = useState('')

  const closeDeleteDialog = (): void => {
    setProjectPendingDeletion(null)
  }

  const confirmDeleteProject = (): void => {
    if (!projectPendingDeletion) {
      return
    }

    onDeleteProject(projectPendingDeletion.id)
    closeDeleteDialog()
  }

  const handleCreateProject = (): void => {
    onCreateProject()
    setIsCreateDialogOpen(false)
  }

  const openRenameDialog = (project: ProjectSummary): void => {
    setProjectPendingRename(project)
    setRenameValue(project.name)
  }

  const closeRenameDialog = (): void => {
    setProjectPendingRename(null)
    setRenameValue('')
  }

  const confirmRenameProject = (): void => {
    if (!projectPendingRename) {
      return
    }

    onRenameProject(projectPendingRename.id, renameValue)
    closeRenameDialog()
  }

  return (
    <aside aria-label="プロジェクト一覧" className={styles.root}>
      <div className={styles.header}>
        <div className={styles.headerTitleGroup}>
          <Subtitle2>プロジェクト</Subtitle2>
          <Badge appearance="tint" color="subtle" shape="rounded" size="small">
            {projects.length}
          </Badge>
        </div>

        <Button
          appearance="primary"
          className={styles.createButton}
          data-testid="open-create-project-dialog-button"
          disabled={isBusy}
          icon={<PlusIcon />}
          size="small"
          onClick={() => setIsCreateDialogOpen(true)}
        >
          新規作成
        </Button>
      </div>

      <Dialog
        open={isCreateDialogOpen}
        onOpenChange={(_event, data) => {
          if (!data.open) {
            setIsCreateDialogOpen(false)
          }
        }}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>プロジェクト新規作成</DialogTitle>
            <DialogContent>
              <div className={styles.createDialogForm}>
                <Field label="プロジェクト名">
                  <Input
                    data-testid="project-name-input"
                    disabled={isBusy}
                    placeholder="例: 販売管理システム刷新"
                    value={projectName}
                    onChange={(_, data) => onProjectFieldChange('name', data.value)}
                  />
                </Field>

                <Field label="説明">
                  <Textarea
                    data-testid="project-description-input"
                    disabled={isBusy}
                    placeholder="対象業務や前提条件をひとことメモ"
                    resize="vertical"
                    rows={2}
                    value={projectDescription}
                    onChange={(_, data) => onProjectFieldChange('description', data.value)}
                  />
                </Field>
              </div>
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={() => setIsCreateDialogOpen(false)}>
                キャンセル
              </Button>
              <Button
                appearance="primary"
                data-testid="create-project-button"
                disabled={isBusy || !projectName.trim()}
                onClick={handleCreateProject}
              >
                プロジェクトを作成
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>

      <div className={styles.list} data-testid="project-list">
        {projects.length === 0 ? (
          <div className={styles.emptyState}>
            <Body2>まだプロジェクトがありません。「新規作成」ボタンから1件作成してください。</Body2>
          </div>
        ) : (
          projects.map((project) => {
            const isSelected = project.id === selectedProjectId

            return (
              <div
                key={project.id}
                className={mergeClasses(
                  styles.projectItem,
                  isSelected && styles.projectItemSelected
                )}
                data-testid={`project-card-${project.id}`}
              >
                <div className={styles.itemTopRow}>
                  <Button
                    appearance="subtle"
                    className={styles.selectButton}
                    onClick={() => onSelectProject(project.id)}
                  >
                    <div className={styles.projectInfo}>
                      <Body1Strong className={styles.projectName}>{project.name}</Body1Strong>
                      <Caption1 className={styles.projectDescription}>
                        {project.description || '説明なし'}
                      </Caption1>
                    </div>
                  </Button>

                  <Menu inline positioning={{ strategy: 'fixed' }}>
                    <MenuTrigger>
                      <MenuButton
                        appearance="subtle"
                        aria-label={`${project.name} のオプション`}
                        className={styles.menuButton}
                        disabled={isBusy}
                        menuIcon={null}
                        size="small"
                      >
                        ⋯
                      </MenuButton>
                    </MenuTrigger>
                    <MenuPopover className={styles.menuPopover}>
                      <MenuList className={styles.menuList}>
                        <MenuItem
                          aria-label={`${project.name} をExcelへエクスポート`}
                          disabled={isBusy}
                          onClick={() => onExportProjectToExcel(project.id)}
                        >
                          Excelへエクスポート
                        </MenuItem>
                        <MenuItem
                          aria-label={`${project.name} を複製`}
                          disabled={isBusy}
                          onClick={() => onDuplicateProject(project.id)}
                        >
                          このプロジェクトを複製
                        </MenuItem>
                        <MenuItem
                          aria-label={`${project.name} の名前を変更`}
                          disabled={isBusy}
                          onClick={() => openRenameDialog(project)}
                        >
                          プロジェクト名を変更
                        </MenuItem>
                        <MenuDivider />
                        <MenuItem
                          aria-label={`${project.name} プロジェクトを削除`}
                          className={styles.dangerMenuItem}
                          disabled={isBusy}
                          onClick={() => setProjectPendingDeletion(project)}
                        >
                          このプロジェクトを削除
                        </MenuItem>
                      </MenuList>
                    </MenuPopover>
                  </Menu>
                </div>

                <div className={styles.projectMeta}>
                  <Badge
                    appearance="tint"
                    className={styles.totalBadge}
                    color={isSelected ? 'brand' : 'informative'}
                    shape="rounded"
                    size="small"
                  >
                    {project.totalFunctionPoints} UFP
                  </Badge>

                  <div className={styles.metaRight}>
                    <Caption1>{project.functionCount} 機能</Caption1>
                    <Caption1>{project.estimatedEffortDays} 人日</Caption1>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      <Dialog
        open={projectPendingRename !== null}
        onOpenChange={(_event, data) => {
          if (!data.open) {
            closeRenameDialog()
          }
        }}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>プロジェクト名を変更</DialogTitle>
            <DialogContent>
              <Field label="新しいプロジェクト名">
                <Input
                  value={renameValue}
                  disabled={isBusy}
                  onChange={(_, data) => setRenameValue(data.value)}
                />
              </Field>
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={closeRenameDialog}>
                キャンセル
              </Button>
              <Button
                appearance="primary"
                disabled={isBusy || !renameValue.trim()}
                onClick={confirmRenameProject}
              >
                変更する
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>

      <Dialog
        open={projectPendingDeletion !== null}
        onOpenChange={(_event, data) => {
          if (!data.open) {
            closeDeleteDialog()
          }
        }}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>プロジェクトを削除しますか？</DialogTitle>
            <DialogContent className={styles.dialogContent}>
              {projectPendingDeletion
                ? `「${projectPendingDeletion.name}」を削除します。この操作は元に戻せません。`
                : ''}
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={closeDeleteDialog}>
                キャンセル
              </Button>
              <Button
                appearance="primary"
                className={styles.dangerConfirmButton}
                disabled={isBusy}
                onClick={confirmDeleteProject}
              >
                削除する
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </aside>
  )
}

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
  makeStyles,
  mergeClasses,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  tokens
} from '@fluentui/react-components'
import { useState } from 'react'

import type { FunctionEntry } from '../domain/fp'

interface FunctionEntryTableProps {
  entries: FunctionEntry[]
  isBusy: boolean
  onEditEntry: (entry: FunctionEntry) => void
  onDeleteEntry: (entryId: string) => void
}

const difficultyColorMap: Record<FunctionEntry['difficulty'], 'success' | 'warning' | 'danger'> = {
  Low: 'success',
  Average: 'warning',
  High: 'danger'
}

const useStyles = makeStyles({
  surface: {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow2
  },
  emptySurface: {
    flex: 1,
    minHeight: '160px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: tokens.spacingHorizontalXXL,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    color: tokens.colorNeutralForeground3,
    textAlign: 'center'
  },
  tableHeaderBar: {
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    paddingTop: tokens.spacingVerticalS,
    paddingRight: tokens.spacingHorizontalL,
    paddingBottom: tokens.spacingVerticalS,
    paddingLeft: tokens.spacingHorizontalL,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`
  },
  tableScroller: {
    minHeight: '140px',
    flex: 1,
    overflow: 'auto'
  },
  table: {
    width: '100%',
    tableLayout: 'fixed',
    borderCollapse: 'collapse'
  },
  stickyHeader: {
    position: 'sticky',
    top: 0,
    zIndex: 1,
    backgroundColor: tokens.colorNeutralBackground2
  },
  headerCell: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold
  },
  colName: {
    textAlign: 'left'
  },
  colType: {
    width: '84px',
    textAlign: 'center'
  },
  colNumber: {
    width: '72px',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  },
  colRef: {
    width: '92px',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  },
  colDifficulty: {
    width: '104px',
    textAlign: 'center'
  },
  colFp: {
    width: '68px',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  },
  colNote: {
    width: '84px',
    textAlign: 'center'
  },
  colAction: {
    width: '132px',
    textAlign: 'right'
  },
  row: {
    ':hover': {
      backgroundColor: tokens.colorSubtleBackgroundHover
    }
  },
  nameText: {
    display: 'block',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },
  numericCellContent: {
    width: '100%',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  },
  centerCellContent: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  fpValue: {
    color: tokens.colorBrandForeground1
  },
  noteFallback: {
    color: tokens.colorNeutralForeground4
  },
  actionCell: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'nowrap',
    gap: tokens.spacingHorizontalXS
  },
  deleteButton: {
    color: tokens.colorPaletteRedForeground1
  },
  dialogContent: {
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    wordBreak: 'break-word'
  }
})

export function FunctionEntryTable({
  entries,
  isBusy,
  onEditEntry,
  onDeleteEntry
}: FunctionEntryTableProps): React.JSX.Element {
  const styles = useStyles()
  const [selectedNoteEntry, setSelectedNoteEntry] = useState<FunctionEntry | null>(null)

  if (entries.length === 0) {
    return (
      <section className={styles.emptySurface}>
        <Body2>
          まだ機能が登録されていません。上のフォームから最初の FP エントリを追加してください。
        </Body2>
      </section>
    )
  }

  return (
    <section className={styles.surface}>
      <div className={styles.tableHeaderBar}>
        <Body1Strong>登録済み機能</Body1Strong>
        <Badge appearance="tint" color="subtle" shape="rounded" size="small">
          {entries.length} 件
        </Badge>
      </div>

      <div className={styles.tableScroller}>
        <Table aria-label="登録済み機能" className={styles.table} size="small">
          <colgroup>
            <col />
            <col style={{ width: '84px' }} />
            <col style={{ width: '72px' }} />
            <col style={{ width: '96px' }} />
            <col style={{ width: '104px' }} />
            <col style={{ width: '68px' }} />
            <col style={{ width: '80px' }} />
            <col style={{ width: '132px' }} />
          </colgroup>
          <TableHeader className={styles.stickyHeader}>
            <TableRow>
              <TableHeaderCell className={mergeClasses(styles.headerCell, styles.colName)}>
                機能名
              </TableHeaderCell>
              <TableHeaderCell className={mergeClasses(styles.headerCell, styles.colType)}>
                <span className={styles.centerCellContent}>Type</span>
              </TableHeaderCell>
              <TableHeaderCell className={mergeClasses(styles.headerCell, styles.colNumber)}>
                <span className={styles.numericCellContent}>DET</span>
              </TableHeaderCell>
              <TableHeaderCell className={mergeClasses(styles.headerCell, styles.colRef)}>
                <span className={styles.numericCellContent}>FTR / RET</span>
              </TableHeaderCell>
              <TableHeaderCell className={mergeClasses(styles.headerCell, styles.colDifficulty)}>
                <span className={styles.centerCellContent}>難易度</span>
              </TableHeaderCell>
              <TableHeaderCell className={mergeClasses(styles.headerCell, styles.colFp)}>
                <span className={styles.numericCellContent}>FP</span>
              </TableHeaderCell>
              <TableHeaderCell className={mergeClasses(styles.headerCell, styles.colNote)}>
                <span className={styles.centerCellContent}>備考</span>
              </TableHeaderCell>
              <TableHeaderCell className={mergeClasses(styles.headerCell, styles.colAction)}>
                <span className={styles.numericCellContent}>操作</span>
              </TableHeaderCell>
            </TableRow>
          </TableHeader>

          <TableBody data-testid="function-entry-table-body">
            {entries.map((entry) => {
              const noteCell = entry.note ? (
                <div className={styles.centerCellContent}>
                  <Button
                    appearance="subtle"
                    aria-label={`${entry.name} の備考を表示`}
                    data-testid={`function-entry-note-detail-${entry.id}`}
                    size="small"
                    onClick={() => setSelectedNoteEntry(entry)}
                  >
                    詳細
                  </Button>
                </div>
              ) : (
                <div className={styles.centerCellContent}>
                  <Caption1 className={styles.noteFallback}>—</Caption1>
                </div>
              )

              return (
                <TableRow
                  key={entry.id}
                  className={styles.row}
                  data-testid={`function-entry-${entry.id}`}
                >
                  <TableCell className={styles.colName}>
                    <Body1Strong className={styles.nameText} title={entry.name}>
                      {entry.name}
                    </Body1Strong>
                  </TableCell>
                  <TableCell className={styles.colType}>
                    <div className={styles.centerCellContent}>
                      <Badge appearance="outline" color="informative" shape="rounded" size="small">
                        {entry.functionType}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className={styles.colNumber}>
                    <div className={styles.numericCellContent}>{entry.det}</div>
                  </TableCell>
                  <TableCell className={styles.colRef}>
                    <div className={styles.numericCellContent}>{entry.referenceCount}</div>
                  </TableCell>
                  <TableCell className={styles.colDifficulty}>
                    <div className={styles.centerCellContent}>
                      <Badge
                        appearance="tint"
                        color={difficultyColorMap[entry.difficulty]}
                        shape="rounded"
                        size="small"
                      >
                        {entry.difficulty}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className={styles.colFp}>
                    <div className={styles.numericCellContent}>
                      <Body1Strong className={styles.fpValue}>{entry.functionPoints}</Body1Strong>
                    </div>
                  </TableCell>
                  <TableCell className={styles.colNote}>{noteCell}</TableCell>
                  <TableCell className={styles.colAction}>
                    <div className={styles.actionCell}>
                      <Button
                        aria-label={`${entry.name} を編集`}
                        appearance="subtle"
                        disabled={isBusy}
                        size="small"
                        onClick={() => onEditEntry(entry)}
                      >
                        編集
                      </Button>
                      <Button
                        aria-label={`${entry.name} を削除`}
                        appearance="subtle"
                        className={styles.deleteButton}
                        disabled={isBusy}
                        size="small"
                        onClick={() => onDeleteEntry(entry.id)}
                      >
                        削除
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={selectedNoteEntry !== null}
        onOpenChange={(_event, data) => {
          if (!data.open) {
            setSelectedNoteEntry(null)
          }
        }}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>
              {selectedNoteEntry ? `${selectedNoteEntry.name} の備考` : '備考'}
            </DialogTitle>
            <DialogContent
              className={styles.dialogContent}
              data-testid="function-note-dialog-content"
            >
              {selectedNoteEntry?.note}
            </DialogContent>
            <DialogActions>
              <Button appearance="primary" onClick={() => setSelectedNoteEntry(null)}>
                閉じる
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </section>
  )
}

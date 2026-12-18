import { Component, EventEmitter, inject, Input, Output } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatDialog } from '@angular/material/dialog'
import type { FunctionEntry } from '../../domain/fp'
import { NoteDetailDialog } from './note-detail-dialog'

@Component({
  selector: 'app-function-entry-table',
  host: { style: 'display: contents' },
  imports: [MatButtonModule],
  template: `
    <section>
      <h2>機能一覧</h2>
      @if (entries.length) {
        <table>
          <thead>
            <tr>
              <th>機能名</th>
              <th>種別</th>
              <th>DET</th>
              <th>FTR/RET</th>
              <th>難易度</th>
              <th>FP</th>
              <th>備考</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody data-testid="function-entry-table-body">
            @for (e of entries; track e.id) {
              <tr>
                <td>{{ e.name }}</td>
                <td>{{ e.functionType }}</td>
                <td>{{ e.det }}</td>
                <td>{{ e.referenceCount }}</td>
                <td>{{ e.difficulty }}</td>
                <td>
                  <b>{{ e.functionPoints }}</b>
                </td>
                <td>
                  @if (e.note) {
                    <button
                      matButton
                      [attr.data-testid]="'function-entry-note-detail-' + e.id"
                      (click)="showNote(e.note)"
                    >
                      詳細
                    </button>
                  }
                </td>
                <td>
                  <button
                    matButton
                    [disabled]="busy"
                    [attr.aria-label]="e.name + ' を編集'"
                    (click)="edit.emit(e)"
                  >
                    編集
                  </button>
                  <button
                    matButton
                    [disabled]="busy"
                    [attr.aria-label]="e.name + ' を削除'"
                    (click)="remove.emit(e.id)"
                  >
                    削除
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p>まだ機能が登録されていません。上のフォームから最初の FP エントリを追加してください。</p>
      }
    </section>
  `
})
export class FunctionEntryTable {
  @Input({ required: true }) entries!: readonly FunctionEntry[]
  @Input() busy = false
  @Output() readonly edit = new EventEmitter<FunctionEntry>()
  @Output() readonly remove = new EventEmitter<string>()
  private readonly dialog = inject(MatDialog)

  showNote(note: string): void {
    this.dialog.open(NoteDetailDialog, { data: note })
  }
}

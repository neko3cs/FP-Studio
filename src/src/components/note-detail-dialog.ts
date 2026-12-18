import { Component, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog'

@Component({
  selector: 'app-note-detail-dialog',
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>備考</h2>
    <mat-dialog-content class="note" data-testid="function-note-dialog-content">
      {{ note }}
    </mat-dialog-content>
    <mat-dialog-actions>
      <button matButton mat-dialog-close>閉じる</button>
    </mat-dialog-actions>
  `
})
export class NoteDetailDialog {
  readonly note = inject<string>(MAT_DIALOG_DATA)
}

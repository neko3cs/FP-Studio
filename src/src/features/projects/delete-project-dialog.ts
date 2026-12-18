import { Component, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog'
import type { ProjectSummary } from '../../domain/fp'
import { Studio } from '../../studio'

@Component({
  selector: 'app-delete-project-dialog',
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>プロジェクトを削除しますか？</h2>
    <mat-dialog-content>
      「{{ target.name }}」を削除します。この操作は元に戻せません。
    </mat-dialog-content>
    <mat-dialog-actions>
      <button matButton mat-dialog-close>キャンセル</button>
      <button matButton="filled" class="danger" (click)="confirm()">削除する</button>
    </mat-dialog-actions>
  `
})
export class DeleteProjectDialog {
  readonly target = inject<ProjectSummary>(MAT_DIALOG_DATA)
  private readonly app = inject(Studio)
  private readonly dialogRef = inject(MatDialogRef<DeleteProjectDialog>)

  confirm(): void {
    void this.app.remove(this.target.id)
    this.dialogRef.close()
  }
}

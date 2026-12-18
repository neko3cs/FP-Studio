import { Component, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import type { ProjectSummary } from '../../domain/fp'
import { Studio } from '../../studio'
import { ProjectForm } from './project-form'

@Component({
  selector: 'app-project-editor-dialog',
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>{{ target ? 'プロジェクト名を変更' : '新規プロジェクト' }}</h2>
    <form (submit)="$event.preventDefault(); save()">
      <mat-dialog-content>
        <mat-form-field>
          <mat-label>{{ target ? '新しいプロジェクト名' : 'プロジェクト名' }}</mat-label>
          <input
            #name
            matInput
            data-testid="project-name-input"
            [value]="form.name()"
            (input)="form.name.set(name.value)"
          />
        </mat-form-field>
        @if (!target) {
          <mat-form-field>
            <mat-label>説明</mat-label>
            <textarea
              #desc
              matInput
              data-testid="project-description-input"
              (input)="form.description.set(desc.value)"
            ></textarea>
          </mat-form-field>
        }
      </mat-dialog-content>
      <mat-dialog-actions>
        <button matButton type="button" mat-dialog-close>キャンセル</button>
        <button
          matButton="filled"
          data-testid="create-project-button"
          [disabled]="!form.canSubmit() || app.busy() || app.loading()"
        >
          {{ target ? '変更する' : 'プロジェクトを作成' }}
        </button>
      </mat-dialog-actions>
    </form>
  `
})
export class ProjectEditorDialog {
  readonly target = inject<ProjectSummary | null>(MAT_DIALOG_DATA)
  readonly app = inject(Studio)
  private readonly dialogRef = inject(MatDialogRef<ProjectEditorDialog>)
  readonly form = new ProjectForm()

  constructor() {
    this.form.name.set(this.target?.name ?? '')
  }

  save(): void {
    if (!this.form.canSubmit()) return
    if (this.target) void this.app.rename(this.target.id, this.form.name())
    else void this.app.create(this.form.name(), this.form.description())
    this.dialogRef.close()
  }
}

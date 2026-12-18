import { Component, inject, type TemplateRef } from '@angular/core'
import { Studio } from '../studio'
import { MatButtonModule } from '@angular/material/button'
import { MatMenuModule } from '@angular/material/menu'
import { MatDialogModule } from '@angular/material/dialog'
import { MatInputModule } from '@angular/material/input'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatDialog } from '@angular/material/dialog'
import { ProjectForm } from '../forms'
import type { ProjectSummary } from '../domain/fp'
@Component({
  selector: 'app-projects',
  imports: [MatButtonModule, MatMenuModule, MatDialogModule, MatInputModule, MatFormFieldModule],
  templateUrl: './projects.html'
})
export class Projects {
  readonly app = inject(Studio)
  readonly dialog = inject(MatDialog)
  form = new ProjectForm()
  target: ProjectSummary | null = null
  open(template: TemplateRef<unknown>, target: ProjectSummary | null = null): void {
    this.target = target
    this.form = new ProjectForm()
    this.form.name.set(target?.name ?? '')
    this.dialog.open(template, { width: '470px' })
  }
  save(): void {
    if (!this.form.canSubmit()) return
    if (this.target) void this.app.rename(this.target.id, this.form.name())
    else void this.app.create(this.form.name(), this.form.description())
    this.dialog.closeAll()
  }
}

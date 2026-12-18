import { Component, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatDialog } from '@angular/material/dialog'
import { MatMenuModule } from '@angular/material/menu'
import type { ProjectSummary } from '../../domain/fp'
import { Studio } from '../../studio'
import { DeleteProjectDialog } from './delete-project-dialog'
import { ProjectEditorDialog } from './project-editor-dialog'

@Component({
  selector: 'app-projects',
  imports: [MatButtonModule, MatMenuModule],
  template: `
    <div class="brand">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="currentColor" />
        <path
          d="M9 23V9H24M9 16H19M17 23H23"
          stroke="var(--mat-sys-on-primary)"
          stroke-width="3"
          fill="none"
        /></svg
      >FP Studio
    </div>
    <button
      matButton="filled"
      class="create"
      data-testid="open-create-project-dialog-button"
      [disabled]="app.busy() || app.loading()"
      (click)="openEditor()"
    >
      ＋ 新規プロジェクト
    </button>
    <h2>
      プロジェクト <small>{{ app.projects().length }}</small>
    </h2>
    <div data-testid="project-list" class="list">
      @for (p of app.projects(); track p.id) {
        <div class="project" [class.active]="app.selectedId() === p.id">
          <button class="pick" [disabled]="app.busy() || app.loading()" (click)="app.select(p.id)">
            <strong>{{ p.name }}</strong>
            <small>{{ p.totalFunctionPoints }} UFP&emsp;·&emsp;{{ p.functionCount }} 機能</small>
          </button>
          <button
            matIconButton
            [disabled]="app.busy() || app.loading()"
            [attr.aria-label]="p.name + ' のオプション'"
            [matMenuTriggerFor]="menu"
          >
            ⋯
          </button>
          <mat-menu #menu="matMenu">
            <button
              mat-menu-item
              [attr.aria-label]="p.name + ' の名前を変更'"
              (click)="openEditor(p)"
            >
              名前を変更
            </button>
            <button
              mat-menu-item
              [attr.aria-label]="p.name + ' を複製'"
              (click)="app.duplicate(p.id)"
            >
              複製
            </button>
            <button
              mat-menu-item
              [attr.aria-label]="p.name + ' をExcelへエクスポート'"
              (click)="app.exportExcel(p.id)"
            >
              Excelへエクスポート
            </button>
            <button
              mat-menu-item
              [attr.aria-label]="p.name + ' プロジェクトを削除'"
              (click)="openDelete(p)"
            >
              プロジェクトを削除
            </button>
          </mat-menu>
        </div>
      }
    </div>
  `
})
export class Projects {
  readonly app = inject(Studio)
  private readonly dialog = inject(MatDialog)

  openEditor(target: ProjectSummary | null = null): void {
    this.dialog.open(ProjectEditorDialog, { data: target, width: '470px' })
  }

  openDelete(target: ProjectSummary): void {
    this.dialog.open(DeleteProjectDialog, { data: target, width: '470px' })
  }
}

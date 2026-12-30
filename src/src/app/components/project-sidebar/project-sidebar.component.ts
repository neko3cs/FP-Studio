import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core'
import { FormField, disabled, form } from '@angular/forms/signals'
import { FuiBadge } from '@neko3cs/ngx-fluentui-angular/badge'
import { FuiButton, FuiButtonIcon } from '@neko3cs/ngx-fluentui-angular/button'
import {
  FuiDialog,
  FuiDialogActions,
  FuiDialogBody,
  FuiDialogContent,
  FuiDialogSurface,
  FuiDialogTitle
} from '@neko3cs/ngx-fluentui-angular/dialog'
import { FuiField } from '@neko3cs/ngx-fluentui-angular/field'
import { FuiInput } from '@neko3cs/ngx-fluentui-angular/input'
import {
  FuiMenu,
  FuiMenuDivider,
  FuiMenuItem,
  FuiMenuList,
  FuiMenuPopover,
  FuiMenuTrigger
} from '@neko3cs/ngx-fluentui-angular/menu'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'
import { FuiTextarea } from '@neko3cs/ngx-fluentui-angular/textarea'

import type { ProjectSummary } from '../../../domain/fp'
import { isProjectNameSubmittable, type ProjectForm } from '../../../forms/project-form'

@Component({
  selector: 'app-project-sidebar',
  imports: [
    FormField,
    FuiBadge,
    FuiButton,
    FuiButtonIcon,
    FuiDialog,
    FuiDialogActions,
    FuiDialogBody,
    FuiDialogContent,
    FuiDialogSurface,
    FuiDialogTitle,
    FuiField,
    FuiInput,
    FuiMenu,
    FuiMenuDivider,
    FuiMenuItem,
    FuiMenuList,
    FuiMenuPopover,
    FuiMenuTrigger,
    FuiText,
    FuiTextarea
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-sidebar.component.html',
  styleUrl: './project-sidebar.component.scss'
})
export class ProjectSidebarComponent {
  readonly projects = input.required<ProjectSummary[]>()
  readonly selectedProjectId = input.required<string | null>()
  readonly form = input.required<ProjectForm>()
  readonly isBusy = input.required<boolean>()

  readonly createProject = output<void>()
  readonly selectProject = output<string>()
  readonly duplicateProject = output<string>()
  readonly renameProject = output<{ projectId: string; name: string }>()
  readonly deleteProject = output<string>()
  readonly exportProject = output<string>()

  protected readonly isCreateOpen = signal(false)
  protected readonly pendingDeletion = signal<ProjectSummary | null>(null)
  protected readonly pendingRename = signal<ProjectSummary | null>(null)
  private readonly rename = signal({ name: '' })
  protected readonly renameFields = form(this.rename, (path) => {
    disabled(path, { when: () => this.isBusy() })
  })
  protected readonly canRename = computed(() => isProjectNameSubmittable(this.rename().name))

  protected confirmCreate(): void {
    this.createProject.emit()
    this.isCreateOpen.set(false)
  }

  protected openRename(project: ProjectSummary): void {
    this.rename.set({ name: project.name })
    this.pendingRename.set(project)
  }

  protected confirmRename(): void {
    const project = this.pendingRename()
    if (!project) return

    this.renameProject.emit({ projectId: project.id, name: this.rename().name })
    this.pendingRename.set(null)
  }

  protected confirmDelete(): void {
    const project = this.pendingDeletion()
    if (!project) return

    this.deleteProject.emit(project.id)
    this.pendingDeletion.set(null)
  }
}

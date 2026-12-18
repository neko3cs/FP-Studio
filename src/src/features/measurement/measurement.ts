import { Component, inject, signal } from '@angular/core'
import type { FunctionEntry } from '../../domain/fp'
import { Studio } from '../../studio'
import { EmptyProjectState } from './empty-project-state'
import { FunctionEntryForm } from './function-entry-form'
import { FunctionEntryTable } from './function-entry-table'
import { ProjectProductivity } from './project-productivity'
import { ProjectSummarySection } from './project-summary'

@Component({
  selector: 'app-measurement',
  imports: [
    EmptyProjectState,
    FunctionEntryForm,
    FunctionEntryTable,
    ProjectProductivity,
    ProjectSummarySection
  ],
  template: `
    @if (app.selected(); as p) {
      <app-project-summary
        [project]="p"
        [busy]="app.busy()"
        (exportExcel)="app.exportExcel(p.id)"
      />
      <app-project-productivity
        [productivity]="p.productivity"
        [form]="app.rate"
        [busy]="app.busy()"
        (save)="app.saveRate(p.id)"
      />
      <app-function-entry-form
        [projectName]="p.name"
        [form]="app.entry"
        [busy]="app.busy()"
        [expanded]="expanded()"
        (expandedChange)="expanded.set($event)"
        (save)="app.saveEntry(p.id)"
      />
      <app-function-entry-table
        [entries]="p.entries"
        [busy]="app.busy()"
        (edit)="startEdit($event)"
        (remove)="app.deleteEntry(p.id, $event)"
      />
    } @else {
      <app-empty-project-state />
    }
  `
})
export class Measurement {
  readonly app = inject(Studio)
  readonly expanded = signal(true)

  startEdit(entry: FunctionEntry): void {
    this.expanded.set(true)
    this.app.entry.edit(entry)
  }
}

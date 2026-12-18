import { Component, EventEmitter, Input, Output } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import type { ProjectDetail } from '../../domain/fp'

@Component({
  selector: 'app-project-summary',
  host: { style: 'display: contents' },
  imports: [MatButtonModule],
  template: `
    <header>
      <div>
        <h1 data-testid="summary-project-name">{{ project.name }}</h1>
        <p>{{ project.description || '説明なし' }}</p>
      </div>
      <button matButton="outlined" [disabled]="busy" (click)="exportExcel.emit()">
        Excelへエクスポート
      </button>
    </header>
    <div class="metrics">
      <section>
        合計 UFP<strong data-testid="summary-total-ufp">{{ project.totalFunctionPoints }}</strong>
      </section>
      <section>
        概算工数<strong data-testid="summary-estimated-effort"
          >{{ project.estimatedEffortDays }} 人日</strong
        >
      </section>
      <section>
        機能数<strong data-testid="summary-function-count">{{ project.functionCount }}</strong>
      </section>
    </div>
  `
})
export class ProjectSummarySection {
  @Input({ required: true }) project!: ProjectDetail
  @Input() busy = false
  @Output() readonly exportExcel = new EventEmitter<void>()
}

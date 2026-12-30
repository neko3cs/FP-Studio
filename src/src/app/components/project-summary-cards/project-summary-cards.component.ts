import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'

import type { ProjectDetail } from '../../../domain/fp'

@Component({
  selector: 'app-project-summary-cards',
  imports: [FuiText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-summary-cards.component.html',
  styleUrl: './project-summary-cards.component.scss'
})
export class ProjectSummaryCardsComponent {
  readonly project = input.required<ProjectDetail>()
  protected readonly cards = computed(() => {
    const project = this.project()
    return [
      {
        id: 'total-ufp',
        label: '合計 UFP',
        value: `${project.totalFunctionPoints}`,
        accent: true
      },
      {
        id: 'estimated-effort',
        label: '概算工数',
        value: `${project.estimatedEffortDays} 人日`,
        accent: false
      },
      { id: 'function-count', label: '機能数', value: `${project.functionCount}`, accent: false }
    ]
  })
}

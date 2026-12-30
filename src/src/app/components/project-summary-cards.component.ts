import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'

import type { ProjectDetail } from '../../domain/fp'

@Component({
  selector: 'app-project-summary-cards',
  imports: [FuiText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="header">
      <div class="identity">
        <h1 fuiText preset="title3" class="truncate" data-testid="summary-project-name">
          {{ project().name }}
        </h1>
        <span fuiText preset="caption1" class="truncate muted">
          {{ project().description || '説明なし' }}
        </span>
      </div>
      <div class="metrics">
        @for (card of cards(); track card.id) {
          <div class="metric">
            <span fuiText preset="caption1" class="muted">{{ card.label }}</span>
            <span
              fuiText
              preset="body1Strong"
              class="value"
              [class.accent]="card.accent"
              [attr.data-testid]="'summary-' + card.id"
              >{{ card.value }}</span
            >
          </div>
        }
      </div>
    </header>
  `,
  styles: `
    :host {
      display: contents;
    }
    .header {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalXL);
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
      background-color: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusLarge);
      box-shadow: var(--shadow2);
    }
    .identity {
      min-width: 0;
      flex: 1 1 260px;
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalXXS);
    }
    h1 {
      margin: 0;
    }
    .truncate {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .muted {
      color: var(--colorNeutralForeground3);
    }
    .metrics {
      flex-shrink: 0;
      display: flex;
      gap: var(--spacingHorizontalL);
    }
    .metric {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      justify-content: center;
      gap: var(--spacingVerticalXXS);
      padding-left: var(--spacingHorizontalL);
      border-left: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }
    .metric:first-child {
      padding-left: 0;
      border-left: none;
    }
    .value {
      font-size: var(--fontSizeBase500);
      line-height: var(--lineHeightBase500);
      font-variant-numeric: tabular-nums;
    }
    .value.accent {
      color: var(--colorBrandForeground1);
    }
  `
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

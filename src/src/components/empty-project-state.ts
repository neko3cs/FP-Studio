import { Component } from '@angular/core'

@Component({
  selector: 'app-empty-project-state',
  host: { style: 'display: contents' },
  template: `
    <div class="empty">
      <svg viewBox="0 0 96 80" width="96" aria-hidden="true">
        <path
          d="M7 65V15Q7 9 13 9H36L46 20H82Q89 20 89 27V65Q89 72 82 72H14Q7 72 7 65"
          fill="var(--mat-sys-primary-container)"
        />
        <path
          d="M7 32H89M48 40V62M37 51H59"
          stroke="currentColor"
          stroke-width="4"
          stroke-linecap="round"
        />
      </svg>
      <h1>最初のプロジェクトを作成してください</h1>
      <p>左の「新規プロジェクト」から FP 計測を始められます。</p>
    </div>
  `
})
export class EmptyProjectState {}

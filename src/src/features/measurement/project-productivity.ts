import { Component, EventEmitter, Input, Output, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import type { ProductivityForm } from '../../productivity-form'

@Component({
  selector: 'app-project-productivity',
  host: { style: 'display: contents' },
  imports: [MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <section class="compact">
      <button
        matButton
        data-testid="project-productivity-accordion-button"
        [attr.aria-expanded]="expanded()"
        (click)="expanded.set(!expanded())"
      >
        生産性&emsp;{{ productivity.toFixed(2) }} 人日 / FP&emsp;{{ expanded() ? '−' : '＋' }}
      </button>
      @if (expanded()) {
        <div class="row">
          <mat-form-field subscriptSizing="dynamic">
            <mat-label>生産性（人日 / FP）</mat-label>
            <input
              matInput
              [disabled]="busy"
              #v
              type="number"
              step="0.01"
              data-testid="project-productivity-input"
              [value]="form.value()"
              (input)="form.value.set(v.value)"
            />
          </mat-form-field>
          <button
            matButton="filled"
            data-testid="project-productivity-save-button"
            [disabled]="!form.canSubmit() || busy"
            (click)="save.emit()"
          >
            値を更新
          </button>
        </div>
      }
    </section>
  `
})
export class ProjectProductivity {
  @Input({ required: true }) productivity!: number
  @Input({ required: true }) form!: ProductivityForm
  @Input() busy = false
  @Output() readonly save = new EventEmitter<void>()
  readonly expanded = signal(false)
}

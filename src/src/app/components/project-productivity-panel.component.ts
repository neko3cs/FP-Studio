import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core'
import { FormField } from '@angular/forms/signals'
import { FuiBadge } from '@neko3cs/ngx-fluentui-angular/badge'
import { FuiButton } from '@neko3cs/ngx-fluentui-angular/button'
import { FuiField } from '@neko3cs/ngx-fluentui-angular/field'
import { FuiInput } from '@neko3cs/ngx-fluentui-angular/input'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'

import type { ProductivityForm } from '../../forms/productivity-form'

@Component({
  selector: 'app-project-productivity-panel',
  imports: [FormField, FuiBadge, FuiButton, FuiField, FuiInput, FuiText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="surface">
      <button
        fuiButton
        type="button"
        appearance="subtle"
        class="header-button"
        aria-controls="project-productivity-panel-content"
        data-testid="project-productivity-accordion-button"
        [attr.aria-expanded]="isOpen()"
        (click)="isOpen.set(!isOpen())"
      >
        <span class="row">
          <span fuiText preset="body1Strong">プロジェクト生産性</span>
          <fui-badge appearance="tint" color="subtle" shape="rounded" class="rate">
            {{ form().value() }} 人日 / FP
          </fui-badge>
        </span>
        <span class="row muted">
          <span fuiText preset="caption1">{{ isOpen() ? '閉じる' : '編集' }}</span>
          <span class="chevron" [class.open]="isOpen()">▾</span>
        </span>
      </button>

      @if (isOpen()) {
        <form class="panel" id="project-productivity-panel-content" (submit)="onSubmit($event)">
          <fui-field class="field" label="このプロジェクトの生産性 (人日 / FP)">
            <fui-input
              data-testid="project-productivity-input"
              inputMode="decimal"
              [formField]="form().fields.productivity"
            />
          </fui-field>
          <button
            fuiButton
            type="submit"
            appearance="primary"
            data-testid="project-productivity-save-button"
            [disabled]="isBusy() || !form().canSubmit()"
          >
            値を更新
          </button>
        </form>
      }
    </section>
  `,
  styles: `
    :host {
      display: contents;
    }
    .surface {
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      background-color: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      border-radius: var(--borderRadiusLarge);
    }
    .header-button {
      width: 100%;
      justify-content: space-between;
      min-height: 42px;
      padding: var(--spacingVerticalXS) var(--spacingHorizontalL);
      border-radius: var(--borderRadiusLarge);
      font-weight: var(--fontWeightRegular);
    }
    .row {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalM);
      min-width: 0;
    }
    .muted {
      gap: var(--spacingHorizontalS);
      color: var(--colorNeutralForeground3);
    }
    .rate {
      font-variant-numeric: tabular-nums;
    }
    .chevron {
      display: inline-block;
      transition: transform var(--durationFast);
    }
    .chevron.open {
      transform: rotate(180deg);
    }
    .panel {
      display: flex;
      align-items: flex-end;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalM);
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
      border-top: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
    }
    .field {
      flex: 0 1 260px;
    }
  `
})
export class ProjectProductivityPanelComponent {
  readonly form = input.required<ProductivityForm>()
  readonly isBusy = input.required<boolean>()
  readonly save = output<void>()
  protected readonly isOpen = signal(false)

  protected onSubmit(event: Event): void {
    event.preventDefault()
    // 送信ボタンの無効化を経ない submit でも、保存できない状態では要求しない。
    if (this.isBusy() || !this.form().canSubmit()) return
    this.save.emit()
  }
}

import { ChangeDetectionStrategy, Component } from '@angular/core'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'

@Component({
  selector: 'app-empty-project-state',
  imports: [FuiText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="root">
      <div class="icon" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <rect
            x="4"
            y="3"
            width="16"
            height="18"
            rx="2.5"
            stroke="currentColor"
            stroke-width="1.6"
          />
          <path
            d="M8 8H16M8 12H16M8 16H12"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
          />
        </svg>
      </div>
      <h2 fuiText preset="title3">最初のプロジェクトを作成してください</h2>
      <span fuiText preset="body2" class="subtitle">
        左側の「新規作成」からプロジェクトを作成すると、IFPUG 標準の UFP 計測・概算工数算出・Excel
        出力を始められます。
      </span>
    </div>
  `,
  styles: `
    :host {
      display: contents;
    }
    .root {
      flex: 1;
      height: 100%;
      min-height: 360px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--spacingVerticalM);
      padding: var(--spacingHorizontalXXL);
      text-align: center;
    }
    .icon {
      width: 56px;
      height: 56px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: var(--borderRadiusXLarge);
      background-color: var(--colorBrandBackground2);
      color: var(--colorBrandForeground1);
    }
    h2 {
      margin: 0;
    }
    .subtitle {
      max-width: 400px;
      color: var(--colorNeutralForeground3);
    }
  `
})
export class EmptyProjectStateComponent {}

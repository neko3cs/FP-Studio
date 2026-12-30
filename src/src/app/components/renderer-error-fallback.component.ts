import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { FuiButton } from '@neko3cs/ngx-fluentui-angular/button'

import { reloadRenderer } from '../../rendererErrorUtils'

@Component({
  selector: 'app-renderer-error-fallback',
  imports: [FuiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="shell" data-testid="renderer-error-fallback">
      <div class="card">
        <div>
          <h1>画面の表示中にエラーが発生しました。</h1>
          <p>再読み込みで復旧する場合があります。問題が続く場合は直前の操作を確認してください。</p>
        </div>
        <div class="message">{{ error().message }}</div>
        <div class="actions">
          <button fuiButton type="button" appearance="primary" (click)="reload()">
            再読み込み
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }
    .shell {
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: var(--spacingHorizontalXXXL);
      background-color: var(--colorNeutralBackground2);
    }
    .card {
      width: 100%;
      max-width: 560px;
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalXL);
      padding: var(--spacingHorizontalXXL);
      border-radius: var(--borderRadiusXLarge);
      background-color: var(--colorNeutralBackground1);
      box-shadow: var(--shadow16);
    }
    h1 {
      margin: 0;
      font-size: var(--fontSizeBase600);
      line-height: var(--lineHeightBase600);
    }
    p {
      margin-bottom: 0;
    }
    .message {
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
      border-radius: var(--borderRadiusLarge);
      background-color: var(--colorPaletteRedBackground1);
      color: var(--colorPaletteRedForeground1);
      white-space: pre-wrap;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
    }
  `
})
export class RendererErrorFallbackComponent {
  readonly error = input.required<Error>()
  protected readonly reload = reloadRenderer
}

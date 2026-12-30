import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { FuiBadge } from '@neko3cs/ngx-fluentui-angular/badge'
import { FuiButton } from '@neko3cs/ngx-fluentui-angular/button'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'

import type { UpdateState } from '../../commands/update'

@Component({
  selector: 'app-update-status-card',
  imports: [FuiBadge, FuiButton, FuiText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card">
      <div class="header">
        <span fuiText preset="body1Strong">アプリの更新</span>
        @if (state().version; as version) {
          <fui-badge appearance="tint" color="brand" shape="rounded" size="small">{{
            version
          }}</fui-badge>
        }
      </div>

      <span fuiText preset="body2" class="message">{{
        state().message ?? '状態を読み込んでいます…'
      }}</span>

      @if (state().progress; as progress) {
        <div class="track" aria-hidden="true">
          <div class="bar" [style.width.%]="progress.percent"></div>
        </div>
      }

      <div class="controls">
        <!-- 再確認できるのは失敗したときだけ。確認はアプリの起動時に自動で始まる。 -->
        <button
          fuiButton
          type="button"
          size="small"
          [disabled]="state().status !== 'error'"
          (click)="checkForUpdates.emit()"
        >
          更新を確認
        </button>
        @if (state().status === 'manual') {
          <button
            fuiButton
            type="button"
            appearance="primary"
            size="small"
            (click)="openReleasePage.emit()"
          >
            ダウンロードページを開く
          </button>
        } @else {
          <button
            fuiButton
            type="button"
            appearance="primary"
            size="small"
            [disabled]="state().status !== 'ready'"
            (click)="installUpdate.emit()"
          >
            今すぐインストール
          </button>
        }
      </div>
    </section>
  `,
  styles: `
    :host {
      display: contents;
    }
    .card {
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalS);
      padding: var(--spacingVerticalM) var(--spacingHorizontalL);
      background-color: var(--colorNeutralBackground1);
      border: var(--strokeWidthThin) solid var(--colorNeutralStroke1);
      border-radius: var(--borderRadiusLarge);
      box-shadow: var(--shadow16);
      overflow: hidden;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalM);
    }
    .message {
      color: var(--colorNeutralForeground2);
    }
    .track {
      height: 6px;
      border-radius: var(--borderRadiusCircular);
      background-color: var(--colorNeutralBackground5);
      overflow: hidden;
    }
    .bar {
      height: 100%;
      border-radius: var(--borderRadiusCircular);
      background-color: var(--colorBrandBackground);
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      gap: var(--spacingHorizontalS);
      padding-top: var(--spacingVerticalXS);
    }
  `
})
export class UpdateStatusCardComponent {
  readonly state = input.required<UpdateState>()
  readonly checkForUpdates = output<void>()
  readonly installUpdate = output<void>()
  readonly openReleasePage = output<void>()
}

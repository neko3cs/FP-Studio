import { Component, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatProgressBarModule } from '@angular/material/progress-bar'
import { Studio } from '../../studio'

@Component({
  selector: 'app-updates',
  imports: [MatButtonModule, MatProgressBarModule],
  template: `
    @let state = app.updateState();
    @if (state.status !== 'idle') {
      <section class="updates" role="status">
        <strong>アプリの更新</strong>
        @if (state.version) {
          <span>&emsp;{{ state.version }}</span>
        }
        <p>{{ state.message ?? '状態を読み込んでいます…' }}</p>
        @if (state.progress) {
          <mat-progress-bar [value]="state.progress.percent" />
        }
        <button
          matButton
          [disabled]="state.status !== 'error'"
          (click)="app.update('checkForUpdates')"
        >
          更新を確認
        </button>
        @if (state.status === 'manual') {
          <button matButton="filled" (click)="app.update('openReleasePage')">
            ダウンロードページを開く
          </button>
        } @else {
          <button
            matButton="filled"
            [disabled]="state.status !== 'ready'"
            (click)="app.update('installUpdate')"
          >
            今すぐインストール
          </button>
        }
      </section>
    }
  `
})
export class Updates {
  readonly app = inject(Studio)
}

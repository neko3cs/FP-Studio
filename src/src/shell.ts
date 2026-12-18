import { Component, inject, signal } from '@angular/core'
import { Errors } from './errors'
import { Measurement } from './features/measurement/measurement'
import { Projects } from './features/projects/projects'
import { Settings } from './features/settings/settings'
import { Updates } from './features/updates/updates'
import { Studio } from './studio'

@Component({
  selector: 'app-root',
  imports: [Projects, Settings, Updates, Measurement],
  template: `
    @if (errors.message(); as message) {
      <section role="alert" data-testid="renderer-error-fallback">
        <h1>画面の表示中にエラーが発生しました。</h1>
        <p>{{ message }}</p>
        <button (click)="errors.reload()">再読み込み</button>
      </section>
    } @else {
      <div class="shell" data-testid="fp-studio-app">
        <nav [class.wide]="expanded()">
          @let toggle = expanded() ? 'メニューを折りたたむ' : 'メニューを展開する';
          <button
            data-testid="side-menu-toggle"
            [attr.aria-label]="toggle"
            [attr.aria-expanded]="expanded()"
            (click)="expanded.set(!expanded())"
          >
            <svg viewBox="0 0 24 24"><path d="M3 6H21M3 12H21M3 18H21" /></svg>
            <span role="tooltip">{{ toggle }}</span>
          </button>
          <button
            data-testid="side-menu-projects"
            aria-label="プロジェクト"
            [class.active]="!settings()"
            (click)="settings.set(false)"
          >
            <svg viewBox="0 0 24 24"><path d="M2 5H9L11 7H22V20H2ZM2 10H22" /></svg>
            <span role="tooltip">プロジェクト</span>
          </button>
          <button
            data-testid="side-menu-settings"
            aria-label="設定"
            [class.active]="settings()"
            (click)="settings.set(true)"
          >
            <svg viewBox="0 0 24 24">
              <path d="M3 7H7M13 7H21M3 17H12M18 17H21" />
              <circle cx="10" cy="7" r="3" />
              <circle cx="15" cy="17" r="3" />
            </svg>
            <span role="tooltip">設定</span>
          </button>
        </nav>
        @if (!settings()) {
          <app-projects />
        }
        <main>
          @if (app.error(); as error) {
            <p class="alert" data-testid="app-error-message" role="alert">{{ error }}</p>
          }
          @if (app.loading()) {
            <p>ローカルデータを読み込んでいます…</p>
          } @else if (settings()) {
            <app-settings />
          } @else {
            <app-measurement />
          }
        </main>
        <app-updates />
      </div>
    }
  `
})
export class Shell {
  readonly app = inject(Studio)
  readonly errors = inject(Errors)
  readonly expanded = signal(false)
  readonly settings = signal(false)
}

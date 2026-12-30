import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { FuiButton, FuiButtonIcon } from '@neko3cs/ngx-fluentui-angular/button'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'
import { FuiTooltip } from '@neko3cs/ngx-fluentui-angular/tooltip'

import type { AppView } from '../../services/app-state.service'

const MENU_ITEMS: { view: AppView; testId: string; label: string }[] = [
  { view: 'workspace', testId: 'side-menu-projects', label: 'プロジェクト' },
  { view: 'settings', testId: 'side-menu-settings', label: '設定' }
]

@Component({
  selector: 'app-navigation',
  imports: [FuiButton, FuiButtonIcon, FuiText, FuiTooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav aria-label="メインナビゲーション" class="rail" [class.open]="isOpen()">
      <div class="header">
        @if (isOpen()) {
          <div class="brand">
            <span class="brand-badge" aria-hidden="true">
              <span fuiText preset="caption1Strong">FP</span>
            </span>
            <span fuiText preset="body1Strong" class="brand-title">FP Studio</span>
          </div>
        }
        <!-- ツールチップでボタン名を上書きしないよう inaccessible にする -->
        <button
          fuiButton
          type="button"
          appearance="subtle"
          iconOnly
          class="toggle"
          data-testid="side-menu-toggle"
          [attr.aria-label]="isOpen() ? 'サイドメニューを折りたたむ' : 'サイドメニューを展開する'"
          [fuiTooltip]="isOpen() ? 'メニューを折りたたむ' : 'メニューを展開する'"
          fuiTooltipRelationship="inaccessible"
          fuiTooltipPositioning="after"
          (click)="toggleOpen.emit()"
        >
          <svg fuiButtonIcon viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M3 5.5H17M3 10H17M3 14.5H17"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
            />
          </svg>
        </button>
      </div>

      <div class="menu">
        @for (item of items; track item.view) {
          <button
            fuiButton
            type="button"
            appearance="subtle"
            class="nav-button"
            [class.active]="selectedView() === item.view"
            [attr.data-testid]="item.testId"
            [attr.aria-label]="item.label"
            [attr.aria-current]="selectedView() === item.view ? 'page' : null"
            [fuiTooltip]="isOpen() ? '' : item.label"
            fuiTooltipRelationship="label"
            fuiTooltipPositioning="after"
            (click)="viewChange.emit(item.view)"
          >
            @if (item.view === 'workspace') {
              <svg fuiButtonIcon viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="M2.75 5.5C2.75 4.53 3.53 3.75 4.5 3.75H7.65C8.14 3.75 8.61 3.96 8.94 4.32L10.06 5.56C10.39 5.92 10.86 6.13 11.35 6.13H15.5C16.47 6.13 17.25 6.91 17.25 7.88V14.5C17.25 15.47 16.47 16.25 15.5 16.25H4.5C3.53 16.25 2.75 15.47 2.75 14.5V5.5Z"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linejoin="round"
                />
              </svg>
            } @else {
              <svg fuiButtonIcon viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="10" cy="10" r="2.75" stroke="currentColor" stroke-width="1.5" />
                <path
                  d="M10 2.75V4.5M10 15.5V17.25M17.25 10H15.5M4.5 10H2.75M15.13 4.87L13.89 6.11M6.11 13.89L4.87 15.13M15.13 15.13L13.89 13.89M6.11 6.11L4.87 4.87"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                />
              </svg>
            }
            @if (isOpen()) {
              <span class="nav-label">{{ item.label }}</span>
            }
          </button>
        }
      </div>
    </nav>
  `,
  styles: `
    :host {
      display: contents;
    }
    .rail {
      flex-shrink: 0;
      width: 56px;
      height: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalM);
      padding: var(--spacingVerticalM) var(--spacingHorizontalS);
      background-color: var(--colorNeutralBackground3);
      border-right: var(--strokeWidthThin) solid var(--colorNeutralStroke2);
      transition: width var(--durationNormal) var(--curveDecelerateMid);
      overflow: hidden;
      user-select: none;
    }
    .rail.open {
      width: 200px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--spacingHorizontalS);
      min-height: 36px;
    }
    .open .header {
      justify-content: space-between;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: var(--spacingHorizontalS);
      min-width: 0;
      padding-left: var(--spacingHorizontalXS);
    }
    .brand-badge {
      width: 24px;
      height: 24px;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: var(--borderRadiusMedium);
      background-color: var(--colorBrandBackground);
      color: var(--colorNeutralForegroundOnBrand);
    }
    .brand-title,
    .nav-label {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .toggle {
      min-width: 36px;
      width: 36px;
      height: 36px;
      flex-shrink: 0;
    }
    .menu {
      display: flex;
      flex-direction: column;
      gap: var(--spacingVerticalXS);
    }
    .nav-button {
      position: relative;
      width: 100%;
      min-width: 0;
      height: 38px;
      justify-content: center;
      gap: var(--spacingHorizontalS);
      padding: var(--spacingVerticalXS) 0;
      font-weight: var(--fontWeightRegular);
    }
    .open .nav-button {
      justify-content: flex-start;
      padding: var(--spacingVerticalXS) var(--spacingHorizontalS);
    }
    .nav-button.active {
      background-color: var(--colorNeutralBackground1);
      color: var(--colorBrandForeground1);
      box-shadow: var(--shadow2);
    }
    .nav-button.active::before {
      content: '';
      position: absolute;
      left: 0;
      top: var(--spacingVerticalS);
      bottom: var(--spacingVerticalS);
      width: 3px;
      border-radius: var(--borderRadiusCircular);
      background-color: var(--colorBrandForeground1);
    }
  `
})
export class AppNavigationComponent {
  readonly selectedView = input.required<AppView>()
  readonly isOpen = input.required<boolean>()
  readonly viewChange = output<AppView>()
  readonly toggleOpen = output<void>()
  protected readonly items = MENU_ITEMS
}

import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core'
import { webDarkTheme, webLightTheme } from '@neko3cs/ngx-fluentui-angular/theme'

/** OS の配色に追従する Fluent テーマ。 */
@Injectable({ providedIn: 'root' })
export class ColorSchemeService {
  private readonly isDark = signal(false)
  readonly theme = computed(() => (this.isDark() ? webDarkTheme : webLightTheme))

  constructor() {
    if (typeof window.matchMedia !== 'function') return

    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (event: MediaQueryListEvent): void => this.isDark.set(event.matches)
    this.isDark.set(query.matches)
    query.addEventListener('change', handleChange)
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', handleChange))
  }
}

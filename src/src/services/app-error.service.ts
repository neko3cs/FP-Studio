import { type ErrorHandler, Injectable, inject, signal, type OnDestroy } from '@angular/core'

import { normalizeError } from '../rendererErrorUtils'

/** 画面を続けられないエラーを保持し、復旧画面の表示に使う。 */
@Injectable({ providedIn: 'root' })
export class AppErrorService implements OnDestroy {
  private readonly error = signal<Error | null>(null)
  readonly fatalError = this.error.asReadonly()

  private readonly handleRejection = (event: PromiseRejectionEvent): void => {
    this.report(event.reason)
  }

  // リソース読込の失敗や ResizeObserver の警告は error を持たないので、画面は維持する。
  private readonly handleError = (event: ErrorEvent): void => {
    if (event.error) this.report(event.error)
  }

  report(error: unknown): void {
    const normalized = normalizeError(error)
    console.error('Renderer crashed.', normalized)
    // 描画や effect の途中で更新しても再描画は予約されないため、抜けてから更新する。
    queueMicrotask(() => this.error.set(normalized))
  }

  listenToWindow(): void {
    window.addEventListener('unhandledrejection', this.handleRejection)
    window.addEventListener('error', this.handleError)
  }

  ngOnDestroy(): void {
    window.removeEventListener('unhandledrejection', this.handleRejection)
    window.removeEventListener('error', this.handleError)
  }
}

@Injectable()
export class AppErrorHandler implements ErrorHandler {
  private readonly errors = inject(AppErrorService)

  handleError(error: unknown): void {
    this.errors.report(error)
  }
}

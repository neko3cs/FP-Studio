import { Injectable, signal } from '@angular/core'
import { normalizeError, reloadRenderer } from './rendererErrorUtils'

@Injectable({ providedIn: 'root' })
export class Errors {
  readonly message = signal<string | null>(null)
  readonly reload = reloadRenderer

  handleError(error: unknown): void {
    this.message.set(normalizeError(error).message)
  }
}

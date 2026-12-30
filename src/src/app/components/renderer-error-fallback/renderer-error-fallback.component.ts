import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { FuiButton } from '@neko3cs/ngx-fluentui-angular/button'

import { reloadRenderer } from '../../../rendererErrorUtils'

@Component({
  selector: 'app-renderer-error-fallback',
  imports: [FuiButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './renderer-error-fallback.component.html',
  styleUrl: './renderer-error-fallback.component.scss'
})
export class RendererErrorFallbackComponent {
  readonly error = input.required<Error>()
  protected readonly reload = reloadRenderer
}

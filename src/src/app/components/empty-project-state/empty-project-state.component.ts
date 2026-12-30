import { ChangeDetectionStrategy, Component } from '@angular/core'
import { FuiText } from '@neko3cs/ngx-fluentui-angular/text'

@Component({
  selector: 'app-empty-project-state',
  imports: [FuiText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './empty-project-state.component.html',
  styleUrl: './empty-project-state.component.scss'
})
export class EmptyProjectStateComponent {}

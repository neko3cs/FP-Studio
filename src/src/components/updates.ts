import { Component, inject } from '@angular/core'
import { Studio } from '../studio'
import { MatButtonModule } from '@angular/material/button'
import { MatProgressBarModule } from '@angular/material/progress-bar'

@Component({
  selector: 'app-updates',
  imports: [MatButtonModule, MatProgressBarModule],
  templateUrl: './updates.html'
})
export class Updates {
  readonly app = inject(Studio)
}

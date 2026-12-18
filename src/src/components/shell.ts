import { Component, inject, signal } from '@angular/core'
import { Studio } from '../studio'
import { Errors } from '../errors'
import { Projects } from './projects'
import { Settings } from './settings'
import { Updates } from './updates'
import { Measurement } from './measurement'
@Component({
  selector: 'app-root',
  imports: [Projects, Settings, Updates, Measurement],
  templateUrl: './shell.html'
})
export class Shell {
  readonly app = inject(Studio)
  readonly errors = inject(Errors)
  readonly expanded = signal(false)
  readonly settings = signal(false)
}

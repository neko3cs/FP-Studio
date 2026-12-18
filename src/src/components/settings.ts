import { Component, inject, computed } from '@angular/core'
import { Studio } from '../studio'
import { MatButtonModule } from '@angular/material/button'
import { MatInputModule } from '@angular/material/input'
import { MatFormFieldModule } from '@angular/material/form-field'
import {
  FUNCTION_TYPES,
  COMPLEXITY_LEVELS,
  resolveDifficultyRules,
  resolveWeightTable
} from '../domain/fp'
@Component({
  selector: 'app-settings',
  imports: [MatButtonModule, MatInputModule, MatFormFieldModule],
  templateUrl: './settings.html'
})
export class Settings {
  readonly app = inject(Studio)
  readonly form = this.app.defaults
  readonly types = FUNCTION_TYPES
  readonly levels = COMPLEXITY_LEVELS
  readonly rules = computed(() => resolveDifficultyRules(this.app.settings().difficultyRules))
  readonly weights = computed(() => resolveWeightTable(this.app.settings().weightTable))
}

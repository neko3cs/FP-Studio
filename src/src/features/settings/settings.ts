import { Component, computed, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import {
  COMPLEXITY_LEVELS,
  FUNCTION_TYPES,
  resolveDifficultyRules,
  resolveWeightTable
} from '../../domain/fp'
import { Studio } from '../../studio'

@Component({
  selector: 'app-settings',
  imports: [MatButtonModule, MatInputModule, MatFormFieldModule],
  template: `
    <h1>設定</h1>
    <section>
      <h2>デフォルト生産性</h2>
      <p>以後に新規作成するプロジェクトに適用します。既存のプロジェクトは変わりません。</p>
      <div class="row">
        <mat-form-field subscriptSizing="dynamic">
          <mat-label>生産性（人日 / FP）</mat-label>
          <input
            matInput
            [disabled]="app.busy()"
            #v
            type="number"
            step="0.01"
            data-testid="default-productivity-input"
            [value]="form.value()"
            (input)="form.value.set(v.value)"
          />
        </mat-form-field>
        <button
          matButton="filled"
          data-testid="default-productivity-save-button"
          [disabled]="!form.canSubmit() || app.busy()"
          (click)="app.saveDefault()"
        >
          値を更新
        </button>
      </div>
    </section>
    <section>
      <h2>難易度ルール <small>IFPUG ・ 読み取り専用</small></h2>
      <table>
        <thead>
          <tr>
            <th>機能種別</th>
            <th>DET 境界 1</th>
            <th>DET 境界 2</th>
            <th>参照数境界 1</th>
            <th>参照数境界 2</th>
          </tr>
        </thead>
        <tbody>
          @for (r of rules(); track r.functionType) {
            <tr>
              <th>{{ r.functionType }}</th>
              <td>{{ r.det[0] }}</td>
              <td>{{ r.det[1] }}</td>
              <td>{{ r.reference[0] }}</td>
              <td>{{ r.reference[1] }}</td>
            </tr>
          }
        </tbody>
      </table>
    </section>
    <section>
      <h2>重み <small>IFPUG ・ 読み取り専用</small></h2>
      <table>
        <thead>
          <tr>
            <th>機能種別</th>
            @for (l of levels; track l) {
              <th>{{ l }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (t of types; track t) {
            <tr>
              <th>{{ t }}</th>
              @for (l of levels; track l) {
                <td>{{ weights()[t][l] }}</td>
              }
            </tr>
          }
        </tbody>
      </table>
    </section>
  `
})
export class Settings {
  readonly app = inject(Studio)
  readonly form = this.app.defaults
  readonly types = FUNCTION_TYPES
  readonly levels = COMPLEXITY_LEVELS
  readonly rules = computed(() => resolveDifficultyRules(this.app.settings().difficultyRules))
  readonly weights = computed(() => resolveWeightTable(this.app.settings().weightTable))
}

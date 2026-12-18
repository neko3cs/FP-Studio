import { Component, EventEmitter, inject, Input, Output } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatDialog } from '@angular/material/dialog'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { FUNCTION_TYPES } from '../../domain/fp'
import type { EntryForm } from './entry-form'
import { FunctionHelpDialog, type FunctionHelpTopic } from './function-help-dialog'

@Component({
  selector: 'app-function-entry-form',
  host: { style: 'display: contents' },
  imports: [MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <section>
      <header>
        <h2>
          <button
            class="disclosure"
            data-testid="function-form-accordion-button"
            [disabled]="busy || !!form.editing()"
            [attr.aria-expanded]="expanded"
            (click)="toggleExpanded()"
          >
            {{ form.editing() ? projectName + ' の機能を編集' : '機能を追加' }}
            {{ expanded ? '−' : '＋' }}
          </button>
        </h2>
        <output data-testid="function-preview">
          @if (form.preview(); as preview) {
            {{ preview.difficulty }} / {{ preview.functionPoints }} FP
          } @else {
            入力待ち
          }
        </output>
      </header>
      @if (expanded) {
        <div class="fields">
          <mat-form-field>
            <mat-label>機能名</mat-label>
            <input
              matInput
              [disabled]="busy"
              #name
              data-testid="function-name-input"
              placeholder="例：顧客登録"
              [value]="form.name()"
              (input)="form.name.set(name.value)"
            />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Function Type</mat-label>
            <select
              matNativeControl
              [disabled]="busy"
              #type
              data-testid="function-type-select"
              [value]="form.type()"
              (change)="changeType(type.value)"
            >
              @for (t of types; track t) {
                <option [value]="t" [selected]="t === form.type()">{{ t }}</option>
              }
            </select>
            <button
              matIconButton
              matSuffix
              aria-label="Function Type の説明"
              data-testid="function-help-button-functionType"
              (click)="showHelp('Function Type')"
            >
              ?
            </button>
          </mat-form-field>
          <mat-form-field>
            <mat-label>DET</mat-label>
            <input
              matInput
              [disabled]="busy"
              type="number"
              min="1"
              #det
              data-testid="det-input"
              [value]="form.det()"
              (input)="form.det.set(det.value)"
            />
            <button
              matIconButton
              matSuffix
              aria-label="DET の説明"
              data-testid="function-help-button-det"
              (click)="showHelp('DET')"
            >
              ?
            </button>
          </mat-form-field>
          <mat-form-field>
            <mat-label>{{ form.label() }}</mat-label>
            <input
              matInput
              [disabled]="busy"
              type="number"
              min="0"
              #ref
              data-testid="reference-count-input"
              [value]="form.reference()"
              (input)="form.reference.set(ref.value)"
            />
            <button
              matIconButton
              matSuffix
              aria-label="FTR/RET の説明"
              data-testid="function-help-button-referenceCount"
              (click)="showHelp('FTR/RET')"
            >
              ?
            </button>
          </mat-form-field>
        </div>
        <div class="row">
          <mat-form-field class="grow" subscriptSizing="dynamic">
            <mat-label>備考</mat-label>
            <textarea
              matInput
              [disabled]="busy"
              rows="1"
              #memo
              data-testid="function-note-input"
              [value]="form.note()"
              (input)="form.note.set(memo.value)"
            ></textarea>
          </mat-form-field>
          @if (form.editing()) {
            <button matButton [disabled]="busy" (click)="form.reset()">編集をキャンセル</button>
          }
          <button
            matButton="filled"
            data-testid="add-function-button"
            [disabled]="busy || !form.canSubmit()"
            (click)="save.emit()"
          >
            {{ form.editing() ? '変更を保存' : '機能を追加' }}
          </button>
        </div>
      }
    </section>
  `
})
export class FunctionEntryForm {
  @Input({ required: true }) projectName!: string
  @Input({ required: true }) form!: EntryForm
  @Input() busy = false
  @Input() expanded = true
  @Output() readonly expandedChange = new EventEmitter<boolean>()
  @Output() readonly save = new EventEmitter<void>()
  readonly types = FUNCTION_TYPES
  private readonly dialog = inject(MatDialog)

  toggleExpanded(): void {
    this.expanded = !this.expanded
    this.expandedChange.emit(this.expanded)
  }

  showHelp(topic: FunctionHelpTopic): void {
    this.dialog.open(FunctionHelpDialog, { data: topic, width: '540px' })
  }

  changeType(value: string): void {
    const type = this.types.find((t) => t === value)
    if (type) this.form.type.set(type)
  }
}

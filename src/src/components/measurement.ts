import { Component, inject, signal, type TemplateRef } from '@angular/core'
import { Studio } from '../studio'
import { MatButtonModule } from '@angular/material/button'
import { MatInputModule } from '@angular/material/input'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatDialogModule } from '@angular/material/dialog'
import { MatDialog } from '@angular/material/dialog'
import { FUNCTION_TYPES } from '../domain/fp'
@Component({
  selector: 'app-measurement',
  imports: [MatButtonModule, MatInputModule, MatFormFieldModule, MatDialogModule],
  templateUrl: './measurement.html'
})
export class Measurement {
  readonly app = inject(Studio)
  readonly f = this.app.entry
  readonly types = FUNCTION_TYPES
  readonly expanded = signal(true)
  readonly rates = signal(false)
  readonly dialog = inject(MatDialog)
  readonly help = signal('')
  readonly note = signal('')
  show(template: TemplateRef<unknown>, key: string): void {
    this.help.set(key)
    this.dialog.open(template, { width: '540px' })
  }
  changeType(value: string): void {
    const type = this.types.find((t) => t === value)
    if (type) this.f.type.set(type)
  }
}

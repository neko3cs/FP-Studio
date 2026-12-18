import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field'
import {
  type ApplicationConfig,
  ErrorHandler,
  provideBrowserGlobalErrorListeners
} from '@angular/core'
import { Errors } from './errors'

export const appConfig: ApplicationConfig = {
  providers: [
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: { appearance: 'outline', floatLabel: 'always' }
    },
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useExisting: Errors }
  ]
}

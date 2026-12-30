import {
  type ApplicationConfig,
  ErrorHandler,
  inject,
  provideAppInitializer,
  provideZonelessChangeDetection
} from '@angular/core'
import { provideFluentTheme, webLightTheme } from '@neko3cs/ngx-fluentui-angular/theme'

import { AppErrorHandler, AppErrorService } from '../services/app-error.service'

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideFluentTheme(webLightTheme),
    { provide: ErrorHandler, useClass: AppErrorHandler },
    provideAppInitializer(() => inject(AppErrorService).listenToWindow())
  ]
}

import { bootstrapApplication } from '@angular/platform-browser'
import { appConfig } from './app.config'
import { Shell } from './components/shell'

void bootstrapApplication(Shell, appConfig).catch((error) => {
  console.error(error)
  const root = document.querySelector('app-root')
  if (root) root.textContent = '画面の起動に失敗しました。アプリを再起動してください。'
})

import { bootstrapApplication } from '@angular/platform-browser'
import { Shell } from './components/shell'
import { appConfig } from './app.config'
void bootstrapApplication(Shell, appConfig).catch((error) => {
  console.error(error)
  const root = document.querySelector('app-root')
  if (root) root.textContent = '画面の起動に失敗しました。アプリを再起動してください。'
})

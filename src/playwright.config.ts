import { defineConfig } from '@playwright/test'

// Angular の画面を Angular CLI の開発サーバーで開き、Rust 側は IPC モックに置き換える。
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    // インストール済みのブラウザーを使う場合は PLAYWRIGHT_CHANNEL=chrome を指定する。
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'pnpm run dev:web',
    url: 'http://localhost:5173',
    reuseExistingServer: false
  }
})

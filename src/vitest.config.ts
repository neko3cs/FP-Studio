import angular from '@analogjs/vite-plugin-angular'
import { defineConfig } from 'vitest/config'

const setupFiles = ['./src/test/setup.ts']

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'jsdom',
          setupFiles,
          include: [
            'src/domain/**/*.test.ts',
            'src/forms/**/*.test.ts',
            'src/*.test.ts',
            'scripts/**/*.test.ts'
          ]
        }
      },
      {
        // テンプレートのコンパイルはコンポーネントを扱うこのプロジェクトだけで行う。
        plugins: [angular({ tsconfig: './tsconfig.spec.json' })],
        test: {
          name: 'integration',
          environment: 'jsdom',
          setupFiles,
          include: ['src/{app,commands,services}/**/*.test.ts']
        }
      }
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
      include: [
        'src/domain/fp.ts',
        'src/commands/*.ts',
        'src/services/*.ts',
        'src/forms/*.ts',
        'src/rendererErrorUtils.ts',
        'src/app/components/function-entry-form/function-entry-form.component.ts',
        'src/app/components/project-summary-cards/project-summary-cards.component.ts',
        'src/app/components/settings-panel/settings-panel.component.ts',
        'src/app/components/update-status-card/update-status-card.component.ts',
        'src/app/components/renderer-error-fallback/renderer-error-fallback.component.ts'
      ],
      exclude: ['src/**/*.test.ts', 'src/**/*.d.ts'],
      thresholds: {
        branches: 80
      }
    }
  }
})

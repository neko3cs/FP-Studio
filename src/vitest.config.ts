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
          include: ['src/domain/**/*.test.ts', 'src/*.test.ts', 'scripts/**/*.test.ts']
        }
      },
      {
        test: {
          name: 'integration',
          environment: 'jsdom',
          setupFiles,
          include: ['src/commands/**/*.test.ts', 'src/components/**/*.test.ts']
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
        'src/rendererErrorUtils.ts',
        'src/forms.ts',
        'src/studio.ts',
        'src/components/*.ts',
        'src/errors.ts'
      ],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.d.ts'],
      thresholds: {
        branches: 80
      }
    }
  }
})

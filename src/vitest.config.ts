import { defineConfig } from 'vitest/config'

const setupFiles = ['./src/test/setup.ts']
const featureFormTests = [
  'src/features/projects/project-form.test.ts',
  'src/features/measurement/entry-form.test.ts'
]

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
            'src/errors.test.ts',
            'src/productivity-form.test.ts',
            'src/studio.test.ts',
            ...featureFormTests,
            'scripts/**/*.test.ts'
          ]
        }
      },
      {
        test: {
          name: 'integration',
          environment: 'jsdom',
          setupFiles,
          include: ['src/commands/**/*.test.ts', 'src/shell.test.ts', 'src/features/**/*.test.ts'],
          exclude: featureFormTests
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
        'src/productivity-form.ts',
        'src/studio.ts',
        'src/shell.ts',
        'src/features/**/*.ts',
        'src/errors.ts'
      ],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.d.ts'],
      thresholds: {
        branches: 80
      }
    }
  }
})

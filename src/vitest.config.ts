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
            'src/hooks/**/*.test.ts',
            'src/RendererErrorBoundary.test.ts',
            'scripts/**/*.test.ts'
          ]
        }
      },
      {
        test: {
          name: 'integration',
          environment: 'jsdom',
          setupFiles,
          include: ['src/commands/**/*.test.ts', 'src/components/**/*.test.tsx']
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
        'src/RendererErrorBoundary.tsx',
        'src/rendererErrorUtils.ts',
        'src/components/FunctionEntryForm.tsx',
        'src/components/ProjectSummaryCards.tsx',
        'src/components/SettingsPanel.tsx',
        'src/components/UpdateStatusCard.tsx',
        'src/hooks/useFpStudioApp.ts',
        'src/hooks/useFunctionEntryForm.ts',
        'src/hooks/useProjectForm.ts',
        'src/hooks/useProjectProductivityForm.ts'
      ],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.d.ts'],
      thresholds: {
        branches: 80
      }
    }
  }
})

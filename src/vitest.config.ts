import { resolve } from 'path'

import { defineConfig } from 'vitest/config'

const setupFile = resolve('src/test/setup.ts')

const sharedResolve = {
  alias: {
    '@renderer': resolve('src/renderer/src'),
    '@shared': resolve('src/shared')
  }
}

export default defineConfig({
  resolve: sharedResolve,
  test: {
    projects: [
      {
        resolve: sharedResolve,
        test: {
          name: 'unit',
          environment: 'jsdom',
          setupFiles: [setupFile],
          include: [
            'src/shared/**/*.test.ts',
            'src/main/app-paths.test.ts',
            'src/main/cli/commands.test.ts',
            'src/main/update-manager.test.ts',
            'src/main/repositories/settings-parsing.test.ts',
            'src/renderer/src/hooks/**/*.test.ts',
            'src/renderer/src/RendererErrorBoundary.test.ts'
          ]
        }
      },
      {
        resolve: sharedResolve,
        test: {
          name: 'integration',
          environment: 'jsdom',
          setupFiles: [setupFile],
          include: [
            'src/main/services/**/*.test.ts',
            'src/main/ipc/**/*.test.ts',
            'src/main/export/**/*.test.ts',
            'src/renderer/src/components/**/*.test.tsx'
          ]
        }
      }
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
      include: [
        'src/shared/fp.ts',
        'src/shared/ipc.ts',
        'src/main/app-paths.ts',
        'src/main/cli/commands.ts',
        'src/main/update-manager.ts',
        'src/main/export/project-excel.ts',
        'src/main/ipc/handlers.ts',
        'src/main/ipc/register-handlers.ts',
        'src/main/repositories/settings-parsing.ts',
        'src/main/services/studio-service.ts',
        'src/renderer/src/RendererErrorBoundary.tsx',
        'src/renderer/src/rendererErrorUtils.ts',
        'src/renderer/src/components/FunctionEntryForm.tsx',
        'src/renderer/src/components/ProjectSummaryCards.tsx',
        'src/renderer/src/components/SettingsPanel.tsx',
        'src/renderer/src/components/UpdateStatusCard.tsx',
        'src/renderer/src/hooks/useFpStudioApp.ts',
        'src/renderer/src/hooks/useFunctionEntryForm.ts',
        'src/renderer/src/hooks/useProjectForm.ts',
        'src/renderer/src/hooks/useProjectProductivityForm.ts'
      ],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.d.ts'],
      thresholds: {
        branches: 80
      }
    }
  }
})

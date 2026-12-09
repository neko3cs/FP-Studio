import { DEFAULT_STUDIO_SETTINGS } from '@shared/fp'

import type { DatabaseContext } from './client'

import { ensureDatabaseSchema } from './migration'

export function bootstrapDatabase(databaseContext: DatabaseContext, appDirectory: string): void {
  ensureDatabaseSchema(databaseContext.native, appDirectory)

  const now = new Date().toISOString()
  databaseContext.native
    .prepare(
      `INSERT INTO settings (key, value, updated_at)
       VALUES (@key, @value, @updatedAt)
       ON CONFLICT(key) DO NOTHING`
    )
    .run({
      key: 'defaultProductivity',
      value: String(DEFAULT_STUDIO_SETTINGS.defaultProductivity),
      updatedAt: now
    })
}

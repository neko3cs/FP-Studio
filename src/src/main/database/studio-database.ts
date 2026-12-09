import { ensureStudioAppDirectory, getDatabaseFilePath } from '../app-paths'
import { createStudioRepository } from '../repositories/studio-repository'
import { createStudioService, type StudioService } from '../services/studio-service'
import { bootstrapDatabase } from './bootstrap'
import { createDatabaseContext } from './client'

export interface StudioDatabase {
  service: StudioService
  read: <T>(operation: () => T) => T
  write: <T>(operation: () => T) => T
  dataVersion: () => number
  close: () => void
}

export function openStudioDatabase(appDataPath: string): StudioDatabase {
  const directory = ensureStudioAppDirectory(appDataPath)
  const context = createDatabaseContext(getDatabaseFilePath(appDataPath))
  const { native } = context
  try {
    bootstrapDatabase(context, directory)
    const repository = createStudioRepository(context)
    return {
      service: createStudioService(repository),
      read: (operation) => native.transaction(operation)(),
      write: (operation) => native.transaction(operation).immediate(),
      dataVersion: () => native.pragma('data_version', { simple: true }) as number,
      close: repository.close
    }
  } catch (error) {
    native.close()
    throw error
  }
}

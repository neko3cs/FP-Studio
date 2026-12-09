import { mkdirSync } from 'fs'
import { isAbsolute, join } from 'path'

export const STUDIO_APP_DIRECTORY_NAME = 'FP Studio'
export const STUDIO_DATABASE_FILE_NAME = 'FP Studio.db'

export function resolveStudioAppDataPath(defaultPath: string): string {
  const configured = process.env.FP_STUDIO_APP_DATA_PATH
  if (!configured) return defaultPath
  if (!isAbsolute(configured))
    throw new Error('FP_STUDIO_APP_DATA_PATH は絶対パスで指定してください。')
  return configured
}

export function getStudioAppDirectory(appDataPath: string): string {
  return join(appDataPath, STUDIO_APP_DIRECTORY_NAME)
}

export function ensureStudioAppDirectory(appDataPath: string): string {
  const directory = getStudioAppDirectory(appDataPath)
  mkdirSync(directory, { recursive: true })
  return directory
}

export function getDatabaseFilePath(appDataPath: string): string {
  return join(ensureStudioAppDirectory(appDataPath), STUDIO_DATABASE_FILE_NAME)
}

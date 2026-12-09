import { homedir } from 'node:os'
import { join } from 'node:path'

import { resolveStudioAppDataPath } from '../app-paths'
import { openStudioDatabase } from '../database/studio-database'
import { parseCommand } from './commands'

function defaultAppDataPath(): string {
  switch (process.platform) {
    case 'win32':
      return process.env.APPDATA || join(homedir(), 'AppData', 'Roaming')
    case 'darwin':
      return join(homedir(), 'Library', 'Application Support')
    default:
      return process.env.XDG_CONFIG_HOME || join(homedir(), '.config')
  }
}

function reportError(error: unknown, code: number): void {
  process.stderr.write(
    JSON.stringify({ error: error instanceof Error ? error.message : String(error) }) + '\n'
  )
  process.exitCode = code
}

async function main(): Promise<void> {
  let command: ReturnType<typeof parseCommand>
  try {
    command = parseCommand(process.argv.slice(2))
  } catch (error) {
    reportError(error, 2)
    return
  }
  if (typeof command === 'string') {
    process.stdout.write(command + '\n')
    return
  }

  try {
    const studio = openStudioDatabase(resolveStudioAppDataPath(defaultAppDataPath()))
    try {
      const run = (): ReturnType<typeof command.run> => command.run(studio.service)
      const result = command.writes ? studio.write(run) : studio.read(run)
      const payload = typeof result === 'function' ? await result() : result
      process.stdout.write(JSON.stringify(payload ?? { ok: true }) + '\n')
    } finally {
      studio.close()
    }
  } catch (error) {
    reportError(error, 1)
  }
}

void main()

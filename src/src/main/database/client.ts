import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'

import * as schema from './schema'

export interface DatabaseContext {
  native: Database.Database
  db: BetterSQLite3Database<typeof schema>
}

function enableWal(native: Database.Database): void {
  const deadline = performance.now() + 5000
  const retryDelay = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT))
  for (;;) {
    try {
      native.pragma('journal_mode = WAL')
      return
    } catch (error) {
      const remaining = deadline - performance.now()
      if (
        !(error instanceof Database.SqliteError) ||
        error.code !== 'SQLITE_BUSY' ||
        remaining <= 0
      ) {
        throw error
      }
      // Two fresh connections can collide while SQLite upgrades to WAL and return BUSY immediately.
      Atomics.wait(retryDelay, 0, 0, Math.min(25, remaining))
    }
  }
}

export function createDatabaseContext(databaseFilePath: string): DatabaseContext {
  const native = new Database(databaseFilePath)
  try {
    enableWal(native)
    native.pragma('foreign_keys = ON')
  } catch (error) {
    native.close()
    throw error
  }

  return {
    native,
    db: drizzle(native, { schema })
  }
}

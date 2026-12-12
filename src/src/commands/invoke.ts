import { invoke, type InvokeArgs } from '@tauri-apps/api/core'

/** Rust コマンドは失敗を文字列で返すため、画面側で扱えるよう `Error` にそろえる。 */
export async function invokeCommand<T>(command: string, args?: InvokeArgs): Promise<T> {
  try {
    return await invoke<T>(command, args)
  } catch (error) {
    throw typeof error === 'string' ? new Error(error) : error
  }
}

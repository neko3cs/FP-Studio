import type { UnlistenFn } from '@tauri-apps/api/event'
import { Observable, type Subscriber } from 'rxjs'

/** Tauri のイベント購読を Observable にする。購読を解除すると unlisten する。 */
export function fromTauriListener<T>(
  register: (subscriber: Subscriber<T>) => Promise<UnlistenFn>
): Observable<T> {
  return new Observable<T>((subscriber) => {
    const subscription = register(subscriber)
    subscription.catch((error: unknown) => subscriber.error(error))

    return () => {
      // 登録に失敗した場合は上で通知済みで、解除するものもない。
      void subscription.then(
        (unlisten) => unlisten(),
        () => undefined
      )
    }
  })
}

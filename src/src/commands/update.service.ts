import { Injectable } from '@angular/core'
import { listen } from '@tauri-apps/api/event'
import type { Observable } from 'rxjs'

import { fromTauriListener } from './from-tauri-listener'
import { invokeCommand } from './invoke'
import type { UpdateState } from './update'

@Injectable({ providedIn: 'root' })
export class UpdateCommandsService {
  getUpdateState(): Promise<UpdateState> {
    return invokeCommand('get_update_state')
  }

  checkForUpdates(): Promise<void> {
    return invokeCommand('check_for_updates')
  }

  installUpdate(): Promise<void> {
    return invokeCommand('install_update')
  }

  openReleasePage(): Promise<void> {
    return invokeCommand('open_release_page')
  }

  /** 現在の状態と、その後の変化を流す。 */
  state(): Observable<UpdateState> {
    return fromTauriListener<UpdateState>(async (subscriber) => {
      const unlisten = await listen<UpdateState>('studio:update-state-changed', (event) =>
        subscriber.next(event.payload)
      )
      // 取得と購読開始の間の変化を取りこぼさないよう、購読を始めてから現在の状態を取得する
      void this.getUpdateState().then(
        (state) => subscriber.next(state),
        (error: unknown) => subscriber.error(error)
      )
      return unlisten
    })
  }
}

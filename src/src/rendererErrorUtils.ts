export function normalizeError(error: unknown): Error {
  if (error instanceof Error) {
    return error
  }

  if (typeof error === 'string' && error.length > 0) {
    return new Error(error)
  }

  return new Error('予期しないエラーが発生しました。')
}

export function reloadRenderer(): void {
  window.location.reload()
}

/** Angular は起動時に <app-root> の中身を消す。途中で失敗して空のままなら、案内を表示する。 */
export function showStartupFailure(): void {
  const root = document.querySelector('app-root')
  if (!root || root.hasChildNodes()) return

  root.innerHTML = `
    <div role="alert" style="padding: 24px">
      <h1 style="margin-top: 0; font-size: 1.5rem">FP Studio を起動できませんでした。</h1>
      <p>アプリを終了して、もう一度起動してください。</p>
    </div>
  `
}

import type { ComponentFixture } from '@angular/core/testing'

export function byTestId<T extends HTMLElement = HTMLElement>(testId: string): T | null {
  // ダイアログの中身は fixture の外に描画されるため、document から探す。
  return document.querySelector<T>(`[data-testid="${testId}"]`)
}

export function buttonByText(
  fixture: ComponentFixture<unknown>,
  text: string
): HTMLButtonElement | undefined {
  const root = fixture.nativeElement as HTMLElement
  return [...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === text)
}

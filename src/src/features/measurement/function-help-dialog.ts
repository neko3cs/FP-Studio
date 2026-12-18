import { Component, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog'

export type FunctionHelpTopic = 'Function Type' | 'DET' | 'FTR/RET'

@Component({
  selector: 'app-function-help-dialog',
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <div data-testid="function-help-dialog">
      <h2 mat-dialog-title data-testid="function-help-dialog-title">{{ topic }} とは？</h2>
      <mat-dialog-content data-testid="function-help-dialog-description">
        @switch (topic) {
          @case ('Function Type') {
            <p>
              EI（外部入力）は登録や更新、EO（外部出力）は集計結果の出力、EQ（外部照会）は検索や参照を指します。
            </p>
            <p>
              ILF（内部論理ファイル）はアプリ内で管理するデータ、EIF（外部インターフェースファイル）は他のアプリが管理し、このアプリから参照するデータです。
            </p>
          }
          @case ('DET') {
            利用者が識別できるデータ項目の数です。顧客登録で氏名、住所、電話番号を入力する場合は 3
            項目です。
          }
          @default {
            FTR は EI・EO・EQ が読み書きするファイルの数です。RET は ILF・EIF
            内のレコードのまとまりの数で、注文ヘッダと明細なら 2 です。
          }
        }
      </mat-dialog-content>
      <mat-dialog-actions>
        <button matButton mat-dialog-close data-testid="function-help-dialog-close">閉じる</button>
      </mat-dialog-actions>
    </div>
  `
})
export class FunctionHelpDialog {
  readonly topic = inject<FunctionHelpTopic>(MAT_DIALOG_DATA)
}

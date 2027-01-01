# 引き継ぎメモ（expiry-memo）

食品パッケージを撮影して賞味期限を管理する PWA のたたき台。まず自分用、将来は収益化も視野。

## 現状（2027-01-01）

- `index.html` 1ファイル完結。ビルド不要。GitHub Pages で配信
  - URL: https://piropon0216.github.io/expiry-memo/
- 写真（最大3枚）→ Foundry の画像対応モデルが 商品名 / 期限日 / 賞味・消費 / 保管場所 / 分類 / タグ / メーカー / 内容量 を JSON で返す → 確認画面で修正して保存
  - 写真から読めない項目は空のまま（推測で埋めない）。受け取りは `cleanResult` で決まった形だけに絞る
  - バーコードは期限が分からないので入力欄と読み取りから外した。登録済みの値（`code`）は消さずに残る
- 一覧: 小さな写真、商品名・タグ・メーカーの文字検索、保管場所とタグでの絞り込み。写真をタップで大きく表示
- 「食べた」「捨てた」は消さずに履歴へ移す。直後の「元に戻す」と、分析画面の履歴の「戻す」で一覧に戻せる。登録ミスは編集画面から削除
- 分析: 分類ごとの登録数、期限切れになりやすい分類、よく買う品、履歴。割合は10件（`MIN_RATE`）以上のときだけ出す
- データは端末内 IndexedDB のみ（サーバー保存なし）。JSON 書き出しあり（現在の品と履歴。写真は容量が大きいので含めない）
- 認証は Entra ID（MSAL.js、SPA、リダイレクト方式）。**APIキーは使わない**
  - スコープ: `https://ai.azure.com/.default`
  - 呼び先: `{endpoint}/openai/v1/responses`（Responses API、model にデプロイ名）
  - テナントID・クライアントID・エンドポイント・デプロイ名はアプリの設定画面で入力し localStorage に保存（コードには書かない）
- 設定の受け渡し: 設定画面の「別の端末に設定を渡す」で、4つの値を `#setup=1&…` に入れたリンクとQRを作る
  - `#` 以降はサーバーに送られない。受け取った側は読んだらすぐURLから消し、形（GUID、Azure のホスト、https）を確かめ、値を見せて、押されたときだけ保存する。別の設定があれば上書きを聞く
  - リンクにサインイン情報や食品データは入れない。項目を足すときは `SETTINGS` に検査とセットで足す
  - QR はページ内で描く（jsDelivr の qrcode-generator 1.4.4 を使用。値は外に送らない）
- 品が登録されたら `navigator.storage.persist()` を呼び、ブラウザに自動で消されにくくする。結果は設定画面に出る

## データの形（IndexedDB `expiry`、version 2）

| store | 中身 |
|---|---|
| `items` | 今ある品。`id, name, date, type, place, category, tags[], maker, amount, added, updated`（古い品は `code` を持つことがある） |
| `photos` | `id`（品と同じ）、`thumb`（216px 四方）、`shots[]`（長辺1024px、最大3枚。先頭が一覧に出る）。どちらも JPEG の Blob |
| `history` | 食べた・捨てた品。`items` の中身に `status`（`eaten` / `tossed`）と `closed`（日時）を足したもの。写真は `photos` に残る |

- version 1 → 2 は `photos` と `history` を足すだけで、`items` には触らない
- 一度 version 2 で開いた端末では、version 1 のコードに戻すと DB を開けない。戻すときは version 2 のまま直す
- 形を変えるときは version を上げ、`onupgradeneeded` に差分だけを足す

## 確認済みと未検証

1. **CORS**: 確認済み（2027-01-01、Android の Chrome）。ブラウザから Foundry を直接呼べるので、中継は不要
2. アプリ登録の委任 API 権限: 「Azure Machine Learning Services」の追加が必要だった
3. 実物パッケージでの期限印字の読み取り精度（ドット印字、`27.03.15` 形式、年月のみ表示）: 未検証
4. 分類・タグ・メーカー・内容量の読み取り精度: 未検証（動作確認は模擬の応答）

## 人間（オーナー）の操作が必要なもの

- Entra アプリ登録（SPA、リダイレクトURI は上記 URL と完全一致）
- Foundry リソースの IAM で自分に「Azure AI User」を付与
- 初回サインインと同意

## テスト

`cd test && npm install && npm test`。`index.html` の実コードをそのまま動かし、カメラ、サインイン、Foundry の応答だけを模擬する。直した不具合は、ここに再現する確認を足してから直す

## 守るルール

- キー、パスワード、接続文字列をこのリポジトリにコミットしない（Public リポジトリ）
- LLM の出力を画面に出すときは `textContent` を使う（`innerHTML` に入れない）
- ユーザーデータをサーバーに置く変更（共有機能など）は、オーナーに確認してから

## 次の候補タスク

- JSON 取り込み（書き出しの逆。ホスティング移行時のデータ移送用。写真の移し方も決める）
- 履歴が増えたときの古い写真の整理
- Private 化 + Azure Static Web Apps（Free）への移行（専用オリジンになる）
- バーコード → 商品名の DB 照合（商用利用可の規約かを先に確認）
- 期限前の通知（サーバーなしでは不可。方式の検討から）
- オフライン対応（Service Worker、manifest）

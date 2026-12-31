# 引き継ぎメモ（expiry-memo）

食品パッケージを撮影して賞味期限を管理する PWA のたたき台。まず自分用、将来は収益化も視野。

## 現状（2026-12-31）

- `index.html` 1ファイル完結。ビルド不要。GitHub Pages で配信
  - URL: https://piropon0216.github.io/expiry-memo/
- 写真（最大3枚）→ Foundry の画像対応モデルが 商品名 / 期限日 / 賞味・消費 / バーコード数字 を JSON で返す → 確認画面で修正して保存
- データは端末内 IndexedDB のみ（サーバー保存なし）。JSON 書き出しあり
- 認証は Entra ID（MSAL.js、SPA、リダイレクト方式）。**APIキーは使わない**
  - スコープ: `https://ai.azure.com/.default`
  - 呼び先: `{endpoint}/openai/v1/responses`（Responses API、model にデプロイ名）
  - テナントID・クライアントID・エンドポイント・デプロイ名はアプリの設定画面で入力し localStorage に保存（コードには書かない）

## 未検証（最優先で確認）

1. **CORS**: ブラウザから Foundry エンドポイントを直接呼べるか。未確認
   - 失敗時は画面に「CORS の可能性」と出る
   - ダメな場合の代替: Azure Static Web Apps + Functions + マネージドID でプロキシ（キーなしのまま。SWA は Standard プランが必要）
2. アプリ登録に委任 API 権限の追加・同意が要るか
3. 実物パッケージでの期限印字の読み取り精度（ドット印字、`27.03.15` 形式、年月のみ表示）

## 人間（オーナー）の操作が必要なもの

- Entra アプリ登録（SPA、リダイレクトURI は上記 URL と完全一致）
- Foundry リソースの IAM で自分に「Azure AI User」を付与
- 初回サインインと同意

## 守るルール

- キー、パスワード、接続文字列をこのリポジトリにコミットしない（Public リポジトリ）
- LLM の出力を画面に出すときは `textContent` を使う（`innerHTML` に入れない）
- ユーザーデータをサーバーに置く変更（共有機能など）は、オーナーに確認してから

## 次の候補タスク

- CORS 結果に応じて Functions 版へ組み替え
- JSON 取り込み（書き出しの逆。ホスティング移行時のデータ移送用）
- Private 化 + Azure Static Web Apps（Free）への移行（専用オリジンになる）
- バーコード → 商品名の DB 照合（商用利用可の規約かを先に確認）
- 期限前の通知（サーバーなしでは不可。方式の検討から）
- オフライン対応（Service Worker、manifest）

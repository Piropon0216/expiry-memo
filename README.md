# expiry-memo
賞味期限管理アプリ

食品パッケージを撮影して賞味期限を管理する PWA のたたき台です。

- アプリ: https://piropon0216.github.io/expiry-memo/
- 仕様・現状・残タスク: [HANDOFF.md](HANDOFF.md)

APIキーは使わず、Entra ID サインインで Microsoft Foundry を呼びます。データは端末内に保存され、設定すると自分の Azure Blob Storage とも同期します（[用意のしかた](azure/README.md)）。

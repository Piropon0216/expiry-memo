# 冷蔵庫（保存先）の用意

食品・写真・履歴を自分の Azure に保存し、スマホとPCで同じ中身を見るための準備。1回だけ行う。

## 1. 保存先を作る

[Azure Cloud Shell](https://shell.azure.com)（Bash）で次を実行し、表示されたサブスクリプションを確かめて `y` を押す。

```bash
curl -fsSLo setup-storage.sh https://raw.githubusercontent.com/piropon0216/expiry-memo/main/azure/setup-storage.sh && bash setup-storage.sh
```

作るものは、新しいリソースグループ `rg-expiry-memo` の中だけ。既存のものは変えない。

- ストレージアカウント1つ（キーでのアクセスと匿名アクセスは禁止）
- 非公開のコンテナー `fridge-1` 1つ（これが1つ目の冷蔵庫）
- 消した・上書きしたデータを30日残す設定
- アプリのページからだけ読み書きを許す設定（CORS）
- 実行した人だけに、この冷蔵庫だけの読み書き権限

最後に出る `https://….blob.core.windows.net/fridge-1` を控える。

## 2. アプリ登録に権限を足す

Azure portal の Microsoft Entra ID → アプリの登録 → このアプリ → API のアクセス許可 → アクセス許可の追加 → **Azure Storage** → 委任されたアクセス許可 → **user_impersonation** → 追加。

## 3. アプリに入れる

設定の「保存先の冷蔵庫」に控えた1行を貼って保存し、一覧の上に出る案内を押して許可する。権限が届くまで10分ほどかかることがある。2台目からは「別の端末に設定を渡す」で、保存先も一緒に渡せる。

## 費用の目安

東日本・Hot・LRS の価格（[公式の価格表](https://azure.microsoft.com/en-us/pricing/details/storage/blobs/)、2027-01-02 に円で確認）: 保存 1GB 月 約3.3円、書き込みと一覧 1万回 約8.1円、読み取り 1万回 約0.7円。写真が1GB（1枚200KBで約5,000枚）、書き込みと一覧が月に数千回なら、月10円未満。

## 消し方

中のデータもすべて消える。

```bash
az group delete --name rg-expiry-memo
```

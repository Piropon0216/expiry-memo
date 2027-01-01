#!/usr/bin/env bash
# 賞味期限メモの保存先（Azure Blob Storage）を作る。Azure Cloud Shell（Bash）で、自分のアカウントのまま実行する。
#
# 作るもの（すべて新しいリソースグループ rg-expiry-memo の中。既存のものは変えない）
#   - ストレージアカウント 1つ（Standard LRS / Hot、キーでのアクセスと匿名アクセスは禁止）
#   - 非公開のコンテナー fridge-1 1つ（コンテナー1つが冷蔵庫1つ）
#   - 消した・上書きしたデータを30日残す設定（論理削除）
#   - ブラウザからの読み書きを https://piropon0216.github.io だけに許す設定（CORS）
#   - 実行した人だけに、この冷蔵庫だけの読み書き権限（Storage Blob Data Contributor）
# 何度実行しても、同じものを使い、2つ目は作らない。
#
# 消し方（中のデータもすべて消える）:  az group delete --name rg-expiry-memo

main() ( # 全体を読み終えてから、別のシェルで動かす。貼り付けて実行しても、途中で止まっても、元の画面は閉じない
  set -euo pipefail
  RG=rg-expiry-memo
  LOCATION=${LOCATION:-japaneast}
  FRIDGE=${FRIDGE:-fridge-1}
  ORIGIN=https://piropon0216.github.io
  TAG=expiry-memo

  SUB=$(az account show --query name -o tsv)
  echo "使うサブスクリプション: $SUB"
  echo "作る場所: $RG（$LOCATION）"
  if [ "${YES:-}" != 1 ]; then
    read -r -p "この内容で作りますか？ [y/N] " answer </dev/tty
    case "$answer" in [yY] | [yY][eE][sS]) ;; *) echo "やめました。何も作っていません。"; exit 0 ;; esac
  fi

  EXISTS=$(az group exists --name "$RG")
  case "$EXISTS" in
    true)
      OWNER=$(az group show --name "$RG" --query tags.app -o tsv)
      [ "$OWNER" = "$TAG" ] || { echo "同じ名前の別のリソースグループがあるため、やめました。何も変えていません。" >&2; exit 1; } ;;
    false) az group create --name "$RG" --location "$LOCATION" --tags app="$TAG" -o none ;;
    *) echo "リソースグループの有無を確かめられなかったため、やめました。何も変えていません。" >&2; exit 1 ;;
  esac

  ACCOUNT=$(az storage account list --resource-group "$RG" --query "[?tags.app=='$TAG'].name | [0]" -o tsv)
  if [ -z "$ACCOUNT" ]; then
    ACCOUNT=expmemo$(od -An -N6 -tx1 /dev/urandom | tr -d ' \n')
    az storage account create --name "$ACCOUNT" --resource-group "$RG" --location "$LOCATION" \
      --sku Standard_LRS --kind StorageV2 --access-tier Hot --min-tls-version TLS1_2 --https-only true \
      --allow-blob-public-access false --allow-shared-key-access false --tags app="$TAG" -o none
  fi

  az storage account blob-service-properties update --account-name "$ACCOUNT" --resource-group "$RG" \
    --enable-delete-retention true --delete-retention-days 30 \
    --enable-container-delete-retention true --container-delete-retention-days 30 -o none

  az storage container-rm create --name "$FRIDGE" --storage-account "$ACCOUNT" --resource-group "$RG" --public-access off -o none

  RULES=$(az storage account blob-service-properties cors-rule list --account-name "$ACCOUNT" --resource-group "$RG" -o json)
  case "$RULES" in
    *"$ORIGIN"*) ;; # もうある。あとから足した規則も消さない
    *) az storage account blob-service-properties cors-rule add --account-name "$ACCOUNT" --resource-group "$RG" \
         --allowed-origins "$ORIGIN" --allowed-methods GET PUT DELETE --max-age 86400 \
         --allowed-headers authorization content-type if-match if-none-match x-ms-blob-type x-ms-version \
         --exposed-headers etag date -o none ;;
  esac

  ME=$(az ad signed-in-user show --query id -o tsv)
  ACCOUNT_ID=$(az storage account show --name "$ACCOUNT" --resource-group "$RG" --query id -o tsv)
  az role assignment create --assignee-object-id "$ME" --assignee-principal-type User \
    --role "Storage Blob Data Contributor" --scope "$ACCOUNT_ID/blobServices/default/containers/$FRIDGE" -o none

  echo
  echo "できました。アプリの設定の「保存先の冷蔵庫」に、次の1行を貼ってください（権限の反映に10分ほどかかることがあります）。"
  echo "https://$ACCOUNT.blob.core.windows.net/$FRIDGE"
)
main "$@"

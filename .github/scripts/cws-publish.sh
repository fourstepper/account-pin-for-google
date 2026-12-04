#!/usr/bin/env bash
# Uploads a package to the existing Chrome Web Store item and submits it for
# review; it goes live once the review passes. Uses the Chrome Web Store API
# v2. Needs CWS_ACCESS_TOKEN (scope chromewebstore), CWS_PUBLISHER_ID and
# CWS_ITEM_ID.
#
# https://developer.chrome.com/docs/webstore/using-api
set -euo pipefail

zip=$1
item="publishers/$CWS_PUBLISHER_ID/items/$CWS_ITEM_ID"
api=https://chromewebstore.googleapis.com

# The token goes in through a file descriptor, not the command line.
cws() {
  curl -sS --fail-with-body -H @<(printf 'Authorization: Bearer %s\n' "$CWS_ACCESS_TOKEN") "$@"
}

upload=$(cws -X POST -T "$zip" "$api/upload/v2/$item:upload") || {
  echo "::error::Upload failed: $upload"
  exit 1
}
echo "$upload"
state=$(jq -r .uploadState <<<"$upload")
for _ in $(seq 30); do
  case $state in
    SUCCEEDED) break ;;
    *IN_PROGRESS)
      sleep 10
      state=$(cws "$api/v2/$item:fetchStatus" | jq -r .lastAsyncUploadState)
      ;;
    *)
      echo "::error::Upload failed: $state"
      exit 1
      ;;
  esac
done
if [[ $state != SUCCEEDED ]]; then
  echo "::error::Upload still $state after 5 minutes"
  exit 1
fi

published=$(cws -X POST -H 'Content-Type: application/json' -d '{"publishType": "DEFAULT_PUBLISH"}' "$api/v2/$item:publish") || {
  echo "::error::Publish failed: $published"
  exit 1
}
echo "$published"

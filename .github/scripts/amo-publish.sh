#!/usr/bin/env bash
# Submits a package as a new listed version of the existing AMO add-on, with
# the CHANGELOG.md section as release notes. Talks to AMO API v5 with curl
# instead of `web-ext sign`, so no npm dependency tree runs next to the API
# secret. Needs AMO_JWT_ISSUER and AMO_JWT_SECRET.
#
# https://mozilla.github.io/addons-server/topics/api/addons.html
set -euo pipefail

zip=$1
version=$(jq -r .version manifest.json)
guid=$(jq -r .browser_specific_settings.gecko.id manifest.json)
api=https://addons.mozilla.org/api/v5

# A fresh JWT per request: AMO wants a unique jti, and exp at most 5 minutes
# after iat. Built in Python so the secret never appears on a command line.
auth_header() {
  python3 -I - <<'EOF'
import base64, hashlib, hmac, json, os, secrets, time

def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

now = int(time.time())
claims = {"iss": os.environ["AMO_JWT_ISSUER"], "jti": secrets.token_hex(16), "iat": now, "exp": now + 60}
signing_input = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()) + "." + b64(json.dumps(claims).encode())
signature = hmac.new(os.environ["AMO_JWT_SECRET"].encode(), signing_input.encode(), hashlib.sha256).digest()
print(f"Authorization: JWT {signing_input}.{b64(signature)}")
EOF
}

amo() {
  curl -sS --fail-with-body -H @<(auth_header) "$@"
}

upload=$(amo -F "upload=@$zip" -F channel=listed "$api/addons/upload/") || {
  echo "::error::Upload failed: $upload"
  exit 1
}
uuid=$(jq -r .uuid <<<"$upload")
echo "Uploaded as $uuid, waiting for validation"

for _ in $(seq 60); do
  status=$(amo "$api/addons/upload/$uuid/")
  [[ $(jq -r .processed <<<"$status") == true ]] && break
  sleep 10
done
if [[ $(jq -r .processed <<<"$status") != true ]]; then
  echo "::error::Validation didn't finish within 10 minutes"
  exit 1
fi
if [[ $(jq -r .valid <<<"$status") != true ]]; then
  echo "::error::Validation failed"
  jq .validation <<<"$status"
  exit 1
fi
jq '.validation | {errors, warnings, notices}' <<<"$status"

# AMO shows release notes as plain text.
notes=$(.github/scripts/release-notes.sh "$version" | tr -d '`')
body=$(jq -n --arg upload "$uuid" --arg notes "$notes" '{upload: $upload, release_notes: {"en-US": $notes}}')
created=$(amo -H 'Content-Type: application/json' -d "$body" "$api/addons/addon/$(jq -rn --arg s "$guid" '$s | @uri')/versions/") || {
  echo "::error::Creating the version failed: $created"
  exit 1
}
jq '{id, version, channel}' <<<"$created"
echo "Submitted $version. AMO signs and publishes it after its automatic review."

#!/usr/bin/env bash
# Run locally on the owner's trusted Linux computer, not in GitHub Actions.
# Never paste the key or its password into a chat, issue, or commit.
set +x
set -euo pipefail
umask 077
repo="sargteapot/Fw-Sales-Tracker"
alias_name="fw-sales-tracker"
keydir="${HOME}/.local/share/fw-signing/sales-tracker"
key="$keydir/fw-sales-tracker.jks"
for tool in gh keytool base64 grep; do
  command -v "$tool" >/dev/null || { echo "Missing prerequisite: $tool"; exit 1; }
done
gh auth status --hostname github.com
permission=$(gh repo view "$repo" --json viewerPermission --jq .viewerPermission)
[[ "$permission" = ADMIN ]] || { echo "Repository administrator login required."; exit 1; }
existing=$(gh secret list --repo "$repo" --app actions --json name --jq '.[].name')
if grep -Eq '^FW_(KEYSTORE_BASE64|KEYSTORE_PASSWORD|KEY_ALIAS|KEY_PASSWORD)$' <<< "$existing"; then
  echo "Existing signing secret(s) detected. Refusing to overwrite or rotate a signing identity."
  echo "If all four are configured, dispatch release.yml directly. If setup was interrupted, recover the original key and missing secrets first."
  exit 1
fi
mkdir -p "$keydir"
chmod 700 "$keydir"
printf 'The signing key will be saved outside Git at %s\n' "$key"
echo "Use a strong password saved in your password manager. Keep an encrypted backup of this key in a separate location."
read -r -s -p "Keystore password: " FW_LOCAL_PASS; echo
[[ ${#FW_LOCAL_PASS} -ge 16 ]] || { echo "Use at least 16 characters."; exit 1; }
export FW_LOCAL_PASS
trap 'unset FW_LOCAL_PASS FW_LOCAL_CONFIRM' EXIT
if [[ ! -e "$key" ]]; then
  read -r -s -p "Confirm password: " FW_LOCAL_CONFIRM; echo
  [[ "$FW_LOCAL_PASS" = "$FW_LOCAL_CONFIRM" ]] || { echo "Passwords differ."; exit 1; }
  unset FW_LOCAL_CONFIRM
  keytool -genkeypair -storetype JKS -keystore "$key" -alias "$alias_name" \
    -keyalg RSA -keysize 3072 -sigalg SHA256withRSA -validity 10950 \
    -dname "CN=FW Sales Tracker, O=Ford Walls, C=NZ" \
    -storepass:env FW_LOCAL_PASS -keypass:env FW_LOCAL_PASS
fi
chmod 600 "$key"
keytool -list -v -keystore "$key" -alias "$alias_name" -storepass:env FW_LOCAL_PASS
echo "Back up the encrypted keystore now and record its SHA-256 certificate fingerprint above."
read -r -p "Type BACKED-UP after saving a secure copy and password: " confirmation
[[ "$confirmation" = BACKED-UP ]] || { echo "Stopped before uploading secrets."; exit 1; }
# gh encrypts secrets locally. Values are piped through stdin, not arguments.
base64 -w0 "$key" | gh secret set FW_KEYSTORE_BASE64 --repo "$repo" --app actions
printf %s "$FW_LOCAL_PASS" | gh secret set FW_KEYSTORE_PASSWORD --repo "$repo" --app actions
printf %s "$alias_name" | gh secret set FW_KEY_ALIAS --repo "$repo" --app actions
printf %s "$FW_LOCAL_PASS" | gh secret set FW_KEY_PASSWORD --repo "$repo" --app actions
unset FW_LOCAL_PASS
echo "Signing secrets uploaded. Listing names only:"
gh secret list --repo "$repo" --app actions
gh workflow run release.yml --repo "$repo" --ref main
echo "Release workflow requested. Verify its result in https://github.com/$repo/actions and install only the signed release."

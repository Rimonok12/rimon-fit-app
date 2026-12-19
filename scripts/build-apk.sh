#!/usr/bin/env bash
# Builds the RepUp APK on this Mac (android/ is recreated each time).
#
#   bash scripts/build-apk.sh                          # live site, HTTPS only
#   bash scripts/build-apk.sh http://10.0.2.2:3140     # local test build for the emulator
#   KEEP_GRADLE=1 bash scripts/build-apk.sh ...        # leave the Gradle daemon running
#
# Signing: the upload key ~/.repup-keys/repup-upload.jks with its passwords
# from the macOS Keychain when it exists (see scripts/make-release-key.sh),
# otherwise the standard Android debug keystore. Gradle prints which one.
set -euo pipefail
cd "$(dirname "$0")/.."

API_URL="${1:-https://repup.webchai.site}"
export EXPO_PUBLIC_API_URL="$API_URL"
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@21}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

VERSION="$(node -p "require('./package.json').version")"
echo "Building RepUp $VERSION for $API_URL"

npx expo prebuild --platform android --clean
(
  cd android
  ./gradlew assembleRelease --console=plain
  if [[ -z "${KEEP_GRADLE:-}" ]]; then ./gradlew --stop >/dev/null; fi
)

APK="android/app/build/outputs/apk/release/app-release.apk"
mkdir -p dist
case "$API_URL" in
  https://*) OUT="dist/repup-$VERSION.apk" ;;
  *) OUT="dist/repup-$VERSION-local.apk" ;;
esac
cp "$APK" "$OUT"
APKSIGNER="$(ls -d "$ANDROID_HOME"/build-tools/*/apksigner | tail -1)"
SIGNER="$("$APKSIGNER" verify --print-certs "$OUT" 2>/dev/null | grep -m1 "certificate DN" || true)"
echo
echo "APK:     $OUT"
echo "Size:    $(stat -f%z "$OUT") bytes"
echo "SHA-256: $(shasum -a 256 "$OUT" | cut -d' ' -f1)"
echo "Signer:  ${SIGNER#*: }"

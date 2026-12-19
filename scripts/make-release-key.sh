#!/usr/bin/env bash
# Creates the RepUp upload key once: ~/.repup-keys/repup-upload.jks, with its
# two passwords kept only in the macOS login Keychain. You type the passwords;
# they are never written to a file, printed or passed on a command line.
#
#   bash scripts/make-release-key.sh
#
# Afterwards: back up ~/.repup-keys/repup-upload.jks and both passwords
# offline (for example a USB stick and a written note in a safe place). If
# the key is lost, no update can ever install over the app again.
set -euo pipefail

DIR="$HOME/.repup-keys"
KEYSTORE="$DIR/repup-upload.jks"
ALIAS="repup-upload"
ACCOUNT="repup"
STORE_ITEM="repup-upload-store-password"
KEY_ITEM="repup-upload-key-password"

if [[ "$(uname)" != "Darwin" ]]; then
  echo "This script uses the macOS Keychain; run it on the Mac that builds the APK." >&2
  exit 1
fi
if [[ -z "${JAVA_HOME:-}" && -d /opt/homebrew/opt/openjdk@21 ]]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk@21
fi
KEYTOOL="${JAVA_HOME:+$JAVA_HOME/bin/}keytool"
command -v "$KEYTOOL" >/dev/null || { echo "keytool not found (install JDK 21)." >&2; exit 1; }

if [[ -e "$KEYSTORE" ]]; then
  echo "$KEYSTORE already exists. Refusing to overwrite an existing key." >&2
  exit 1
fi
if security find-generic-password -a "$ACCOUNT" -s "$STORE_ITEM" >/dev/null 2>&1 || security find-generic-password -a "$ACCOUNT" -s "$KEY_ITEM" >/dev/null 2>&1; then
  echo "Keychain items $STORE_ITEM / $KEY_ITEM already exist. Remove them in Keychain Access first if you really want a new key." >&2
  exit 1
fi

echo "RepUp upload key"
echo "PKCS12 keystores use one password for the store and the key, so type the same strong password at all four prompts (at least 12 characters)."
echo
echo "1/2  Store password (macOS asks twice):"
security add-generic-password -a "$ACCOUNT" -s "$STORE_ITEM" -l "RepUp upload keystore password" -w
echo "2/2  Key password, the same password again (macOS asks twice):"
security add-generic-password -a "$ACCOUNT" -s "$KEY_ITEM" -l "RepUp upload key password" -w

# read both back into this shell only (never echoed), and check they match
STOREPASS="$(security find-generic-password -a "$ACCOUNT" -s "$STORE_ITEM" -w)"
KEYPASS="$(security find-generic-password -a "$ACCOUNT" -s "$KEY_ITEM" -w)"
cleanup_items() {
  security delete-generic-password -a "$ACCOUNT" -s "$STORE_ITEM" >/dev/null 2>&1 || true
  security delete-generic-password -a "$ACCOUNT" -s "$KEY_ITEM" >/dev/null 2>&1 || true
}
if [[ "$STOREPASS" != "$KEYPASS" ]]; then
  unset STOREPASS KEYPASS
  cleanup_items
  echo "The two passwords differ. Nothing was created; run the script again." >&2
  exit 1
fi
if [[ ${#STOREPASS} -lt 12 ]]; then
  unset STOREPASS KEYPASS
  cleanup_items
  echo "Use at least 12 characters. Nothing was created; run the script again." >&2
  exit 1
fi

mkdir -p "$DIR"
chmod 700 "$DIR"
# keytool reads the passwords from environment variables (-storepass:env), not from the command line
export REPUP_STOREPASS="$STOREPASS" REPUP_KEYPASS="$KEYPASS"
unset STOREPASS KEYPASS
if ! "$KEYTOOL" -genkeypair -v -storetype PKCS12 -keystore "$KEYSTORE" -alias "$ALIAS" \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -storepass:env REPUP_STOREPASS -keypass:env REPUP_KEYPASS \
  -dname "CN=RepUp, O=RepUp, L=Cumilla, C=BD"; then
  unset REPUP_STOREPASS REPUP_KEYPASS
  cleanup_items
  rm -f "$KEYSTORE"
  echo "keytool failed. Nothing was kept." >&2
  exit 1
fi
unset REPUP_STOREPASS REPUP_KEYPASS
chmod 600 "$KEYSTORE"

echo
echo "Created $KEYSTORE (alias $ALIAS); passwords are in the login Keychain as $STORE_ITEM and $KEY_ITEM."
echo "Certificate fingerprint:"
security find-generic-password -a "$ACCOUNT" -s "$STORE_ITEM" -w | "$KEYTOOL" -list -v -keystore "$KEYSTORE" -alias "$ALIAS" 2>/dev/null | grep -E "SHA256:" || true
echo
echo "Next: back up the .jks file and the password offline now. Builds from scripts/build-apk.sh use this key from now on."
echo "Phones with an APK signed by the debug keystore must uninstall once and install the newly signed APK."

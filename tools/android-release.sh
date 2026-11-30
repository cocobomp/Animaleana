#!/bin/bash
# Construit l'AAB signé pour Google Play (android/app/build/outputs/bundle/release/app-release.aab).
# Clé d'envoi : ~/.android-keys/madichelle-upload.jks ; mot de passe : trousseau macOS.
set -euo pipefail
cd "$(dirname "$0")/.."

export JAVA_HOME="${JAVA_HOME_21:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export MADICHELLE_UPLOAD_STORE="$HOME/.android-keys/madichelle-upload.jks"
MADICHELLE_UPLOAD_PASSWORD="$(security find-generic-password -a claude -s cle-ANDROID_MADICHELLE_UPLOAD_PASSWORD -w)"
export MADICHELLE_UPLOAD_PASSWORD

npm run app:sync
cd android
./gradlew --no-daemon bundleRelease

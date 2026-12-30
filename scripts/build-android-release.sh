#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/frontend"
if [ ! -d node_modules ]; then npm ci; fi
cd "$ROOT/android"
if [ ! -f gradle/wrapper/gradle-wrapper.jar ]; then gradle wrapper --gradle-version 8.9; fi
./gradlew testDebugUnitTest lintRelease assembleRelease bundleRelease
echo "APK: $ROOT/android/app/build/outputs/apk/release/app-release.apk"
echo "AAB: $ROOT/android/app/build/outputs/bundle/release/app-release.aab"

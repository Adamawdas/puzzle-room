#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
bash "$ROOT_DIR/scripts/build-android.sh"
# Without --user, adb installs into every profile on the phone, and a copy left in another
# profile later blocks updates signed with a different key.
USER_ID="$(adb shell am get-current-user | tr -d '\r')"
[[ "$USER_ID" =~ ^[0-9]+$ ]] || { echo "ERROR: could not read the current Android user: $USER_ID" >&2; exit 1; }
adb install -r --user "$USER_ID" "$ROOT_DIR/dist/PuzzleRoom-android.apk"
adb shell am start --user "$USER_ID" -n fun.puzzleroom.app/.MainActivity

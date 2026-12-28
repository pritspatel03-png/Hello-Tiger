#!/usr/bin/env bash
# Used by .github/workflows/android.yml: installs the APK, opens it, and fails if it crashes or never shows the welcome page.
set -eu
app=ca.hellotiger.app; mkdir -p emulator
adb install app/android/app/build/outputs/apk/release/app-release.apk
adb shell settings put global hide_error_dialogs 1 # a slow emulator's own pop-ups can cover the app
adb logcat -c
adb shell monkey -p $app -c android.intent.category.LAUNCHER 1 >/dev/null
sees() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb shell cat /sdcard/ui.xml 2>/dev/null > emulator/ui.xml || true; grep -qi "$1" emulator/ui.xml; }
tap() { at=$(grep -oiE "$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" emulator/ui.xml | head -1 | grep -oE '\[[0-9,]+\]' | tr -d '[]' | tr '\n' ','); IFS=, read -r a b c d _ <<< "$at"; adb shell input tap $(((a + c) / 2)) $(((b + d) / 2)); }
ok=''
for _ in $(seq 20); do sleep 3; if sees 'already have an account'; then ok=yes; break; fi; if grep -q "isn't responding" emulator/ui.xml; then tap Wait; fi; done
adb exec-out screencap -p > emulator/1-welcome.png
adb logcat -d -s AndroidRuntime:E ReactNativeJS:* ReactNative:E > emulator/log.txt || true
tail -40 emulator/log.txt
[ -n "$ok" ] || { echo 'The welcome page never showed'; exit 1; }
tap 'already have an account'; sleep 5
adb exec-out screencap -p > emulator/2-login.png
sees 'Forgot it' || { echo 'The log in page never showed'; exit 1; }
if grep -q 'FATAL EXCEPTION' emulator/log.txt; then exit 1; fi
echo 'Opens and moves between pages.'

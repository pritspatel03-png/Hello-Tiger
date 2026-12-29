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

# which emails it takes. Bad ones stop on the phone. For good ones the internet is off, so "offline" means the address was fine and the live server is never asked
put() { sees "content-desc=\"$1\"" || return 1; tap "content-desc=\"$1"; sleep 1; adb shell input keyevent KEYCODE_MOVE_END; adb shell input keyevent $(printf 'KEYCODE_DEL %.0s' $(seq 45)); adb shell input text "$2"; sleep 1; if adb shell dumpsys input_method | grep -q 'mInputShown=true'; then adb shell input keyevent KEYCODE_BACK; sleep 1; fi; }
try() { # address, the words that must show, picture
  put 'Your Dal email' "$1" && put 'Password' 'not-a-real-password' || { echo "Could not type $1"; exit 1; }
  sees 'content-desc="Password"'; tap 'content-desc="Password'; sleep 1; adb shell input keyevent KEYCODE_ENTER; sleep 4
  sees "$2" || { adb exec-out screencap -p > "emulator/$3.png"; echo "$1 should show: $2"; exit 1; }
  adb exec-out screencap -p > "emulator/$3.png"; echo "ok   $1"
}
adb shell svc wifi disable; adb shell svc data disable; sleep 3
try 'first.last' 'offline' 3-dots
try 'a..b' 'Use your Dal email' 4-two-dots
try 'First.Last@dal.ca' 'offline' 5-whole-address
try 'me@gmail.com' 'Use your Dal email' 6-gmail
try 'ab123456' 'offline' 7-short
try 'ab123456+1' 'Use your Dal email' 8-plus
adb shell svc wifi enable; adb shell svc data enable
adb logcat -d -s AndroidRuntime:E > emulator/log-end.txt || true
if grep -q 'FATAL EXCEPTION' emulator/log-end.txt; then exit 1; fi
echo 'Opens, moves between pages, and takes the right emails.'

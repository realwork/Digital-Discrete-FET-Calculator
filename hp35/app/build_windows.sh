#!/bin/bash
# Builds HP35-Patent-Rebuild-Windows.zip in the top folder: the gate-level HP-35 board page for Windows.
#
# Unzipped, "HP-35 Patent Rebuild.cmd" opens board.html in Microsoft Edge's app mode (a window of its own with no tabs
# or address bar; Edge comes with Windows 10 and 11), or Chrome if Edge is not there, or the usual browser if neither
# is. The window gets its own browser profile in %LOCALAPPDATA%\hp35-patent-rebuild and the same flags as
# hp35_app.py --chromium (background services off). Nothing is installed and no browser is bundled: the pages are single
# files with all their code inside, so board.html also runs on its own in any up-to-date browser.
#
# The check at the end unzips the zip and runs its test page in Chromium (the engine Edge is built on), headless, and
# then the AppImage self-test (gate-level tests and a 3 s run of the board) on the same files in WebKitGTK. The .cmd
# itself can only be tried on Windows.
#
#   hp35/app/build_windows.sh                       build with HP's bug-fixed ROM
#   hp35/app/build_windows.sh rom_hp35_1972.obj     build with the first 1972 ROM (the ln 2.02 bug)
set -euo pipefail
APP=hp35-patent-rebuild
NAME=HP35-Patent-Rebuild
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HP="$(dirname "$HERE")"
ROOT="$(dirname "$HP")"
ROM="${1:-rom_hp35_fixed.obj}"
OUT="$ROOT/$NAME-Windows.zip"
WORK="$HERE/build/windows"
DIR="$WORK/$NAME"

# 1. the pages, rebuilt from the sources with the chosen ROM, packed to stand alone, with the icon in them
python3 "$HP/build.py" "$ROM"
rm -rf "$WORK"
mkdir -p "$DIR"
python3 "$HERE/make_icon.py" "$WORK/$APP.png" >/dev/null
python3 "$HERE/pack_pages.py" "$HP" "$DIR" --icon "$WORK/$APP.png"
cp "$HP/DESIGN.md" "$DIR/DESIGN.md"

# 2. the launcher and the read-me, with Windows line endings
crlf() { sed 's/\r*$/\r/'; }
crlf > "$DIR/HP-35 Patent Rebuild.cmd" <<'CMD'
@echo off
rem HP-35 Patent Rebuild: the 1972 HP-35 rebuilt gate by gate from US patent 4,001,569, running HP's own program.
rem Opens board.html (next to this file) in Microsoft Edge's app mode: a window of its own with no tabs or address bar.
rem Edge comes with Windows 10 and 11. Chrome is used if Edge is not there, and the usual browser if neither is.
rem The window gets its own browser profile in %LOCALAPPDATA%\hp35-patent-rebuild, with background services off.
setlocal
set "PAGE=%~dp0board.html"
if not exist "%PAGE%" goto notunzipped
set "PROFILE=%LOCALAPPDATA%\hp35-patent-rebuild\browser"
set "B=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%B%" set "B=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not exist "%B%" set "B=%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"
if not exist "%B%" set "B=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" goto usualbrowser
set "URL=file:///%PAGE:\=/%"
start "" "%B%" --app="%URL%" --user-data-dir="%PROFILE%" --window-size=1440,900 --no-first-run --no-default-browser-check --disable-sync --disable-background-networking --disable-component-update --disable-domain-reliability --disable-breakpad --disable-client-side-phishing-detection --disable-features=Translate,MediaRouter,OptimizationHints
exit /b 0

:usualbrowser
start "" "%PAGE%"
exit /b 0

:notunzipped
echo board.html is not next to this file.
echo Unzip the whole HP35-Patent-Rebuild folder first (right-click the zip, Extract All),
echo then double-click "HP-35 Patent Rebuild.cmd" in the unzipped folder.
echo.
pause
exit /b 1
CMD

crlf > "$DIR/README.txt" <<'TXT'
HP-35 Patent Rebuild for Windows
================================

The 1972 HP-35 calculator rebuilt gate by gate from its patent (US 4,001,569), running HP's own
program on 2,554 gates and 760 register cells, with the whole machine drawn as a circuit board
you can zoom into while it runs.

To start
  1. Unzip the whole folder: right-click the zip, Extract All.
  2. In the unzipped folder, double-click "HP-35 Patent Rebuild.cmd".
     It opens the calculator in a Microsoft Edge window of its own (Edge comes with Windows 10
     and 11), or in Chrome if Edge is not there.
     If Windows asks whether to run the file, choose Run (or More info, then Run anyway).

Or double-click board.html: it runs in any up-to-date browser (Edge, Chrome, Firefox). There is
nothing to install and it needs no internet.

In the window: F11 full screen, Ctrl+R start again.

Files
  board.html                  the calculator and its board (one file with all the code inside)
  test.html                   the gate-level tests: open it and wait for ALL PASS
                              (the gate machine checked against HP's program after 41 keys)
  HP-35 Patent Rebuild.cmd    the launcher
  DESIGN.md                   how it was built

The launcher keeps the window's browser settings in %LOCALAPPDATA%\hp35-patent-rebuild.
Deleting that folder and this one removes every trace; nothing else on the computer is changed.
TXT

# 3. pack
rm -f "$OUT"
(cd "$WORK" && zip -qrX "$OUT" "$NAME")

# 4. check the zip's own files: unzip them, run test.html in headless Chromium, then the self-test in WebKitGTK
T="$WORK/check"
mkdir -p "$T"
unzip -q "$OUT" -d "$T"
CHROME="$(command -v chromium || command -v google-chrome || true)"
if [ -n "$CHROME" ]; then
    res="$("$CHROME" --headless=new --disable-gpu --user-data-dir="$T/profile" --no-first-run --virtual-time-budget=600000 \
        --dump-dom "file://$T/$NAME/test.html" 2>/dev/null | grep -oE '(ALL PASS|[0-9]+ FAILED)' | head -1 || true)"
    echo "Chromium, test.html from the zip: ${res:-no result}"
    [ "$res" = "ALL PASS" ] || exit 1
fi
if [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
    cp "$HERE/hp35_app.py" "$T/$NAME/"
    python3 -I "$T/$NAME/hp35_app.py" --selftest
else
    echo "(no display: WebKitGTK self-test skipped)"
fi
rm -rf "$T"
ls -la "$OUT"
unzip -l "$OUT"

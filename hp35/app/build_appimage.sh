#!/bin/bash
# Builds HP35-Patent-Rebuild-x86_64.AppImage in the top folder: the gate-level HP-35 board page in a
# window of its own, as one file you can double-click.
#
# What goes in: the board page and the test page (rebuilt from hp35/ first), the launcher hp35_app.py, an icon
# and a desktop entry. What does not: WebKitGTK and Python come from the system (python3-gi and
# gir1.2-webkit2-4.1, both standard on Debian, Ubuntu and Mint):
# bundling a web engine would add ~150 MB.
#
# It needs appimagetool, on the PATH or named in APPIMAGETOOL. The AppImage runtime is taken from app/runtime-x86_64 if
# that file is there; otherwise appimagetool fetches it.
#
#   hp35/app/build_appimage.sh                       build with HP's bug-fixed ROM
#   hp35/app/build_appimage.sh rom_hp35_1972.obj     build with the first 1972 ROM (the ln 2.02 bug)
set -euo pipefail
APP=hp35-patent-rebuild
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HP="$(dirname "$HERE")"
ROOT="$(dirname "$HP")"
ROM="${1:-rom_hp35_fixed.obj}"
OUT="$ROOT/HP35-Patent-Rebuild-x86_64.AppImage"
DIR="$HERE/build/HP35.AppDir"
TOOL="${APPIMAGETOOL:-$(command -v appimagetool || true)}"   # github.com/AppImage/appimagetool
RUNTIME=(); [ -f "$HERE/runtime-x86_64" ] && RUNTIME=(--runtime-file "$HERE/runtime-x86_64")   # else appimagetool fetches it
[ -x "$TOOL" ] || { echo "appimagetool not found: put it on the PATH or set APPIMAGETOOL"; exit 1; }

# 1. the pages, rebuilt from the sources with the chosen ROM
python3 "$HP/build.py" "$ROM"

# 2. the AppDir
rm -rf "$DIR"
SHARE="$DIR/usr/share/$APP"
mkdir -p "$SHARE" "$DIR/usr/bin" "$DIR/usr/share/applications" "$DIR/usr/share/icons/hicolor/256x256/apps" "$DIR/usr/share/doc/$APP"
# The pages packed to stand alone, with no Google Fonts links, so the app never goes online (pack_pages.py).
python3 "$HERE/pack_pages.py" "$HP" "$SHARE"
install -m 755 "$HERE/hp35_app.py" "$SHARE/hp35_app.py"
python3 "$HERE/make_icon.py" "$SHARE/$APP.png" >/dev/null
cp "$SHARE/$APP.png" "$DIR/$APP.png"
cp "$SHARE/$APP.png" "$DIR/.DirIcon"
cp "$SHARE/$APP.png" "$DIR/usr/share/icons/hicolor/256x256/apps/$APP.png"
cp "$HP/DESIGN.md" "$DIR/usr/share/doc/$APP/DESIGN.md"
ln -s "../share/$APP/hp35_app.py" "$DIR/usr/bin/$APP"

cat > "$DIR/$APP.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=HP-35 Patent Rebuild
GenericName=Gate-level calculator
Comment=The 1972 HP-35 rebuilt gate by gate from US patent 4,001,569, running HP's own program
Exec=$APP
Icon=$APP
Categories=Education;Electronics;
Keywords=HP-35;calculator;logic;gates;simulator;
Terminal=false
StartupWMClass=$APP
DESKTOP
cp "$DIR/$APP.desktop" "$DIR/usr/share/applications/$APP.desktop"
desktop-file-validate "$DIR/$APP.desktop" 2>/dev/null || true

cat > "$DIR/AppRun" <<'APPRUN'
#!/bin/sh
# AppImage entry point. The app is one Python file that shows board.html with the system's WebKitGTK.
HERE="$(dirname "$(readlink -f "$0")")"
if ! command -v python3 >/dev/null 2>&1; then
    msg="HP-35 Patent Rebuild needs python3, python3-gi and gir1.2-webkit2-4.1:

    sudo apt install python3-gi gir1.2-webkit2-4.1"
    echo "$msg" >&2
    command -v zenity >/dev/null 2>&1 && zenity --error --no-wrap --title="HP-35 Patent Rebuild" --text="$msg" 2>/dev/null
    exit 1
fi
exec python3 -I "$HERE/usr/share/hp35-patent-rebuild/hp35_app.py" "$@"
APPRUN
chmod +x "$DIR/AppRun"

# 3. pack
rm -f "$OUT"
ARCH=x86_64 "$TOOL" --appimage-extract-and-run "${RUNTIME[@]}" -n "$DIR" "$OUT" 2>&1 \
    | grep -vE '^(WARNING: AppStream|Please consider|$)' || true
[ -f "$OUT" ] || { echo "appimagetool did not produce $OUT"; exit 1; }
chmod +x "$OUT"

# 4. test the packed file: the gate-level tests and the board page, in WebKitGTK off screen
if [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then "$OUT" --selftest; else echo "(no display: self-test skipped)"; fi
ls -la "$OUT"

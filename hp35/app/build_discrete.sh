#!/bin/bash
# Builds the second version of the board, "Discrete HP35", next to the first one (whose files are not touched):
#   Discrete-HP35.html             one file for any computer: double-click it and it opens in the web browser
#                                  (Windows, Mac, Linux), with nothing to install and no internet needed
#   Discrete-HP35-x86_64.AppImage  the same page in a window of its own, for Linux (made like build_appimage.sh)
# Run hp35/build.py first if the first version's sources changed.   hp35/app/build_discrete.sh
set -euo pipefail
APP=discrete-hp35
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; HP="$(dirname "$HERE")"; ROOT="$(dirname "$HP")"
WORK="$HERE/build/discrete"; DIR="$WORK/DiscreteHP35.AppDir"; SHARE="$DIR/usr/share/$APP"
PAGE="$ROOT/Discrete-HP35.html"; OUT="$ROOT/Discrete-HP35-x86_64.AppImage"
TOOL="${APPIMAGETOOL:-$(command -v appimagetool || true)}"   # github.com/AppImage/appimagetool
RUNTIME=(); [ -f "$HERE/runtime-x86_64" ] && RUNTIME=(--runtime-file "$HERE/runtime-x86_64")   # else appimagetool fetches it
[ -x "$TOOL" ] || { echo "appimagetool not found: put it on the PATH or set APPIMAGETOOL"; exit 1; }

# 1. the page, packed to stand alone (no web fonts, so it never goes online), with its icon inside
python3 "$HP/build2.py"
rm -rf "$WORK"; mkdir -p "$WORK/src" "$WORK/web" "$SHARE" "$DIR/usr/bin" "$DIR/usr/share/applications" "$DIR/usr/share/icons/hicolor/256x256/apps" "$DIR/usr/share/doc/$APP"
cp "$HP/board2.html" "$WORK/src/board.html"; cp "$HP/test.html" "$WORK/src/test.html"
python3 "$HERE/make_icon.py" "$SHARE/$APP.png" >/dev/null
python3 "$HERE/pack_pages.py" "$WORK/src" "$WORK/web" --icon "$SHARE/$APP.png"
cp "$WORK/web/board.html" "$PAGE"

# 2. the AppImage: the first version's launcher under this version's name, so each keeps its own settings
python3 "$HERE/pack_pages.py" "$WORK/src" "$SHARE"
sed -e "s/^APP_ID = .*/APP_ID = '$APP'/" -e "s/^TITLE = .*/TITLE = 'Discrete HP35'/" -e "s/hp35-patent-rebuild/$APP/g" "$HERE/hp35_app.py" > "$SHARE/hp35_app.py"
chmod 755 "$SHARE/hp35_app.py"
cp "$SHARE/$APP.png" "$DIR/$APP.png"; cp "$SHARE/$APP.png" "$DIR/.DirIcon"; cp "$SHARE/$APP.png" "$DIR/usr/share/icons/hicolor/256x256/apps/$APP.png"
cp "$HP/DESIGN.md" "$DIR/usr/share/doc/$APP/DESIGN.md"; ln -s "../share/$APP/hp35_app.py" "$DIR/usr/bin/$APP"
cat > "$DIR/$APP.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Discrete HP35
GenericName=Gate-level calculator
Comment=The 1972 HP-35 as one big circuit board, with every transistor lighting up as it works
Exec=$APP
Icon=$APP
Categories=Education;Electronics;
Keywords=HP-35;calculator;logic;gates;simulator;
Terminal=false
StartupWMClass=$APP
DESKTOP
cp "$DIR/$APP.desktop" "$DIR/usr/share/applications/$APP.desktop"
cat > "$DIR/AppRun" <<'APPRUN'
#!/bin/sh
# AppImage entry point. The app is one Python file that shows board.html with the system's WebKitGTK.
HERE="$(dirname "$(readlink -f "$0")")"
if ! command -v python3 >/dev/null 2>&1; then
    msg="Discrete HP35 needs python3, python3-gi and gir1.2-webkit2-4.1:

    sudo apt install python3-gi gir1.2-webkit2-4.1"
    echo "$msg" >&2
    command -v zenity >/dev/null 2>&1 && zenity --error --no-wrap --title="Discrete HP35" --text="$msg" 2>/dev/null
    exit 1
fi
exec python3 -I "$HERE/usr/share/discrete-hp35/hp35_app.py" "$@"
APPRUN
chmod +x "$DIR/AppRun"
rm -f "$OUT"
ARCH=x86_64 "$TOOL" --appimage-extract-and-run "${RUNTIME[@]}" -n "$DIR" "$OUT" 2>&1 | grep -vE '^(WARNING: AppStream|Please consider|$)' || true
[ -f "$OUT" ] || { echo "appimagetool did not produce $OUT"; exit 1; }
chmod +x "$OUT"

# 3. test the packed file: the gate-level tests and the board page, in WebKitGTK off screen
if [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then "$OUT" --selftest; else echo "(no display: self-test skipped)"; fi
ls -la "$PAGE" "$OUT"

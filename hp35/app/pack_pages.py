#!/usr/bin/env python3
"""Packs hp35/board.html and hp35/test.html as stand-alone pages for the desktop builds (the Linux AppImage and the
Windows zip).

On claude.ai a page is given its doctype, charset and viewport; packed, it carries them itself. The Google Fonts links
come out so the app never goes online: the CSS already falls back to Liberation Sans and Liberation Serif on Linux and
to Arial and Times New Roman on Windows (the same letter shapes as Arimo and Tinos), and to the system sans and mono in
place of IBM Plex.

    pack_pages.py SRC_DIR DST_DIR               SRC_DIR is hp35/ (run hp35/build.py first)
    pack_pages.py SRC_DIR DST_DIR --icon PNG    also give the pages the PNG as their icon (window title bar and taskbar)
"""
import base64, re, sys

args = sys.argv[1:]
icon = None
if '--icon' in args:
    i = args.index('--icon')
    icon = args[i + 1]
    del args[i:i + 2]
src, dst = args

head = ('<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        '<style>[hidden] { display: none !important; } img { max-width: 100%; }</style>\n')
if icon:
    head += ('<link rel="icon" type="image/png" href="data:image/png;base64,'
             + base64.b64encode(open(icon, 'rb').read()).decode() + '">\n')

for name in ('board.html', 'test.html'):
    s = open(f'{src}/{name}', encoding='utf-8').read()
    s = re.sub(r'<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\n?', '', s)
    s = s.replace("'Arial Narrow'", "'Liberation Sans Narrow', 'Arial Narrow'")
    assert 'fonts.googleapis' not in s and 'fonts.gstatic' not in s
    open(f'{dst}/{name}', 'w', encoding='utf-8').write(head + s)

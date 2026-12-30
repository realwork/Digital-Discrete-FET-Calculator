#!/usr/bin/env python3
"""HP-35 Patent Rebuild: the gate-level HP-35 (hp35/board.html) in a window of its own.

The page is shown with the system's WebKitGTK (python3-gi and gir1.2-webkit2-4.1), which makes no network
connections. If those are missing it falls back to Chromium or Chrome in app mode, with its own profile and
its background services switched off.

    hp35-patent-rebuild               open the calculator
    hp35-patent-rebuild --chromium    use Chromium/Chrome instead (it runs the gates about a third faster)
    hp35-patent-rebuild --selftest    run the gate-level tests in WebKitGTK and print the result
    hp35-patent-rebuild --snapshot F  open the page off screen, let it run 4 s, save a PNG of it to F

In the window: F11 full screen, Ctrl+R start again, Ctrl+Q quit.
"""
import json, os, pathlib, shutil, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
APP_ID = 'hp35-patent-rebuild'
TITLE = 'HP-35 Patent Rebuild'
PAGE, TESTS, ICON = HERE / 'board.html', HERE / 'test.html', HERE / (APP_ID + '.png')


def xdg(var, fallback):
    return pathlib.Path(os.environ.get(var) or pathlib.Path.home() / fallback) / APP_ID


DATA, CACHE = xdg('XDG_DATA_HOME', '.local/share'), xdg('XDG_CACHE_HOME', '.cache')


def tell(msg):
    """Print, and when there is no terminal (started from a desktop icon) show a dialog as well."""
    print(msg, file=sys.stderr)
    if not sys.stderr.isatty():
        for cmd in (['zenity', '--error', '--no-wrap', '--title', TITLE, '--text', msg], ['kdialog', '--error', msg]):
            if shutil.which(cmd[0]):
                subprocess.run(cmd, stderr=subprocess.DEVNULL)
                break


def run_chromium():
    """Replace this process with Chromium/Chrome in app mode. Returns only if neither is installed."""
    exe = next(filter(None, map(shutil.which, ('chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'))), None)
    if not exe:
        return
    # The page is copied out of the AppImage first: if a window of this profile is already open, Chromium hands the
    # page to it and this process exits, which unmounts the AppImage it would otherwise be read from.
    CACHE.mkdir(parents=True, exist_ok=True)
    page = CACHE / 'board.html'
    shutil.copyfile(PAGE, page)
    os.execv(exe, [exe, '--app=' + page.as_uri(), '--user-data-dir=' + str(CACHE / 'chromium'), '--class=' + APP_ID,
                   '--window-size=1440,900', '--no-first-run', '--no-default-browser-check', '--disable-sync',
                   '--disable-background-networking', '--disable-component-update', '--disable-domain-reliability',
                   '--disable-breakpad', '--disable-client-side-phishing-detection',
                   '--disable-features=Translate,MediaRouter,OptimizationHints'])


def webkit():
    import gi
    gi.require_version('Gtk', '3.0')
    gi.require_version('Gdk', '3.0')
    gi.require_version('WebKit2', '4.1')
    from gi.repository import Gdk, GLib, Gtk, WebKit2
    return Gdk, GLib, Gtk, WebKit2


def make_view(WebKit2):
    """A web view whose storage lives in ~/.local/share and ~/.cache under the app's own name."""
    for d in (DATA, CACHE):
        d.mkdir(parents=True, exist_ok=True)
    ctx = WebKit2.WebContext.new_with_website_data_manager(
        WebKit2.WebsiteDataManager(base_data_directory=str(DATA), base_cache_directory=str(CACHE)))
    ctx.set_cache_model(WebKit2.CacheModel.DOCUMENT_VIEWER)
    view = WebKit2.WebView.new_with_context(ctx)
    s = view.get_settings()
    s.set_enable_developer_extras('--inspect' in sys.argv)
    s.set_enable_write_console_messages_to_stdout(True)
    return view


def run_window():
    Gdk, GLib, Gtk, WebKit2 = webkit()
    GLib.set_prgname(APP_ID)
    GLib.set_application_name(TITLE)
    Gdk.set_program_class(APP_ID)
    win = Gtk.Window(title=TITLE)
    if ICON.exists():
        win.set_icon_from_file(str(ICON))
    disp = Gdk.Display.get_default()
    area = (disp.get_primary_monitor() or disp.get_monitor(0)).get_workarea()
    win.set_default_size(min(1600, int(area.width * .9)), min(1000, int(area.height * .9)))
    win.set_position(Gtk.WindowPosition.CENTER)
    view = make_view(WebKit2)
    if '--inspect' not in sys.argv:
        view.connect('context-menu', lambda *a: True)   # no Back / Reload / Inspect menu on right click

    def policy(v, decision, kind):
        # Stay on the app's own pages; any web link opens in the normal browser instead.
        if kind in (WebKit2.PolicyDecisionType.NAVIGATION_ACTION, WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION):
            uri = decision.get_navigation_action().get_request().get_uri()
            if not uri.startswith('file:'):
                decision.ignore()
                if uri.startswith(('http:', 'https:')):
                    Gtk.show_uri_on_window(win, uri, Gdk.CURRENT_TIME)
                return True
        return False

    full = [False]

    def key(w, e):
        ctrl = e.state & Gdk.ModifierType.CONTROL_MASK
        if e.keyval == Gdk.KEY_F11:
            (win.unfullscreen if full[0] else win.fullscreen)()
            return True
        if ctrl and e.keyval in (Gdk.KEY_q, Gdk.KEY_w):
            win.close()
            return True
        if ctrl and e.keyval == Gdk.KEY_r:
            view.reload()
            return True
        return False   # everything else goes to the page (the calculator's own keyboard keys)

    view.connect('decide-policy', policy)
    win.connect('window-state-event', lambda w, e: full.__setitem__(0, bool(e.new_window_state & Gdk.WindowState.FULLSCREEN)))
    win.connect('key-press-event', key)
    win.connect('destroy', Gtk.main_quit)
    win.add(view)
    view.load_uri(PAGE.as_uri())
    win.show_all()
    view.grab_focus()
    Gtk.main()


def offscreen(steps):
    """Load pages in an off-screen window one after another. Each step is (page, wait_ms, js, done(text) -> bool);
    the JS result is polled every half second until done() says so. Returns the list of JS results."""
    Gdk, GLib, Gtk, WebKit2 = webkit()
    win = Gtk.OffscreenWindow()
    view = make_view(WebKit2)
    view.get_user_content_manager().add_script(WebKit2.UserScript(
        "window.__errs = []; addEventListener('error', (e) => __errs.push(e.message));",
        WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, None, None))
    win.add(view)
    win.set_default_size(1440, 900)
    win.show_all()
    out, todo = [], list(steps)

    def next_page():
        if not todo:
            Gtk.main_quit()
            return
        page, wait, js, done = todo[0]
        view.load_uri(page.as_uri())

        def loaded(v, ev):
            if ev == WebKit2.LoadEvent.FINISHED:
                v.disconnect(hid[0])
                GLib.timeout_add(wait, poll)
        hid = [view.connect('load-changed', loaded)]

    def poll():
        page, wait, js, done = todo[0]
        view.evaluate_javascript(js, -1, None, None, None, got, None)
        return False

    def got(v, res, _):
        page, wait, js, done = todo[0]
        try:
            text = v.evaluate_javascript_finish(res).to_string()
        except GLib.Error as e:
            text = 'ERROR ' + e.message
        if not done(text, view):
            GLib.timeout_add(500, poll)
            return
        out.append(text)
        todo.pop(0)
        next_page()

    GLib.timeout_add(180000, Gtk.main_quit)
    next_page()
    Gtk.main()
    return out


def selftest():
    state = "JSON.stringify({errors: __errs, title: document.title, gates: MC.counts.gates, cells: MC.counts.ffs, clocks: MC.clocks})"
    res = offscreen([(TESTS, 200, "document.getElementById('out').textContent", lambda t, v: not t.startswith('running')),
                     (PAGE, 3000, state, lambda t, v: True)])
    if len(res) < 2:
        print('timed out')
        return 1
    print(res[0])
    try:
        b = json.loads(res[1])
    except ValueError:
        print('board page: ' + res[1])
        return 1
    ok = res[0].startswith('ALL PASS') and not b['errors'] and b['clocks'] > 0
    print(f"{'PASS' if not b['errors'] and b['clocks'] > 0 else 'FAIL'} board page \"{b['title']}\" runs: "
          f"{b['gates']} gates, {b['cells']} register cells, {b['clocks']} clocks in its first 3 s"
          + (' · errors: ' + '; '.join(b['errors']) if b['errors'] else ''))
    return 0 if ok else 1


def snapshot(path):
    Gdk, GLib, Gtk, WebKit2 = webkit()
    shot = []

    def take(text, view):
        if shot:
            return bool(shot[0])

        def fin(v, res, _):
            surf = v.get_snapshot_finish(res)
            surf.write_to_png(path)
            shot[0] = True
        shot.append(False)
        view.get_snapshot(WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE, None, fin, None)
        return False
    offscreen([(PAGE, 4000, 'document.title', take)])
    print('wrote', path)
    return 0


def main():
    args = sys.argv[1:]
    if '-h' in args or '--help' in args:
        print(__doc__)
        return 0
    if '--selftest' in args:
        return selftest()
    if '--snapshot' in args:
        return snapshot(args[args.index('--snapshot') + 1])
    if '--chromium' in args:
        run_chromium()
        tell('Neither Chromium nor Google Chrome is installed.')
        return 1
    try:
        webkit()
    except (ImportError, ValueError):
        run_chromium()
        tell(f'{TITLE} needs WebKitGTK for Python (or Chromium):\n\n    sudo apt install python3-gi gir1.2-webkit2-4.1')
        return 1
    run_window()
    return 0


if __name__ == '__main__':
    sys.exit(main())

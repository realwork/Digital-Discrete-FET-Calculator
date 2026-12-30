# Digital Discrete FET Calculator

**[Run it in your browser](https://realwork.github.io/Digital-Discrete-FET-Calculator/)**: nothing to download or install.

The 1972 HP-35, the first scientific pocket calculator, rebuilt gate by gate from its patent
([US 4,001,569](https://patents.google.com/patent/US4001569A/en)) and running HP's own program. The whole machine is drawn
as one circuit board you can zoom into while it calculates, down to every transistor. Press the keys and watch the ones
and zeros move through the registers and the adder. The board you see here is called Discrete HP35.

![The keys and digits, with the adder and register A lighting up beside them](pictures/discrete_hp35_keys_and_display.png)

- 2,554 gates, 760 register cells and 4,429 diodes, about 40,600 transistors in all
- No chips anywhere: only single transistors, diodes, resistors and LEDs, every pin wired
- Works as an HP-35: type `355` `ENTER` `113` `÷` and it answers 3.14159292

It is a simulation and a drawing. No such board has been built.

## Run it

| Your computer | File | How |
|---|---|---|
| Any, or a phone | [The web page](https://realwork.github.io/Digital-Discrete-FET-Calculator/) | Click the link. |
| Windows, Mac or Linux | [`Discrete-HP35.html`](Discrete-HP35.html) | Open the link, click **Download raw file**, then double-click the file. It opens in your web browser, with nothing to install and no internet needed. |
| Linux | [`Discrete-HP35-x86_64.AppImage`](Discrete-HP35-x86_64.AppImage) | Download it, make it executable (`chmod +x`), then double-click. It needs `python3-gi` and `gir1.2-webkit2-4.1`. |

It has been tested on Linux in Chromium, Firefox and WebKit, not yet on a real Windows PC or Mac.

**Using it:** drag to move, scroll or pinch to zoom, and click a key on the board to press it. The **User interface**
button shows the keys and digits, with the adder beside them on a wide screen. **Lights**, **Traces**, **Gates** and
**Labels** switch each layer on and off.

![The whole board: user interface, arithmetic chip, timing chip and the three ROMs](pictures/discrete_hp35_whole_board.png)

## The first version

HP-35 Patent Rebuild is the same machine on an earlier board layout, with the copper traces lighting up:
[`HP35-Patent-Rebuild-x86_64.AppImage`](HP35-Patent-Rebuild-x86_64.AppImage) for Linux, and
[`HP35-Patent-Rebuild-Windows.zip`](HP35-Patent-Rebuild-Windows.zip) for Windows (unzip it, then double-click
`HP-35 Patent Rebuild.cmd`).

## How it is made

| Path | What |
|---|---|
| `hp35/machine.js` | the HP-35 at gate level |
| `hp35/model.py` | a simpler model of the same machine, which the gates are checked against |
| `hp35/rom_*.obj` | HP's program: the first 1972 version and the later one with its bugs fixed |
| `hp35/board_src.html`, `logic/board.js` | the first version's page, and the code that places the parts, routes the wires and draws the board |
| `hp35/discrete.js`, `hp35/build2.py` | what Discrete HP35 changes |
| `logic/design.js`, `logic/views.js` | the gate simulator and shared parts, from a larger calculator project |
| `hp35/DESIGN.md` | design notes |

```bash
python3 hp35/build.py            # the first version's pages and the tests
python3 hp35/build2.py           # Discrete HP35
hp35/app/build_discrete.sh         # the web file and the AppImage (needs appimagetool and Pillow)
```

Open `hp35/test.html` after building to run the tests: the gates are compared with the model after each of 41 keys.

## Credits and license

- **Rob Weinstein** worked out the HP-35's chips from the patent in
  ["Patently Obvious"](https://gitlab.com/robweinstein/patently-obvious). Parts of this machine are adapted from it.
- **Hewlett-Packard** wrote the calculator's program. **Tony Nixon** and **Peter Monta** recovered the two versions here.
- This project's own code is under the [MIT license](LICENSE). See [THIRD-PARTY.md](THIRD-PARTY.md) for the rest.

Built with the help of Claude Code. Not made or endorsed by HP.

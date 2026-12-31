# HP-35 rebuilt from its patent (software only)

The aim: rebuild the calculator as the real 1972 HP-35, from US patent 4,001,569.

## Sources
- US 4,001,569 (Google Patents).
- Rob Weinstein, "Patently Obvious" (gitlab.com/robweinstein/patently-obvious): Verilog of every HP-35 chip worked out
  from the patent, built and tested as a hardware replica. OpenBSD license; the notice is at the top of hp35/machine.js.
- The program: HP's original ROM code. `rom_hp35_fixed.obj` (later, bug-fixed version, from Tony Nixon via the HP
  Museum forum, as collected by Weinstein) is what is built in; `rom_hp35_1972.obj` (Peter Monta's dump of the first
  version, with the e^(ln 2.02) bug) can be built instead: `python3 hp35/build.py rom_hp35_1972.obj`.
  Weinstein's notes cite Eric Smith's analysis that HP calculator microcode before 1984 carried no copyright notice.

## Machine (hp35/machine.js)
- Control & Timing chip 16: system counter 42 (7-state LFSR × 8), timing decodes, keyboard scanner, 28-bit
  address/return/status shift register, address buffer 68, pointer 44 with pointer word select, adder/subtractor 64,
  carry flip-flop 66, status-bit counter, microprogrammed controller 46 as a one-hot state machine (Weinstein's states).
- ROM chips 0-2: sync counter 72, address register 74, 256×10 diode array (16 word lines × 160 bit lines), Is register
  76, ROE flip-flop 70 (ROM select), word-select register 80 and decoder 82. The array is four blocks (word-line
  decoder, column decoder, diode array, column selector) so the board draws the diode grid with its word lines wired.
- Board LED digits are lit from what the last full scan showed (`ledHeld` in board_src.html), as the eye sees a
  multiplexed display; the instantaneous state alone is dark nearly all the time.
- Arithmetic & Register chip 20: registers A-F, M (56-bit rings), holding registers, Is buffer/register, instruction
  decoder 92 (table from Weinstein), serial decimal adder 84, display buffer/decoder 94/96 with the A-E time-shared lines.
- Display unit 14: anode driver (bit-time version of the inductive segment drive), cathode driver (15 positions, the
  decimal point gets its own), 15 LED digits. Keyboard: 8×5 matrix scanned by the C&T chip.
- Storage bits are 'FF' register cells (edge-triggered, simulated as one block: the HP-35's dynamic MOS shift-register
  stages); 2,554 gates, 760 cells, 4,429 diodes. ~28,000 clocks/s; the real one ran ~200,000 (sin ≈ 2,500 words).
- Column selector (each ROM): per output bit, an AND gate per column and a diode from each onto the bit's output
  line with a pull-down (a diode wired-OR, as diode ROMs do it); until 2026-11-09 it was an OR-gate tree.

## The board drawing (logic/board.js, shared with the other boards)
Drawn as a buildable board: no IC packages, every pad on copper, power down vias to the inner 5 V and 0 V planes,
fed from J1 (5 V DC in, bulk capacitor) in the top-right corner. Each register cell is the six-NAND edge-triggered
D flip-flop of a 74HC74 (32 transistors in one row, 34 with the extra clock inverter of a falling-edge cell), with
clock and clear routed to it and an LED + 1 kΩ on Q; its internal nodes are shown from D, clock, clear and the stored
bit. 40,644 transistors in all. Keys are tactile switches to 5 V with 10 kΩ pull-downs; RUN/STEP is a slide switch
between 5 V and 0 V; the clock is a Pierce crystal oscillator; power-on reset is an RC and an inverter. Wires that
are not going to the next column run on bus rows above the parts and drop beside their column, so none crosses a part.
Layout (2026-11-09, compacted): ports nothing outside uses are not drawn; very tall columns wrap into several; long rows
fold into bands read like text (left to right, then the next band below), with wires between bands in the horizontal
channels between them and in a spine down each side; tracks in a channel are ordered so fans do not cross. Floorplan
hints in board_src.html: the top level in three lines (timing chip and ROM 0 / ROMs 1 and 2 / arithmetic chip and
display), the arithmetic chip's registers in three columns, the display as a row of digits, the column selector as a
grid (laySelector) fed by the diode array's bit lines in matching order. Board 23.1k x 17.5k units (was 114k x 14.7k).
Keyboard (HINTS.KEYBOARD.keypad, layKeypad): the 35 keys in the calculator's own arrangement (five across, ENTER two
wide, four across for the numbers), each with its AND gate and diode beside it; row lines in a channel above each row of
keys, column lines below. Key caps are plain; each key's name is printed in the silkscreen above it (KEYLABEL). A tap on
a board key presses it the way the panel does (pressKey: held 40 word times, so the scanner sees it); the board's STEP
button lights whenever STEP is pressed, and while running it says to switch to STEP first.
Typing ahead (2026-12-26, TYPED in logic/board.js, all four boards): keys go into a queue and each is held for its 40 word
times once the program is back in its key-wait loop, so none is lost however fast they come; the readout says how many
are waiting. The first key pressed during the opening example (30 sin) puts the machine back to just-switched-on first.

Wiring rules the router keeps to (2026-12-26, lay() / layMatrix / laySelector in logic/board.js), checked on every block:
every pin of a net is joined, no two nets touch on a layer or at a via, no trace crosses a part, and a gate input tied to
5 V or 0 V has its own short trace and a via to that plane. In the diode arrays the row line runs above its diodes with a
tap down to each one. An output that nothing uses is left open (13 on this board).

## Tests
- `python3 hp35/model.py` / hp35/model.py: instruction-level emulator (runs HP's ROM: 2+3, sin, ln, e^x, ...).
- `python3 hp35/make_trace.py && python3 hp35/build.py`, then hp35/test.html headless: gate machine vs model after
  every key (all 7 registers and the display) — 41 keys, all pass. hp35/dbg.html?n=N: word-by-word trace.

## Desktop app (AppImage)
`hp35/app/build_appimage.sh [rom file]` rebuilds the pages and writes `HP35-Patent-Rebuild-x86_64.AppImage` (about 1 MB)
in the top folder, then runs its self-test. The app is `hp35/app/hp35_app.py`: board.html in a window of its
own through the system's WebKitGTK (python3-gi, gir1.2-webkit2-4.1; nothing bundled, nothing fetched). The packed page
gets its own doctype and charset and loses the Google Fonts links (Liberation Sans/Serif stand in for Arimo/Tinos).
- `--selftest`: hp35/test.html plus a 3 s run of the board page, off screen. `--snapshot F`: PNG of the page.
- `--chromium`: Chromium/Chrome app mode with its own profile and background services off (used automatically when
  WebKitGTK is missing). WebKitGTK runs the gates at ~19,000-20,000 clocks/s, Chromium at ~27,000.
- In the window: F11 full screen, Ctrl+R start again, Ctrl+Q quit; storage under ~/.local/share and ~/.cache
  (hp35-patent-rebuild).
- Packing uses appimagetool (on the PATH, or named in APPIMAGETOOL). If hp35/app/runtime-x86_64 is there it is used,
  otherwise appimagetool fetches the AppImage runtime. The pages are packed by
  hp35/app/pack_pages.py, shared with the Windows build.

## Windows (zip)
`hp35/app/build_windows.sh [rom file]` writes `HP35-Patent-Rebuild-Windows.zip` (about 170 kB) in the top
folder: a folder HP35-Patent-Rebuild with board.html and test.html (packed as for the AppImage, plus the icon inside the
page for the window and taskbar), `HP-35 Patent Rebuild.cmd`, README.txt and this file. The .cmd opens board.html in
Microsoft Edge's app mode (built into Windows 10 and 11; Chrome if Edge is missing, else the usual browser) with its own
profile in %LOCALAPPDATA%\hp35-patent-rebuild and the same flags as `--chromium`. Nothing is installed or bundled. The
build checks the zip's own files: test.html in headless Chromium (Edge's engine), then the self-test in WebKitGTK. The
.cmd has not been run on Windows here (no Windows or Wine on this machine).

## Second version: Discrete HP35 (2026-12-26)
A new board next to the first one, not in place of it. `python3 hp35/build2.py` makes hp35/board2.html from
the finished hp35/board.html: it pastes in hp35/discrete.js after board.js and swaps a few lines (each swap checks how often
its text is found, so a change in the first version cannot slip past). The machine and its program are the same.
- Floorplan (FLOOR), first row: display over keyboard, the Arithmetic & Register chip, the Control & Timing chip; then
  ROMs 0 and 1; then ROM 2. The arithmetic is between the other two, to watch it work next to the keys.
- User interface: LED digits (three times the size) in one row, their segment gates stacked above them (layDigits), the
  drivers above those folded to the same width, the keyboard with keys three times the size centered right under them. The
  two blocks share a silkscreen outline and name, USER INTERFACE (display and buttons together;
  groupUI). It is drawing only, the machine has no such block; from afar the two go by that name, closer each shows its own.
- Arithmetic chip: control on top; below it, at the edge facing the keyboard and level with the digits and keys, register
  B, the adder (named ALU on this board) and register A; next to them the stack as it reads, T Z Y X from the top; then the
  display decoder and M. In A, B and C each gate stands just before the cell it feeds, so the bits run along one folded
  chain (chain()). Bands are chosen so the adder starts level with the digits and register A ends level with the last keys.
- The "User interface" button zooms to digits, keys, adder and register A on a wide screen, to digits and keys on a tall
  one, clear of the buttons however many rows they wrap onto (barFoot), and closes the cards that would cover them.
- Names of units go along their top edge once they are tall enough to watch, so they do not cover what is inside.
- LEDs: every gate and every register cell has one SMD LED with 1 kΩ at its output, lit while it puts out a 1. Its color
  is the kind of gate: AND/NAND green, OR/NOR yellow, XOR pink, NOT/buffer white, register cell red (and on the other
  machines orange for a named line: a switch, a bus, an answer). From far away the LED is all there is of a gate, at least
  2.4 pixels. One look for all of them, on every board; blue is kept for transistors and diodes. (led(), LEDS, LEDOF)
- Transistors: lit for a 1, nothing for a 0. Blue are the switched-on transistors of a gate that puts out a 1. (In CMOS
  half the transistors are on whatever happens; a dim blue for the others was tried and only confused.) Diodes likewise.
- Buttons: LEDs, Transistors and Labels start on, Traces (copper orange while it is 1) and Gates (symbols filled) start off.
- At "max" a frame ends one clock later in the word than the one before, so the bits are seen walking along the registers.
  The registers are therefore mid-rotation between frames: read numbers from `snapshot` or `shown`, never MC.regText().
- `hp35/app/build_discrete.sh` writes Discrete-HP35.html (any computer with a browser) and Discrete-HP35-x86_64.AppImage.
  Checked offline in Chromium, Firefox and WebKitGTK; not on a real Mac or Windows PC.

## Real boards, and phones (2026-12-30, for all four machines)
- Scale: 1 unit is 2.9 mm / 8, a SOT-23 as it is drawn. Traces are 0.27 mm wide, signal holes 0.65 mm across with their
  ring. Two copper sides; 5 V and 0 V are planes inside.
- `hp35/neaten.py` opens the built pages without their routes and lets `router.js` look for a better way for every trace, one
  after the other (A* on the lines that matter, clear of parts, names and outlines). It keeps a new way only when it is
  clearly shorter or has fewer corners, and writes `routes.json`, found again by the ends of the trace. Run it after any
  change of a floorplan, then build again; a trace whose ends have moved simply keeps its old way.
- `neat.js` (in the page) puts those ways in, chooses the side of the board for each run (across on top, down at the
  bottom, unless one side can carry the whole trace), puts a hole only where the side changes and cuts corners at 45°.
- Legs stand on the top side: `surface()` in discrete.js brings a trace up through a hole just before a leg.
- Checks: see the next section.
- Phones (`phone.js`, `phone.css`): the board takes the fingers itself, so the page never zooms. Where drawing is slow the
  finished picture is slid and stretched while fingers move and drawn anew when they rest. On a small screen the panel keeps
  only what is needed to use the machine, and the calculator takes the lower part of the screen, or the left one, with the
  board fitted into the rest (`room()`). Its key names stand on the keys there, to save height.
- `logic/fastsim.js` stands in for the inner loop of the simulator in all four machines (build2.fast()): flat tables, and all
  register cells on one clock line in one go. Every line was compared with the plain loop after each clock, on all four. The
  HP-35 runs 2 to 2.5 times faster with it. The first version keeps the plain loop.

## Real parts (2026-12-31, for all four machines)
Up to then the boards kept the rules of a board maker, but nobody had asked whether they would work. They would not have:
- The upper transistors were drawn as mirror images. A SOT-23 cannot be soldered in upside down: from above, with its pair of
  legs at the top, its gate is on the right and its source on the left. Every gate and every cell was wrong.
- The four legs of a push button are two pairs that are joined inside. The board joined the wrong ones, so every button was
  always pressed. The crystal oscillator, the power-on reset and the debounce had parts missing or in the wrong place.
- Digits and lights had no resistors; ready-made digits of that size need 8 V or more. They are rows of single LEDs now, each
  with 1 kΩ.
- In some places a trace changed sides without a hole, or two holes stood closer than a drill can make them.

What stands on the boards now (`realparts.js`, sizes in `footprints.json`, taken from KiCad's library):
- Transistors 2N7002 (N) and BSS84 (P), SOT-23, both 1 gate, 2 source, 3 drain. Supply capacitor 100 nF 0603 at every gate and
  cell. Gate LED 0805 with 1 kΩ 0603. Diodes SMA. Pull resistors 10 kΩ 2010.
- Digits and lights: PLCC-2 LEDs (3.4 × 3 mm), each with 1 kΩ. Buttons: Omron B3F-40xx (12 mm, two pegs) under a clear cap.
  Slide switches: C&K S102031MS02Q (not in KiCad's library, drawn from the maker's sheet). Connectors: pins 5.08 mm apart
  (Phoenix MSTBVA). Power: screw terminal and an electrolytic capacitor.
- An LED takes 2 to 3 mA. If all 3,811 of the HP-35 were lit at once that would be about 11 A at 5 V.
- Program memory: transistors with a floating gate are not sold one by one. To build that board one would solder a plain
  2N7002 where a 1 is and leave out those that are a 0, and then the program cannot be changed.
- The screen of the microcontroller is a ready-made one and drawn much bigger than such screens are.
- Size: JLCPCB makes four-layer boards up to about 100 × 60 cm, PCBWay up to about 110 × 56 cm (their pages, December 2026).
  The adder fits; the others would have to be cut into boards joined by connectors, which is not worked out.

Three checks, which share nothing but the list of the parts and their pads (`solder.js`):
1. `boardcheck.py`, one block of each kind: distances (at least 0.127 mm), shorts, copper across parts, every leg and pin on its
   own trace, every trace in one piece, no loose end.
2. `metercheck.py`, the whole board: follows the copper from leg to leg. Then it tries every gate and every flip-flop with all
   its inputs, transistor by transistor, and looks at each LED, resistor, capacitor, diode, button and switch.
3. `kicadcheck.py`, the whole board: writes `.kicad_pcb` files (parts, traces, holes, the 5 V and 0 V planes) and runs KiCad's design
   rule check with the limits of a cheap four-layer board. KiCad lists 499 loose ends at most and holds about four meters, so a
   big board is checked in pieces for distances and supply, and as a whole, made smaller, for all other traces.
   `kicadcheck.py --save board.kicad_pcb page.html` keeps the file, to open in KiCad.
Planted faults (a trace cut, two joined, a part moved, legs swapped, a hole left out) are found.

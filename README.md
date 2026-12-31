# Digital Discrete Processors

How a processor works, starting from a handful of transistors and ending with a computer that plays a game. Each machine
is a circuit board you can zoom into while it runs, from the whole board down to a single transistor, and watch the
ones and zeros move.

**[Run them in your browser](https://realwork.github.io/Digital-Discrete-Processors/)**: nothing to download or install.

<!-- series -->
| | Machine | What it is | |
|---|---|---|---|
| 1 | **4-bit adder** | Eight switches, four full adders and a row of lights. Set two numbers and watch the carry ripple along. Every processor has one of these at its heart. | [Run it](https://realwork.github.io/Digital-Discrete-Processors/Discrete-Adder.html) |
| 2 | **Tiny 8-bit computer** | A complete computer with 16 bytes of memory. Pick a program or write your own, then watch it run one step at a time. | [Run it](https://realwork.github.io/Digital-Discrete-Processors/Discrete-Computer.html) |
| 3 | **HP-35 calculator** | The first scientific pocket calculator, from 1972, rebuilt from its patent and running its own program. | [Run it](https://realwork.github.io/Digital-Discrete-Processors/Discrete-HP35.html) |
| 4 | **8-bit microcontroller** | Similar to the one in the first Arduinos: it speaks the same language and keeps its program in the same kind of memory. Play Snake on its screen, upload another program or write your own, and watch it think. | [Run it](https://realwork.github.io/Digital-Discrete-Processors/Discrete-Microcontroller.html) |
<!-- /series -->

There are no chips on the green boards: only single transistors, diodes, resistors, switches and LEDs, with every pin wired.
Every gate has an LED at its output: lit for a 1, dark for a 0. Its color is the kind of gate: green for AND, yellow for
OR, pink for XOR, white for NOT, red for a memory cell, orange for a named line such as a bus. Transistors passing on a 1
shine blue.

They work on a phone too: pinch to zoom, drag to look around, tap a block to go to it, tap twice to zoom in, and tap with
two fingers to zoom out.

![The adder, the HP-35 and Snake on a phone, each with its board above the controls](pictures/discrete_on_a_phone.png)

The boards follow the rules of a real circuit board: copper on two sides with a 5 V and a 0 V layer between them, traces a
quarter of a millimeter wide with room around them, holes where a trace changes sides, no trace across a part, and every
trace goes somewhere. The parts are ones you can buy, at their real size and with their legs where the real ones have them:
2N7002 and BSS84 transistors, SMD LEDs each with its own resistor, 12 mm push buttons, slide switches. Three programs check
every board, each in its own way: one looks at distances, one follows the copper from leg to leg like a meter and asks
whether each transistor does what its gate needs, and [KiCad](https://www.kicad.org), which people design real boards with,
goes over the finished board.

They are simulations and drawings all the same: none has been built. With parts this size they would be big: 87 × 55 cm for
the adder, which a board maker can still make in one piece, 2.8 × 2.1 m for the computer, 5.6 × 3 m for the microcontroller
and 8.4 × 6.4 m for the HP-35, which would have to be made as many boards joined by connectors. They are made for teaching,
and free to use.

## 4-bit adder

Two numbers go in on eight switches, four full adders add them, and the answer comes out on five lights. A column for
each bit, as on paper, with the carry crossing to the left. 20 gates, 168 transistors.

The switches and lights speak binary. The green board is the machine and holds nothing but its parts; to the right of it
stands the same in everyday numbers, with how to read the lights.

![The adder working out 6 + 7 = 13](pictures/discrete_adder.png)

- Flip the switches on the board, or use the + and − buttons
- **Slow motion** lets a change through one gate at a time. Try 15 + 1, where the carry runs through every column
- **One column** zooms in until you see the transistors of a single full adder

## Tiny 8-bit computer

A complete computer: 16 bytes of memory, two registers, an adder and eleven instructions. Everything meets on one bus of
eight lines, a column for each bit, and every register is a row hanging on it. 8,929 transistors and 312 diodes. Beside
the board every row of lights is also given as an everyday number.

![The computer adding 28 and 14](pictures/discrete_computer.png)

- Pick a program: add, multiply, count, the Fibonacci numbers, doubling. Or choose a line in the list and type your own
- **Step** moves the clock on by one tick and the panel says in words what just moved where. **Instruction** goes on to
  the next instruction, and **Run** keeps going, from one step at a time to thousands a second
- **Bus** outlines the block that puts its byte on the bus and the one that takes it
- The switches on the board work too: slide PROGRAM to 1, set an address and a byte, press WRITE

| | |
|---|---|
| `LDA n` | A = the byte at address n |
| `ADD n` / `SUB n` | A = A plus / minus the byte at n |
| `STA n` | the byte at n = A |
| `LDI n` | A = n |
| `JMP n` | go on from address n |
| `JC n` / `JZ n` | jump if the last sum carried / if the last answer was 0 |
| `OUT` / `HLT` / `NOP` | show A / stop / do nothing |

## 8-bit microcontroller

An 8-bit microcontroller similar to the one in the first Arduinos. The big green board is the microcontroller: processor,
registers, memory, ports, timer and clock, 36,074 transistors and 980 diodes, all of which would be one chip on an
Arduino. Two things are plugged into it with ribbon cables: a small board with four buttons, and an LCD screen, which is a
ready-made module and the only thing here that is not built from single parts.

![Snake on the screen, the processor in the middle of an instruction, and the memories in hex beside the board](pictures/discrete_microcontroller.png)

**The program is not part of the circuit.** It lies in flash memory, as in the ATmega328P: one transistor for each bit,
with a second gate that holds electrons for a 0 and none for a 1. It comes with Snake in it. Choose another program, or
press **Edit program** and write one, and **Upload** erases the memory and writes the new one through the programming
connector while you watch. There is room for 256 instructions.

| Program | |
|---|---|
| Snake | eat, grow, and keep off the walls |
| Blink | the first program most people run on an Arduino |
| Counter | counts the ticks of the timer in decimal |
| Ball | bounces off the edges of the screen |
| Draw | a pen you move with the buttons |
| Pattern | triangles inside triangles, each row made from the one above |

- Play with the arrow keys, W A S D, the buttons in the panel, or the four buttons on the board
- **Very slow**, **Slow**, **Normal** and **Fast** set the clock
- **Very slow**, **Step** and **Instruction** stop the rush: the program is listed with the line being carried out, and the
  panel says in words what it does and which numbers are on the buses
- **Hex** zooms to the right of the board, where the memories and registers stand as numbers. Each number is level with its
  own transistors: every row of the data memory has its byte beside it. The instructions the numbers mean are listed too
- **Bus** outlines the blocks that talk and listen, at **Very slow** and when stopped
- **Screen**, **Core**, **Program** and **Control** zoom to a part of the board. The small screen in the panel keeps the
  picture in view wherever you are

The instructions are part of the AVR language, that of the chip in the first Arduinos, with the same machine code, so
programs like these can be read by anyone who knows it. It is a small machine beside the real one, which has 131
instructions and 64 times the program memory. The circuit is not Atmel's or Microchip's. It was made for this board from
the published list of what each instruction does. The programs are the `.asm` files in
[`machines/microcontroller`](machines/microcontroller).

| | |
|---|---|
| `add` `sub` `and` `or` `eor` `mov` | two registers |
| `subi` `andi` `ori` `ldi` | a register and a number |
| `inc` `dec` `lsr` `lsl` `clr` `tst` | one register |
| `cp` `cpi` | compare, and remember only whether it was equal or less |
| `ld` `st` | read or write the byte that X points to |
| `in` `out` | the buttons and the timer, and the two digits on the screen |
| `rjmp` `ijmp` `breq` `brne` `brcs` `brcc` | go on somewhere else |

## HP-35 calculator

The 1972 HP-35, the first scientific pocket calculator, rebuilt gate by gate from its patent
([US 4,001,569](https://patents.google.com/patent/US4001569A/en)) and running HP's own program. Press the keys and watch
the ones and zeros move through the registers and the adder.

![The keys and digits, with the adder and register A lighting up beside them](pictures/discrete_hp35_keys_and_display.png)

- 2,554 gates, 760 register cells and 4,429 diodes, about 40,600 transistors in all
- Works as an HP-35: type `355` `ENTER` `113` `÷` and it answers 3.14159292

### Run it

| Your computer | File | How |
|---|---|---|
| Any computer or phone | [The web page](https://realwork.github.io/Digital-Discrete-Processors/Discrete-HP35.html) | Click the link. |
| Windows, Mac or Linux | [`Discrete-HP35.html`](Discrete-HP35.html) | Open the link, click **Download raw file**, then double-click the file. It opens in your web browser, with nothing to install and no internet needed. |
| Linux | [`Discrete-HP35-x86_64.AppImage`](Discrete-HP35-x86_64.AppImage) | Download it, make it executable (`chmod +x`), then double-click. It needs `python3-gi` and `gir1.2-webkit2-4.1`. |

It has been tested on Linux in Chromium, Firefox and WebKit, not yet on a real Windows PC or Mac.

**Using it:** drag to move, scroll or pinch to zoom, and click a key on the board to press it. The **User interface**
button shows the keys and digits, with the adder beside them on a wide screen. **LEDs**, **Transistors**,
**Traces**, **Gates** and **Labels** switch each layer on and off. **Registers** zooms to the right of the board, where the registers, the status
bits and HP's program stand as numbers.

![The whole board: user interface, arithmetic chip, timing chip and the three ROMs](pictures/discrete_hp35_whole_board.png)

### The first version

HP-35 Patent Rebuild is the same machine on an earlier board layout, with the copper traces lighting up:
[`HP35-Patent-Rebuild-x86_64.AppImage`](HP35-Patent-Rebuild-x86_64.AppImage) for Linux, and
[`HP35-Patent-Rebuild-Windows.zip`](HP35-Patent-Rebuild-Windows.zip) for Windows (unzip it, then double-click
`HP-35 Patent Rebuild.cmd`).

### How it is made

| Path | What |
|---|---|
| `hp35/machine.js` | the HP-35 at gate level |
| `hp35/model.py` | a simpler model of the same machine, which the gates are checked against |
| `hp35/rom_*.obj` | HP's program: the first 1972 version and the later one with its bugs fixed |
| `hp35/board_src.html`, `logic/board.js` | the first version's page, and the code that places the parts, routes the wires and draws the board |
| `hp35/discrete.js`, `hp35/build2.py` | what Discrete HP35 changes |
| `hp35/phone.js`, `hp35/phone.css` | fingers and small screens, for all four machines |
| `hp35/neaten.py`, `hp35/router.js`, `hp35/neat.js` | look for shorter, straighter ways for the traces of all four boards, and put them on two sides of copper |
| `logic/fastsim.js` | the simulator's inner loop, made quick enough for a phone |
| `hp35/realparts.js`, `hp35/solder.js`, `hp35/footprints.json` | the real parts: their sizes, their legs, and the little circuits made of them |
| `hp35/boardcheck.py` | first check: distances, shorts, copper across parts, loose ends |
| `hp35/metercheck.py` | second check: follows the copper from leg to leg and tests every gate, cell, LED, switch and button |
| `hp35/kicadcheck.py` | third check: writes every board as a KiCad board and runs KiCad's own check on it |
| `logic/design.js`, `logic/views.js` | the gate simulator and shared parts, from a larger calculator project |
| `hp35/DESIGN.md` | design notes |

```bash
python3 hp35/build.py            # the first version's pages and the tests
python3 hp35/build2.py           # Discrete HP35
python3 hp35/neaten.py           # new ways for the traces, needed after a change of the floorplan; then build again
python3 hp35/boardcheck.py       # are the boards still ones that could be made?
python3 hp35/metercheck.py       # does every part have its legs on the right traces?
python3 hp35/kicadcheck.py       # what does KiCad say? (needs KiCad; about five minutes)
hp35/app/build_discrete.sh         # the web file and the AppImage (needs appimagetool and Pillow)
```

Open `hp35/test.html` after building to run the tests: the gates are compared with the model after each of 41 keys.

## Credits and license

- **Rob Weinstein** worked out the HP-35's chips from the patent in
  ["Patently Obvious"](https://gitlab.com/robweinstein/patently-obvious). Parts of this machine are adapted from it.
- **Hewlett-Packard** wrote the calculator's program. **Tony Nixon** and **Peter Monta** recovered the two versions here.
- This project's own code is under the [MIT license](LICENSE). See [THIRD-PARTY.md](THIRD-PARTY.md) for the rest.

Built with the help of Claude Code. Not made or endorsed by HP.

## How the other machines are made

`machines/` has a folder for each: `machine.js` is the circuit and nothing else; its floorplan and its panel are in
`layout.js` and `page.js`. They run on the HP-35's own simulator and board drawing, and `route.js` lays the wires of the
microcontroller. `python3 machines/build.py` builds the pages, and `python3 series.py` updates the start page.

`python3 machines/test.py` checks the circuits (it needs Chromium or Chrome):

- the adder makes all its 256 sums
- the computer runs 400 random programs beside a model of what each instruction should do, compared after every one
- the microcontroller does the same with 20,000 random instructions, and its program memory is written, read back and
  erased through the connector
- it plays whole games beside a separate model of Snake: after every step the screen, the score and the snake in memory
  have to be the same; the other programs are checked against what they are meant to show

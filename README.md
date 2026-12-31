# Digital Discrete Processors

How a processor works, starting from a handful of transistors and ending with a computer that plays a game. Each machine
is one circuit board you can zoom into while it runs, from the whole board down to a single transistor, and watch the
ones and zeros move.

**[Run them in your browser](https://realwork.github.io/Digital-Discrete-Processors/)**: nothing to download or install.

<!-- series -->
| | Machine | What it is | |
|---|---|---|---|
| 1 | **4-bit adder** | Eight switches, four full adders and a row of lights. Set two numbers and watch the carry ripple along. Every processor has one of these at its heart. | [Run it](https://realwork.github.io/Digital-Discrete-Processors/Discrete-Adder.html) |
| 2 | **Tiny 8-bit computer** | A complete computer with 16 bytes of memory. Pick a program or write your own, then watch it run one step at a time. | [Run it](https://realwork.github.io/Digital-Discrete-Processors/Discrete-Computer.html) |
| 3 | **HP-35 calculator** | The first scientific pocket calculator, from 1972, rebuilt from its patent and running its own program. | [Run it](https://realwork.github.io/Digital-Discrete-Processors/Discrete-HP35.html) |
| 4 | **Snake machine** | A bigger processor that speaks the language of the chip in an Arduino, with a grid of lights for a screen. Play Snake while you watch it think. | [Run it](https://realwork.github.io/Digital-Discrete-Processors/Discrete-Snake.html) |
<!-- /series -->

There are no chips on these boards: only single transistors, diodes, resistors, switches and LEDs, with every pin wired.
Every gate has an LED at its output: lit for a 1, dark for a 0. Its colour is the kind of gate: green for AND, yellow for
OR, pink for XOR, white for NOT, red for a memory cell, orange for a named line such as a bus. Transistors passing on a 1
shine blue.
They are simulations and drawings; none has been built. They are made for teaching, and free to use.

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

## Snake machine

An 8-bit processor that plays Snake. The screen is 16 × 16 lights and each light has its own memory cell, so to the
processor the screen is just 32 more bytes of memory. The game is a grid of diodes that you can read off the board: 155
instructions, one to a column, with their words printed above them. 41,604 transistors and 2,516 diodes, every one of
them simulated while you play.

![The snake at 16 points, and the processor in the middle of an instruction](pictures/discrete_snake.png)

- Play with the arrow keys, W A S D, the buttons in the panel, or the four buttons on the board
- **Slow**, **Step** and **Instruction** stop the rush: the program is listed with the line being carried out, and the
  panel says in words what it does and which numbers are on the buses
- **Bus** outlines the blocks that talk and listen, at the slower speeds
- **Game**, **Core**, **Program** and **Control** zoom to a part of the board. The small screen in the panel keeps
  the game in view wherever you are
- Watch the memory: the snake lives there, one byte for each piece, and crawls down through it as it goes

The instructions are part of the AVR language, that of the chip in an Arduino, with the same machine code; the game is in
[`machines/snake/game.asm`](machines/snake/game.asm). The circuit is not Atmel's or Microchip's. It was made for this
board from the published list of what each instruction does.

| | |
|---|---|
| `add` `sub` `and` `or` `eor` `mov` | two registers |
| `subi` `andi` `ori` `ldi` | a register and a number |
| `inc` `dec` `lsr` | one register |
| `cp` `cpi` | compare, and remember only whether it was equal or less |
| `ld` `st` | read or write the byte that X points to |
| `in` `out` | the buttons, the timer and the score |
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
| Any, or a phone | [The web page](https://realwork.github.io/Digital-Discrete-Processors/Discrete-HP35.html) | Click the link. |
| Windows, Mac or Linux | [`Discrete-HP35.html`](Discrete-HP35.html) | Open the link, click **Download raw file**, then double-click the file. It opens in your web browser, with nothing to install and no internet needed. |
| Linux | [`Discrete-HP35-x86_64.AppImage`](Discrete-HP35-x86_64.AppImage) | Download it, make it executable (`chmod +x`), then double-click. It needs `python3-gi` and `gir1.2-webkit2-4.1`. |

It has been tested on Linux in Chromium, Firefox and WebKit, not yet on a real Windows PC or Mac.

**Using it:** drag to move, scroll or pinch to zoom, and click a key on the board to press it. The **User interface**
button shows the keys and digits, with the adder beside them on a wide screen. **LEDs**, **Transistors**,
**Traces**, **Gates** and **Labels** switch each layer on and off.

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

## How the other machines are made

`machines/` has a folder for each: `machine.js` is the circuit and nothing else; its floorplan and its panel are in
`layout.js` and `page.js`. They run on the HP-35's own simulator and board drawing, and `route.js` lays the wires of the
Snake machine. `python3 machines/build.py` builds the pages, and `python3 series.py` updates the start page. Change
`game.asm` and build again, and the diodes of the program move to match.

`python3 machines/test.py` checks the circuits (it needs Chromium or Chrome):

- the adder makes all its 256 sums
- the computer runs 400 random programs beside a model of what each instruction should do, compared after every one
- the Snake machine does the same with 20,000 random instructions, then plays whole games beside a separate model of
  Snake: after every step the lights, the score and the snake in memory have to be the same

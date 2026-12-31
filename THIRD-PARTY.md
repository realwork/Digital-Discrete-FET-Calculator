# Work by others in this project

The MIT license in `LICENSE` covers this project's own code. These parts belong to others.

## Rob Weinstein's HP-35 design
Parts of `hp35/machine.js`, and of every page and app built from it, are adapted from
["Patently Obvious"](https://gitlab.com/robweinstein/patently-obvious), under this license:

```
Copyright (c) 2022 Robert J. Weinstein

Permission to use, copy, modify, and distribute this software for any purpose with or without fee is hereby
granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING
ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL,
DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS,
WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE
OR PERFORMANCE OF THIS SOFTWARE.
```

## HP's calculator program
`hp35/rom_hp35_fixed.obj` and `hp35/rom_hp35_1972.obj` are the HP-35's original program, written by Hewlett-Packard. It is
not covered by this project's license. The copies come from "Patently Obvious", which credits Tony Nixon (the later,
bug-fixed version) and Peter Monta (the first version). Its notes cite Eric Smith's analysis that HP calculator
microcode from before 1984 carried no copyright notice.

## Sizes of parts
The pad positions and sizes in `hp35/footprints.json` are taken from the [KiCad footprint library](https://gitlab.com/kicad/libraries/kicad-footprints)
(CC-BY-SA 4.0 with an exception for boards designed with it).

## AppImage runtime
The two `.AppImage` files start with the [AppImage type 2 runtime](https://github.com/AppImage/type2-runtime), which has
its own licenses.

HP and HP-35 are names of their owners. This project is not made or endorsed by HP.

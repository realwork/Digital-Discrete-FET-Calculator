#!/usr/bin/env python3
"""Fills in the cards of the start page (index.html) and the table in README.md from the list below.   python3 series.py
A machine whose page file is there gets a picture and a link; one that is not there yet is shown as planned."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = 'https://realwork.github.io/Digital-Discrete-Processors/'
SERIES = [
    ('4-bit adder', 'Discrete-Adder.html', 'discrete_adder.png', 'Eight switches, four full adders and a row of lights. Set two numbers and watch the carry ripple along. Every processor has one of these at its heart.'),
    ('Tiny 8-bit computer', 'Discrete-Computer.html', 'discrete_computer.png', 'A complete computer with 16 bytes of memory. Pick a program or write your own, then watch it run one step at a time.'),
    ('HP-35 calculator', 'Discrete-HP35.html', 'discrete_hp35_whole_board.png', 'The first scientific pocket calculator, from 1972, rebuilt from its patent and running its own program.'),
    ('8-bit microcontroller', 'Discrete-Microcontroller.html', 'discrete_microcontroller.png', 'Similar to the one in the first Arduinos: it speaks the same language and keeps its program in the same kind of memory. Play Snake on its screen, upload another program or write your own, and watch it think.'),
]
cards, rows = [], []
for n, (name, page, pic, text) in enumerate(SERIES, 1):
    there = os.path.exists(os.path.join(HERE, page))
    art = f'<img src="pictures/{pic}" alt="The {name} circuit board">' if there else '<div class="soon-pic" aria-hidden="true">not built yet</div>'
    go = f'<a class="go" href="{page}">Run it</a>' if there else '<span class="wait">Coming next</span>' if not any('Coming next' in c for c in cards) else '<span class="wait">Planned</span>'
    cards.append(f'<li>{art}<div class="txt"><p class="step">Machine {n}</p><h2>{name}</h2><p>{text}</p>{go}</div></li>')
    rows.append(f'| {n} | **{name}** | {text} | ' + (f'[Run it]({SITE}{page})' if there else 'planned') + ' |')
def fill(path, a, b, body):
    p = os.path.join(HERE, path); s = open(p, encoding='utf-8').read()
    new, k = re.subn(re.escape(a) + '.*?' + re.escape(b), lambda m: a + '\n' + body + '\n' + b, s, count=1, flags=re.S); assert k == 1, path
    open(p, 'w', encoding='utf-8').write(new)
fill('index.html', '<ol>', '</ol>', '\n'.join(cards))
fill('README.md', '<!-- series -->', '<!-- /series -->', '| | Machine | What it is | |\n|---|---|---|---|\n' + '\n'.join(rows))
print('\n'.join(f'{n}. {s[0]}: ' + ('ready' if os.path.exists(os.path.join(HERE, s[1])) else 'planned') for n, s in enumerate(SERIES, 1)))

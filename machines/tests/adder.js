/* every sum the adder can make, set at once and one after another in a scrambled order */
const mc = new AdderMachine(); let r = 7;
for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) { mc.setTo(a, b); if (mc.sum() !== a + b) { BAD++; log(a, '+', b, 'gives', mc.sum()); } }
for (let k = 0; k < 2000; k++) { r = (r * 1103515245 + 12345) & 0x7fffffff; const a = (r >> 8) & 15, b = (r >> 14) & 15; mc.setTo(a, b); if (mc.sum() !== a + b) { BAD++; log(a, '+', b, 'gives', mc.sum()); } }
log('adder:', BAD ? BAD + ' WRONG' : 'all 256 sums right', '| parts with nothing driving them:', mc.floating.filter((n) => n !== 'GND').length);

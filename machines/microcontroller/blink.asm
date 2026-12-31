; Blink, the first program most people run on an Arduino.  Two dots take turns, each time the timer ticks.
.def tmp   = r16
.def keys  = r17
.def dots  = r18
.equ KEYS  = 0          ; read: bit 7 is the timer.  Write a 1 to clear it

start:  ldi  XL, 0x80           ; darken the screen, 32 bytes from address 0x80
        clr  tmp
clear:  st   X, tmp
        inc  XL
        cpi  XL, 0xA0
        brne clear
        ldi  dots, 0b00011000   ; two dots side by side
        ldi  XL, 0x8E           ; the row they are in

loop:   st   X, dots            ; show them
        ldi  tmp, 0b00111100    ; turn four dots over for the next time
        eor  dots, tmp
wait:   in   keys, KEYS         ; wait for the timer
        andi keys, 0x80
        breq wait
        out  KEYS, keys         ; seen: clear it
        rjmp loop

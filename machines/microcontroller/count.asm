; Counter.  Counts the ticks of the timer in decimal, and fills the screen with a dot for each.
.def tmp   = r16
.def keys  = r17
.def num   = r18        ; what the two digits show
.def dots  = r19
.equ KEYS  = 0          ; read: bit 7 is the timer.  Write a 1 to clear it
.equ PORT  = 1          ; the two digits above the screen

start:  ldi  XL, 0x80           ; darken the screen
        clr  tmp
clear:  st   X, tmp
        inc  XL
        cpi  XL, 0xA0
        brne clear
        ldi  XL, 0x80           ; begin at the top left
        clr  num
        clr  dots

loop:   out  PORT, num
wait:   in   keys, KEYS         ; wait for the timer
        andi keys, 0x80
        breq wait
        out  KEYS, keys

        inc  num                ; one more
        mov  tmp, num
        andi tmp, 0x0F
        cpi  tmp, 10
        brne tens
        subi num, -6            ; after 9 comes 10, not A
tens:   cpi  num, 0xA0
        breq start              ; after 99 all over again

        lsl  dots               ; one more dot in this byte of the screen
        inc  dots
        st   X, dots
        cpi  dots, 0xFF
        brne loop
        clr  dots               ; the byte is full: on to the next one
        inc  XL
        rjmp loop

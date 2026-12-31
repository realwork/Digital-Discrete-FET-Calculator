; Ball.  It flies across the screen and bounces off the edges.  The digits count the bounces.
.def tmp   = r16
.def keys  = r17
.def x     = r18        ; column, 0 to 15
.def y     = r19        ; row, 0 to 15
.def dx    = r20        ; how far it goes at each step: 1, or 255 for one back
.def dy    = r21
.def hits  = r22
.def mask  = r23
.def n     = r24
.equ KEYS  = 0          ; read: bit 7 is the timer.  Write a 1 to clear it
.equ PORT  = 1          ; the two digits above the screen

start:  ldi  XL, 0x80           ; darken the screen
        clr  tmp
clear:  st   X, tmp
        inc  XL
        cpi  XL, 0xA0
        brne clear
        ldi  x, 3
        ldi  y, 7
        ldi  dx, 1
        ldi  dy, 1
        clr  hits

; ---- draw the ball: the row is two bytes, the column says which one and which bit
draw:   out  PORT, hits
        mov  XL, y
        lsl  XL
        ori  XL, 0x80
        mov  n, x
        cpi  n, 8
        brcs left
        inc  XL                 ; the right half of the screen
left:   andi n, 7
        ldi  mask, 1
        breq put
shift:  lsl  mask
        dec  n
        brne shift
put:    st   X, mask

wait:   in   keys, KEYS         ; wait for the timer
        andi keys, 0x80
        breq wait
        out  KEYS, keys
        clr  tmp                ; take the ball away
        st   X, tmp

; ---- one step: at an edge the direction turns round
        cpi  x, 15
        brne notr
        ldi  dx, 255
        inc  hits
notr:   cpi  x, 0
        brne notl
        ldi  dx, 1
        inc  hits
notl:   cpi  y, 15
        brne notb
        ldi  dy, 255
        inc  hits
notb:   cpi  y, 0
        brne nott
        ldi  dy, 1
        inc  hits
nott:   add  x, dx
        add  y, dy
        mov  tmp, hits          ; keep the count decimal
        andi tmp, 0x0F
        cpi  tmp, 10
        brcs small
        subi hits, -6
small:  cpi  hits, 0xA0
        brcs draw
        clr  hits
        rjmp draw

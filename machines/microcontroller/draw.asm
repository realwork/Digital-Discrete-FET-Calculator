; Draw.  The arrows move a pen, and it leaves a line.  Draw over a line to rub it out.
.def tmp   = r16
.def keys  = r17
.def pos   = r18        ; where the pen is: row and column
.def mask  = r19
.def row   = r20
.def n     = r21
.equ KEYS  = 0          ; read: bits 0-3 the buttons, 1 up, 2 down, 4 left, 8 right

start:  ldi  tmp, 0x8F          ; forget old key presses
        out  KEYS, tmp
        ldi  XL, 0x80           ; darken the screen
        clr  tmp
clear:  st   X, tmp
        inc  XL
        cpi  XL, 0xA0
        brne clear
        ldi  pos, 0x77

; ---- turn the dot under the pen over
dot:    mov  XL, pos            ; which byte of the screen: the row, and which half
        lsr  XL
        lsr  XL
        lsr  XL
        ori  XL, 0x80
        ldi  mask, 1            ; which bit of it
        mov  n, pos
        andi n, 7
        breq there
shift:  lsl  mask
        dec  n
        brne shift
there:  ld   row, X
        eor  row, mask
        st   X, row

; ---- wait for a button, then move
wait:   in   keys, KEYS
        andi keys, 0x0F
        breq wait
        out  KEYS, keys
        mov  tmp, keys
        andi tmp, 1
        breq noup
        subi pos, 0x10          ; up is one row back
noup:   mov  tmp, keys
        andi tmp, 2
        breq nodown
        subi pos, -0x10
nodown: mov  tmp, keys
        andi tmp, 4
        breq noleft
        dec  pos
noleft: andi keys, 8
        breq dot
        inc  pos
        rjmp dot

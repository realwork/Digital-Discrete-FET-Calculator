; Pattern.  Every row is made from the one above: a dot is dark if just one of its two upper neighbours is.
; One dot at the top is enough to make triangles inside triangles.  Press any button to start again.
.def tmp   = r16
.def keys  = r17
.def a     = r18        ; the left half of a row (its columns 0 to 7)
.def b     = r19        ; the right half
.def ra    = r20        ; the same, moved to the right by one
.def rb    = r21
.def la    = r22        ; and moved to the left
.def lb    = r23
.equ KEYS  = 0

start:  ldi  tmp, 0x8F
        out  KEYS, tmp
        ldi  XL, 0x80           ; darken the screen
        clr  tmp
clear:  st   X, tmp
        inc  XL
        cpi  XL, 0xA0
        brne clear
        clr  a
        ldi  b, 1               ; one dot, near the middle
        ldi  XL, 0x80

row:    st   X, a               ; show this row
        inc  XL
        st   X, b
        inc  XL
wait:   in   keys, KEYS         ; wait for the timer
        cpi  keys, 0
        breq wait
        out  KEYS, keys
        cpi  keys, 0x80
        brne start              ; it was a button
        cpi  XL, 0xA0
        breq start              ; the screen is full

        mov  ra, a              ; to the right: bit 7 of a goes on into b
        mov  rb, b
        lsl  rb
        lsl  ra
        brcc nor
        inc  rb
nor:    mov  la, a              ; to the left: bit 0 of b goes on into a
        mov  lb, b
        lsr  la
        lsr  lb
        brcc nol
        ori  la, 0x80
nol:    mov  a, ra
        eor  a, la
        mov  b, rb
        eor  b, lb
        rjmp row

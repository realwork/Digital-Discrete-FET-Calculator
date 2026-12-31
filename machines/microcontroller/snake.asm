; Snake.  Plain AVR assembly, the language of the chip in the first Arduinos.
; The screen has 16 x 16 dots.  A place on it is one byte: the row in the first hex digit, the column in the second.
; Memory:  0x40-0x7F  the snake, one byte for each piece, used round and round
;          0x80-0x9F  the screen, two bytes to a row, one bit to a dot

.def dir   = r16        ; the way the snake goes: 1 up, 2 down, 4 left, 8 right
.def next  = r17        ; the way the player asked for
.def head  = r18        ; where the head is
.def food  = r19        ; where the food is
.def score = r20        ; two decimal digits
.def rnd   = r21        ; counts while the game waits, so nobody knows its value
.def pos   = r22
.def tmp   = r23
.def mask  = r24
.def row   = r25
.def headp = r27        ; where in memory the head was written
.def tailp = r28        ; where in memory the tail was read
.def keys  = r29
.equ KEYS  = 0          ; read: bits 0-3 the buttons, bit 7 the timer.  Write a 1 to clear one
.equ SCORE = 1

; ---- a new game
start:  ldi  tmp, 0x8F          ; forget old key presses
        out  KEYS, tmp
        ldi  XL, 0x40           ; empty the memory, darken the screen
        ldi  tmp, 0
clear:  st   X, tmp
        inc  XL
        cpi  XL, 0xA0
        brne clear
        ldi  score, 0
        out  SCORE, score
        ldi  headp, 0x7F
        ldi  tailp, 0x7F
        ldi  head, 0x83         ; three pieces to begin with
three:  inc  head
        ldi  ZL, three2
        rjmp push
three2: cpi  head, 0x86
        brne three
        ldi  dir, 8
        ldi  next, 8
        ldi  mask, 0

; ---- put the food somewhere dark
newfood: subi rnd, -37
        mov  food, rnd
        cpi  score, 0           ; the first one is easy: ahead of the snake
        brne food1
        andi food, 0x73         ; and four dots or more from every wall
        subi food, -0x48
food1:  mov  pos, food
        ldi  ZL, food2
        rjmp flip
food2:  brne placed
        mov  pos, food          ; that place was lit: put it back and try another
        ldi  ZL, newfood
        rjmp flip
placed: cpi  score, 0
        brne wait
ready:  inc  rnd                ; a new game waits for the first key
        in   keys, KEYS
        andi keys, 0x0F
        breq ready

; ---- wait for the timer, and look at the keys meanwhile
wait:   inc  rnd
        in   keys, KEYS
        mov  tmp, keys
        andi tmp, 0x0F
        breq nokey
        out  KEYS, tmp
        mov  pos, tmp           ; two buttons at once do not count
        dec  pos
        and  pos, tmp
        brne nokey
        mov  pos, tmp           ; straight back is not allowed
        or   pos, dir
        cpi  pos, 3
        breq nokey
        cpi  pos, 12
        breq nokey
        mov  next, tmp
nokey:  andi keys, 0x80
        breq wait
        out  KEYS, keys
        mov  pos, food          ; the food blinks
        ldi  ZL, step
        rjmp flip

; ---- one step; the edge of the screen is a wall
step:   mov  dir, next
        mov  pos, head
        cpi  dir, 1
        breq up
        cpi  dir, 2
        breq down
        cpi  dir, 4
        breq left
        inc  head
        mov  tmp, head
        andi tmp, 0x0F
        breq wall
        rjmp moved
left:   mov  tmp, head
        andi tmp, 0x0F
        breq wall
        dec  head
        rjmp moved
up:     subi head, 0x10
        brcs wall
        rjmp moved
down:   subi head, 0xF0
        brcc wall

moved:  cp   head, food
        breq eat
        inc  tailp              ; the last piece goes dark
        andi tailp, 0x7F
        ori  tailp, 0x40
        mov  XL, tailp
        ld   pos, X
        ldi  tmp, 0             ; and out of the memory too
        st   X, tmp
        ldi  ZL, tail2
        rjmp flip
tail2:  ldi  ZL, head2          ; and a new one lights up in front
        rjmp push
head2:  breq dead               ; it was lit already: the snake bit itself
        rjmp wait

; ---- the food is eaten: the tail stays, so the snake grows
eat:    inc  score
        mov  tmp, score
        andi tmp, 0x0F
        cpi  tmp, 10
        brne eat2
        subi score, -6          ; 9 + 1 is 10, not A
eat2:   out  SCORE, score
        ldi  ZL, eat3
        rjmp push
eat3:   brne eat4
        mov  pos, head          ; the food was lit just then: light it again
        ldi  ZL, eat4
        rjmp flip
eat4:   cpi  score, 0x60        ; the memory is full: you have won
        breq dead
        rjmp newfood

; ---- the game is over: the head blinks until a key is pressed
wall:   mov  head, pos
dead:   ldi  dir, 6
over:   in   keys, KEYS
        cpi  dir, 0
        brne over2
        mov  tmp, keys
        andi tmp, 0x0F
        breq over2
        rjmp start              ; too far away for a branch
over2:  andi keys, 0x80
        breq over
        ldi  tmp, 0x80
        cpi  dir, 0
        breq over3
        dec  dir
        ldi  tmp, 0x8F
over3:  out  KEYS, tmp
        mov  pos, head
        ldi  ZL, over
        rjmp flip

; ---- write the head down as the newest piece, then light it
push:   inc  headp
        andi headp, 0x7F
        ori  headp, 0x40
        mov  XL, headp
        st   X, head
        mov  pos, head
; ---- turn the dot at pos over; afterwards Z = 1 if it is now dark.  Goes back to where Z points
flip:   mov  XL, pos
        lsr  XL
        lsr  XL
        lsr  XL
        ori  XL, 0x80
        ldi  mask, 1
        andi pos, 7
        breq flip2
flip1:  add  mask, mask
        dec  pos
        brne flip1
flip2:  ld   row, X
        eor  row, mask
        st   X, row
        and  row, mask
        ijmp

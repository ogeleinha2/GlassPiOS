/*
 * GlassPi Bare-Metal Educational Kernel (BCM2837 / Raspberry Pi 3 B+)
 * boot.S - ARM64 entry point at 0x80000
 */

.section ".text.boot"
.global _start

_start:
    /* Read CPU ID (MPIDR_EL1); keep only Core 0 running */
    mrs     x1, mpidr_el1
    and     x1, x1, #3
    cbz     x1, core0_boot

halt_secondary:
    wfe
    b       halt_secondary

core0_boot:
    /* Set stack pointer right below our kernel load address (0x80000) */
    ldr     x1, =_start
    mov     sp, x1

    /* Clear .bss section to zero */
    ldr     x1, =__bss_start
    ldr     x2, =__bss_end
clear_bss:
    cmp     x1, x2
    b.ge    enter_c
    str     xzr, [x1], #8
    b       clear_bss

enter_c:
    bl      kernel_main

    /* If kernel_main ever returns, sleep forever */
hang:
    wfe
    b       hang

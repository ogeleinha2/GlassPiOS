#ifndef GLASSPI_MMIO_H
#define GLASSPI_MMIO_H

#include <stdint.h>

/* Raspberry Pi 3 B+ (BCM2837) peripheral base address */
#define MMIO_BASE       0x3F000000UL

static inline void mmio_write(uintptr_t reg, uint32_t data) {
    *(volatile uint32_t *)reg = data;
}

static inline uint32_t mmio_read(uintptr_t reg) {
    return *(volatile uint32_t *)reg;
}

static inline void delay_cycles(int32_t count) {
    asm volatile("__delay_%=: subs %[count], %[count], #1; bne __delay_%=\n"
                 : "=r"(count) : [count]"0"(count) : "cc");
}

#endif

#include "uart.h"
#include "mmio.h"

#define GPFSEL1         (MMIO_BASE + 0x00200004)
#define GPPUD           (MMIO_BASE + 0x00200094)
#define GPPUDCLK0       (MMIO_BASE + 0x00200098)

#define AUX_ENABLES     (MMIO_BASE + 0x00215004)
#define AUX_MU_IO       (MMIO_BASE + 0x00215040)
#define AUX_MU_IER      (MMIO_BASE + 0x00215044)
#define AUX_MU_IIR      (MMIO_BASE + 0x00215048)
#define AUX_MU_LCR      (MMIO_BASE + 0x0021504C)
#define AUX_MU_MCR      (MMIO_BASE + 0x00215050)
#define AUX_MU_LSR      (MMIO_BASE + 0x00215054)
#define AUX_MU_CNTL     (MMIO_BASE + 0x00215060)
#define AUX_MU_BAUD     (MMIO_BASE + 0x00215068)

void uart_init(void) {
    uint32_t r;

    /* Enable Mini-UART */
    mmio_write(AUX_ENABLES, mmio_read(AUX_ENABLES) | 1);
    mmio_write(AUX_MU_CNTL, 0);
    mmio_write(AUX_MU_LCR, 3);      /* 8-bit mode */
    mmio_write(AUX_MU_MCR, 0);
    mmio_write(AUX_MU_IER, 0);
    mmio_write(AUX_MU_IIR, 0xC6);   /* Disable interrupts, clear FIFOs */
    mmio_write(AUX_MU_BAUD, 270);   /* 115200 baud at 250 MHz core clock */

    /* Map GPIO 14 & 15 to ALT5 (Mini-UART TXD1/RXD1) */
    r = mmio_read(GPFSEL1);
    r &= ~((7 << 12) | (7 << 15));
    r |= (2 << 12) | (2 << 15);
    mmio_write(GPFSEL1, r);

    mmio_write(GPPUD, 0);
    delay_cycles(150);
    mmio_write(GPPUDCLK0, (1 << 14) | (1 << 15));
    delay_cycles(150);
    mmio_write(GPPUDCLK0, 0);

    mmio_write(AUX_MU_CNTL, 3);     /* Enable TX and RX */
}

void uart_putc(char c) {
    if (c == '\n') uart_putc('\r');
    while (!(mmio_read(AUX_MU_LSR) & 0x20)) { }
    mmio_write(AUX_MU_IO, (uint32_t)c);
}

char uart_getc(void) {
    while (!(mmio_read(AUX_MU_LSR) & 0x01)) { }
    char c = (char)(mmio_read(AUX_MU_IO) & 0xFF);
    return (c == '\r') ? '\n' : c;
}

void uart_puts(const char *s) {
    while (*s) uart_putc(*s++);
}

void uart_puthex(uint64_t val) {
    static const char hex[] = "0123456789ABCDEF";
    uart_puts("0x");
    for (int shift = 60; shift >= 0; shift -= 4) {
        uart_putc(hex[(val >> shift) & 0xF]);
    }
}

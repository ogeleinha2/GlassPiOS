#include "mbox.h"
#include "mmio.h"

volatile uint32_t __attribute__((aligned(16))) mbox[36];

#define VIDEOCORE_MBOX  (MMIO_BASE + 0x0000B880)
#define MBOX_READ       (VIDEOCORE_MBOX + 0x00)
#define MBOX_STATUS     (VIDEOCORE_MBOX + 0x18)
#define MBOX_WRITE      (VIDEOCORE_MBOX + 0x20)
#define MBOX_RESPONSE   0x80000000
#define MBOX_FULL       0x80000000
#define MBOX_EMPTY      0x40000000

int mbox_call(uint8_t ch) {
    uint32_t r = (uint32_t)(((uintptr_t)&mbox & ~0xF) | (ch & 0xF));

    while (mmio_read(MBOX_STATUS) & MBOX_FULL) { }
    mmio_write(MBOX_WRITE, r);

    while (1) {
        while (mmio_read(MBOX_STATUS) & MBOX_EMPTY) { }
        if (r == mmio_read(MBOX_READ)) {
            return mbox[1] == MBOX_RESPONSE;
        }
    }
}

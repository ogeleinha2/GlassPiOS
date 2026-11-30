#ifndef GLASSPI_MBOX_H
#define GLASSPI_MBOX_H

#include <stdint.h>

extern volatile uint32_t mbox[36];

#define MBOX_REQUEST        0x00000000
#define MBOX_CH_PROP        8

#define MBOX_TAG_GETSERIAL  0x00010004
#define MBOX_TAG_LAST       0x00000000

int mbox_call(uint8_t ch);

#endif

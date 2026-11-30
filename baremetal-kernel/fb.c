#include "fb.h"
#include "mbox.h"

static uint32_t fb_width = 0;
static uint32_t fb_height = 0;
static uint32_t fb_pitch = 0;
static uint8_t *fb_ptr = 0;

/* Minimal 5x7 uppercase + digit + symbol bitmap font (compact & dependency-free) */
static const uint8_t font5x7[][5] = {
    [' ' - 32] = {0x00,0x00,0x00,0x00,0x00},
    ['!' - 32] = {0x00,0x00,0x5F,0x00,0x00},
    ['-' - 32] = {0x08,0x08,0x08,0x08,0x08},
    ['.' - 32] = {0x00,0x60,0x60,0x00,0x00},
    ['/' - 32] = {0x20,0x10,0x08,0x04,0x02},
    [':' - 32] = {0x00,0x36,0x36,0x00,0x00},
    ['0' - 32] = {0x3E,0x51,0x49,0x45,0x3E},
    ['1' - 32] = {0x00,0x42,0x7F,0x40,0x00},
    ['2' - 32] = {0x42,0x61,0x51,0x49,0x46},
    ['3' - 32] = {0x21,0x41,0x45,0x4B,0x31},
    ['4' - 32] = {0x18,0x14,0x12,0x7F,0x10},
    ['5' - 32] = {0x27,0x45,0x45,0x45,0x39},
    ['6' - 32] = {0x3C,0x4A,0x49,0x49,0x30},
    ['7' - 32] = {0x01,0x71,0x09,0x05,0x03},
    ['8' - 32] = {0x36,0x49,0x49,0x49,0x36},
    ['9' - 32] = {0x06,0x49,0x49,0x29,0x1E},
    ['A' - 32] = {0x7E,0x11,0x11,0x11,0x7E},
    ['B' - 32] = {0x7F,0x49,0x49,0x49,0x36},
    ['C' - 32] = {0x3E,0x41,0x41,0x41,0x22},
    ['D' - 32] = {0x7F,0x41,0x41,0x22,0x1C},
    ['E' - 32] = {0x7F,0x49,0x49,0x49,0x41},
    ['F' - 32] = {0x7F,0x09,0x09,0x09,0x01},
    ['G' - 32] = {0x3E,0x41,0x49,0x49,0x7A},
    ['H' - 32] = {0x7F,0x08,0x08,0x08,0x7F},
    ['I' - 32] = {0x00,0x41,0x7F,0x41,0x00},
    ['J' - 32] = {0x20,0x40,0x41,0x3F,0x01},
    ['K' - 32] = {0x7F,0x08,0x14,0x22,0x41},
    ['L' - 32] = {0x7F,0x40,0x40,0x40,0x40},
    ['M' - 32] = {0x7F,0x02,0x0C,0x02,0x7F},
    ['N' - 32] = {0x7F,0x04,0x08,0x10,0x7F},
    ['O' - 32] = {0x3E,0x41,0x41,0x41,0x3E},
    ['P' - 32] = {0x7F,0x09,0x09,0x09,0x06},
    ['Q' - 32] = {0x3E,0x41,0x51,0x21,0x5E},
    ['R' - 32] = {0x7F,0x09,0x19,0x29,0x46},
    ['S' - 32] = {0x46,0x49,0x49,0x49,0x31},
    ['T' - 32] = {0x01,0x01,0x7F,0x01,0x01},
    ['U' - 32] = {0x3F,0x40,0x40,0x40,0x3F},
    ['V' - 32] = {0x1F,0x20,0x40,0x20,0x1F},
    ['W' - 32] = {0x3F,0x40,0x38,0x40,0x3F},
    ['X' - 32] = {0x63,0x14,0x08,0x14,0x63},
    ['Y' - 32] = {0x07,0x08,0x70,0x08,0x07},
    ['Z' - 32] = {0x61,0x51,0x49,0x45,0x43},
    ['+' - 32] = {0x08,0x08,0x3E,0x08,0x08},
    ['(' - 32] = {0x00,0x1C,0x22,0x41,0x00},
    [')' - 32] = {0x00,0x41,0x22,0x1C,0x00},
    ['>' - 32] = {0x41,0x22,0x14,0x08,0x00},
};

int fb_init(uint32_t width, uint32_t height) {
    mbox[0] = 35 * 4;
    mbox[1] = MBOX_REQUEST;

    mbox[2] = 0x48003; mbox[3] = 8; mbox[4] = 8; mbox[5] = width; mbox[6] = height;   /* Physical size */
    mbox[7] = 0x48004; mbox[8] = 8; mbox[9] = 8; mbox[10] = width; mbox[11] = height; /* Virtual size */
    mbox[12] = 0x48009; mbox[13] = 8; mbox[14] = 8; mbox[15] = 0; mbox[16] = 0;       /* Virtual offset */
    mbox[17] = 0x48005; mbox[18] = 4; mbox[19] = 4; mbox[20] = 32;                    /* 32-bit ARGB */
    mbox[21] = 0x48006; mbox[22] = 4; mbox[23] = 4; mbox[24] = 1;                     /* RGB pixel order */
    mbox[25] = 0x40001; mbox[26] = 8; mbox[27] = 8; mbox[28] = 4096; mbox[29] = 0;    /* Allocate buffer */
    mbox[30] = 0x40008; mbox[31] = 4; mbox[32] = 4; mbox[33] = 0;                     /* Get pitch */
    mbox[34] = MBOX_TAG_LAST;

    if (mbox_call(MBOX_CH_PROP) && mbox[20] == 32 && mbox[28] != 0) {
        mbox[28] &= 0x3FFFFFFF; /* Convert GPU bus address to ARM physical address */
        fb_width  = mbox[5];
        fb_height = mbox[6];
        fb_pitch  = mbox[33];
        fb_ptr    = (uint8_t *)(uintptr_t)mbox[28];
        return 1;
    }
    return 0;
}

void fb_putpixel(uint32_t x, uint32_t y, uint32_t argb) {
    if (!fb_ptr || x >= fb_width || y >= fb_height) return;
    *(uint32_t *)(fb_ptr + y * fb_pitch + x * 4) = argb;
}

void fb_fill_rect(uint32_t x, uint32_t y, uint32_t w, uint32_t h, uint32_t argb) {
    for (uint32_t j = 0; j < h; j++) {
        for (uint32_t i = 0; i < w; i++) {
            fb_putpixel(x + i, y + j, argb);
        }
    }
}

void fb_draw_gradient_bg(void) {
    for (uint32_t y = 0; y < fb_height; y++) {
        uint8_t r = (uint8_t)(10 + (y * 14) / (fb_height ? fb_height : 1));
        uint8_t g = (uint8_t)(16 + (y * 24) / (fb_height ? fb_height : 1));
        uint8_t b = (uint8_t)(32 + (y * 44) / (fb_height ? fb_height : 1));
        uint32_t color = (0xFFU << 24) | ((uint32_t)r << 16) | ((uint32_t)g << 8) | b;
        for (uint32_t x = 0; x < fb_width; x++) {
            fb_putpixel(x, y, color);
        }
    }
}

void fb_draw_glass_card(uint32_t x, uint32_t y, uint32_t w, uint32_t h) {
    /* Subtle dark frosted glass fill + bright cyan border */
    fb_fill_rect(x, y, w, h, 0xFF141E30);
    fb_fill_rect(x, y, w, 2, 0xFF38BDF8);
    fb_fill_rect(x, y + h - 2, w, 2, 0xFF1E3A5F);
    fb_fill_rect(x, y, 2, h, 0xFF285580);
    fb_fill_rect(x + w - 2, y, 2, h, 0xFF285580);
}

void fb_draw_char(uint32_t x, uint32_t y, char c, uint32_t fg, uint32_t scale) {
    if (c >= 'a' && c <= 'z') c -= 32;
    if (c < 32 || c > 'Z') c = ' ';
    const uint8_t *glyph = font5x7[c - 32];
    for (uint32_t col = 0; col < 5; col++) {
        uint8_t bits = glyph[col];
        for (uint32_t row = 0; row < 7; row++) {
            if (bits & (1 << row)) {
                fb_fill_rect(x + col * scale, y + row * scale, scale, scale, fg);
            }
        }
    }
}

void fb_draw_string(uint32_t x, uint32_t y, const char *s, uint32_t fg, uint32_t scale) {
    uint32_t cx = x;
    while (*s) {
        fb_draw_char(cx, y, *s++, fg, scale);
        cx += 6 * scale;
    }
}

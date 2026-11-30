#ifndef GLASSPI_FB_H
#define GLASSPI_FB_H

#include <stdint.h>

int fb_init(uint32_t width, uint32_t height);
void fb_putpixel(uint32_t x, uint32_t y, uint32_t argb);
void fb_fill_rect(uint32_t x, uint32_t y, uint32_t w, uint32_t h, uint32_t argb);
void fb_draw_gradient_bg(void);
void fb_draw_glass_card(uint32_t x, uint32_t y, uint32_t w, uint32_t h);
void fb_draw_char(uint32_t x, uint32_t y, char c, uint32_t fg, uint32_t scale);
void fb_draw_string(uint32_t x, uint32_t y, const char *s, uint32_t fg, uint32_t scale);

#endif

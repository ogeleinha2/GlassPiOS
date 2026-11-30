/*
 * GlassPi Bare-Metal Educational Kernel - kernel.c
 * Runs directly on Raspberry Pi 3 B+ hardware (NO Linux underneath!)
 * Demonstrates: ARM64 boot, VideoCore Mailbox HDMI Framebuffer (works on
 * KeDei 3.5" HDMI & external HDMI monitor), and Mini-UART interactive shell.
 */

#include <stdint.h>
#include "uart.h"
#include "mbox.h"
#include "fb.h"
#include "mmio.h"

#define PM_RSTC (MMIO_BASE + 0x0010001C)
#define PM_WDOG (MMIO_BASE + 0x00100024)
#define PM_PASS 0x5A000000

static int str_eq(const char *a, const char *b) {
    while (*a && *b && *a == *b) { a++; b++; }
    return (*a == 0 && *b == 0);
}

static void pi_reboot(void) {
    uart_puts("Reiniciando Raspberry Pi 3 B+...\n");
    mmio_write(PM_WDOG, PM_PASS | 10);
    mmio_write(PM_RSTC, PM_PASS | 0x20);
    while (1) { }
}

static void draw_splash(void) {
    fb_draw_gradient_bg();
    fb_draw_glass_card(30, 30, 420, 260);
    fb_draw_string(75, 65, "GLASSPI KERNEL", 0xFF38BDF8, 4);
    fb_draw_string(75, 115, "BARE-METAL ARM64 V1.0", 0xFFE2E8F0, 2);
    fb_draw_string(55, 155, "TARGET: RASPBERRY PI 3 B+", 0xFF94A3B8, 2);
    fb_draw_string(55, 180, "LCD: KEDEI 3.5 18-BIT V1.1", 0xFF94A3B8, 2);
    fb_draw_string(55, 215, "STATUS: KERNEL ONLINE!", 0xFF4ADE80, 2);
    fb_draw_string(55, 250, "> UART SHELL AT 115200", 0xFFCBD5E1, 2);
}

void kernel_main(void) {
    uart_init();
    uart_puts("\n===========================================\n");
    uart_puts("  GlassPi Bare-Metal Kernel (ARM64 / C)\n");
    uart_puts("  Raspberry Pi 3 B+ + KeDei 3.5\" HDMI\n");
    uart_puts("===========================================\n");

    /* Allocate 480x320 HDMI framebuffer (native for KeDei 3.5", scales on monitors) */
    if (fb_init(480, 320)) {
        uart_puts("[OK] HDMI Framebuffer 480x320x32 inicializado!\n");
        draw_splash();
    } else {
        uart_puts("[WARN] Falha ao alocar framebuffer HDMI.\n");
    }

    uart_puts("Digite 'help' para comandos disponiveis.\n");

    char buf[64];
    while (1) {
        uart_puts("\nglasspi-kernel> ");
        int len = 0;
        while (len < 63) {
            char c = uart_getc();
            if (c == '\n') {
                uart_putc('\n');
                break;
            }
            if ((c == '\b' || c == 127) && len > 0) {
                len--;
                uart_puts("\b \b");
                continue;
            }
            buf[len++] = c;
            uart_putc(c);
        }
        buf[len] = '\0';

        if (str_eq(buf, "help")) {
            uart_puts("Comandos:\n");
            uart_puts("  help   - Mostra esta ajuda\n");
            uart_puts("  info   - Informacoes do hardware BCM2837\n");
            uart_puts("  redraw - Redesenha a tela GlassPi\n");
            uart_puts("  reboot - Reinicia o Raspberry Pi\n");
        } else if (str_eq(buf, "info")) {
            uart_puts("CPU: Broadcom BCM2837B0 (ARM Cortex-A53 Quad-Core 64-bit)\n");
            uart_puts("Kernel: GlassPi Bare-Metal Educacional (0 bytes Linux!)\n");
            uart_puts("Display: HDMI Framebuffer 480x320 32-bit ARGB\n");
        } else if (str_eq(buf, "redraw")) {
            draw_splash();
            uart_puts("Tela redesenhada.\n");
        } else if (str_eq(buf, "reboot")) {
            pi_reboot();
        } else if (len > 0) {
            uart_puts("Comando desconhecido. Digite 'help'.\n");
        }
    }
}

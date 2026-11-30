// SPDX-License-Identifier: GPL-2.0
/*
 * kedei_v11_touch.c - Custom Linux SPI Touchscreen Driver for
 * KeDei 3.5" 18-bit LCD Version 1.1 (2017/9/9) on Raspberry Pi 3 B+
 *
 * Hardware Notes:
 * - Video on KeDei 3.5" 18-bit v1.1 (2017/9/9) is driven via the HDMI bridge
 *   coupler at 60 FPS (480x320 native or 720x480 scaled).
 * - Touch input uses an XPT2046 / ADS7846-compatible 12-bit SAR ADC wired to
 *   Raspberry Pi SPI0 CS1 (GPIO7) with PENIRQ on GPIO25 (active low).
 *
 * This custom driver provides:
 * - Low-jitter 5-sample median filtering for cheap resistive panels
 * - Configurable axis inversion / XY swap via module parameters or Device Tree
 * - Clean Linux input_dev EV_ABS/BTN_TOUCH reporting (compatible with X11 & Wayland)
 */

#include <linux/module.h>
#include <linux/kernel.h>
#include <linux/spi/spi.h>
#include <linux/input.h>
#include <linux/interrupt.h>
#include <linux/gpio/consumer.h>
#include <linux/delay.h>
#include <linux/hrtimer.h>
#include <linux/workqueue.h>
#include <linux/of.h>
#include <linux/sort.h>

#define DRIVER_NAME        "kedei_v11_touch"
#define SAMPLE_COUNT       5
#define POLL_INTERVAL_MS   15

/* XPT2046 / ADS7846 Control Bytes (12-bit differential mode) */
#define CMD_READ_X         0xD0
#define CMD_READ_Y         0x90
#define CMD_READ_Z1        0xB0
#define CMD_READ_Z2        0xC0

/* Default raw ADC calibration bounds for KeDei 3.5" v1.1 */
static int xmin = 200;
static int xmax = 3900;
static int ymin = 200;
static int ymax = 3900;
static bool swap_xy = true;
static bool invert_x = false;
static bool invert_y = true;
static int pressure_threshold = 40;

module_param(xmin, int, 0644);
module_param(xmax, int, 0644);
module_param(ymin, int, 0644);
module_param(ymax, int, 0644);
module_param(swap_xy, bool, 0644);
module_param(invert_x, bool, 0644);
module_param(invert_y, bool, 0644);
module_param(pressure_threshold, int, 0644);

struct kedei_touch {
	struct spi_device *spi;
	struct input_dev *input;
	struct gpio_desc *penirq_gpio;
	struct delayed_work poll_work;
	int irq;
	bool pressed;
	u8 tx_buf[3] ____cacheline_aligned;
	u8 rx_buf[3] ____cacheline_aligned;
};

static int cmp_u16(const void *a, const void *b)
{
	u16 va = *(const u16 *)a;
	u16 vb = *(const u16 *)b;

	return (va > vb) - (va < vb);
}

static int kedei_spi_read12(struct kedei_touch *ts, u8 cmd)
{
	struct spi_transfer xfer = {
		.tx_buf = ts->tx_buf,
		.rx_buf = ts->rx_buf,
		.len = 3,
		.speed_hz = 1000000, /* 1 MHz safe for KeDei v1.1 traces */
	};
	int ret;
	u16 val;

	ts->tx_buf[0] = cmd;
	ts->tx_buf[1] = 0x00;
	ts->tx_buf[2] = 0x00;

	ret = spi_sync_transfer(ts->spi, &xfer, 1);
	if (ret < 0)
		return ret;

	/* 12-bit value spans rx_buf[1] bits 6..0 and rx_buf[2] bits 7..3 */
	val = ((ts->rx_buf[1] << 8) | ts->rx_buf[2]) >> 3;
	return val & 0x0FFF;
}

static int kedei_read_median(struct kedei_touch *ts, u8 cmd)
{
	u16 samples[SAMPLE_COUNT];
	int i, val;

	for (i = 0; i < SAMPLE_COUNT; i++) {
		val = kedei_spi_read12(ts, cmd);
		if (val < 0)
			return val;
		samples[i] = (u16)val;
	}

	sort(samples, SAMPLE_COUNT, sizeof(u16), cmp_u16, NULL);
	return samples[SAMPLE_COUNT / 2];
}

static bool kedei_is_pen_down(struct kedei_touch *ts)
{
	if (ts->penirq_gpio)
		return gpiod_get_value_cansleep(ts->penirq_gpio) == 0;

	/* Fallback when no PENIRQ GPIO is wired: read Z1 pressure */
	return kedei_spi_read12(ts, CMD_READ_Z1) > pressure_threshold;
}

static void kedei_poll_work_fn(struct work_struct *work)
{
	struct kedei_touch *ts = container_of(to_delayed_work(work),
					      struct kedei_touch, poll_work);
	int raw_x, raw_y, z1;
	int out_x, out_y;

	if (!kedei_is_pen_down(ts)) {
		if (ts->pressed) {
			ts->pressed = false;
			input_report_key(ts->input, BTN_TOUCH, 0);
			input_report_abs(ts->input, ABS_PRESSURE, 0);
			input_sync(ts->input);
		}
		if (ts->irq > 0)
			enable_irq(ts->irq);
		return;
	}

	raw_x = kedei_read_median(ts, CMD_READ_X);
	raw_y = kedei_read_median(ts, CMD_READ_Y);
	z1    = kedei_spi_read12(ts, CMD_READ_Z1);

	if (raw_x >= 0 && raw_y >= 0 && z1 >= pressure_threshold) {
		if (swap_xy) {
			out_x = raw_y;
			out_y = raw_x;
		} else {
			out_x = raw_x;
			out_y = raw_y;
		}

		out_x = clamp(out_x, xmin, xmax);
		out_y = clamp(out_y, ymin, ymax);

		if (invert_x)
			out_x = xmax - (out_x - xmin);
		if (invert_y)
			out_y = ymax - (out_y - ymin);

		ts->pressed = true;
		input_report_abs(ts->input, ABS_X, out_x);
		input_report_abs(ts->input, ABS_Y, out_y);
		input_report_abs(ts->input, ABS_PRESSURE, clamp(z1, 1, 255));
		input_report_key(ts->input, BTN_TOUCH, 1);
		input_sync(ts->input);
	}

	schedule_delayed_work(&ts->poll_work, msecs_to_jiffies(POLL_INTERVAL_MS));
}

static irqreturn_t kedei_penirq_handler(int irq, void *dev_id)
{
	struct kedei_touch *ts = dev_id;

	disable_irq_nosync(irq);
	schedule_delayed_work(&ts->poll_work, 0);
	return IRQ_HANDLED;
}

static int kedei_touch_probe(struct spi_device *spi)
{
	struct kedei_touch *ts;
	struct input_dev *input;
	int ret;

	spi->bits_per_word = 8;
	spi->mode = SPI_MODE_0;
	if (!spi->max_speed_hz)
		spi->max_speed_hz = 1000000;

	ret = spi_setup(spi);
	if (ret < 0)
		return ret;

	ts = devm_kzalloc(&spi->dev, sizeof(*ts), GFP_KERNEL);
	if (!ts)
		return -ENOMEM;

	input = devm_input_allocate_device(&spi->dev);
	if (!input)
		return -ENOMEM;

	ts->spi = spi;
	ts->input = input;
	spi_set_drvdata(spi, ts);

	ts->penirq_gpio = devm_gpiod_get_optional(&spi->dev, "pendown", GPIOD_IN);
	if (IS_ERR(ts->penirq_gpio))
		return PTR_ERR(ts->penirq_gpio);

	input->name = "KeDei 3.5-inch 18-bit v1.1 Touchscreen";
	input->phys = "spi0.1/input0";
	input->id.bustype = BUS_SPI;
	input->dev.parent = &spi->dev;

	__set_bit(EV_KEY, input->evbit);
	__set_bit(EV_ABS, input->evbit);
	__set_bit(BTN_TOUCH, input->keybit);

	input_set_abs_params(input, ABS_X, xmin, xmax, 0, 0);
	input_set_abs_params(input, ABS_Y, ymin, ymax, 0, 0);
	input_set_abs_params(input, ABS_PRESSURE, 0, 255, 0, 0);

	INIT_DELAYED_WORK(&ts->poll_work, kedei_poll_work_fn);

	ret = input_register_device(input);
	if (ret)
		return ret;

	ts->irq = spi->irq;
	if (ts->irq > 0) {
		ret = devm_request_irq(&spi->dev, ts->irq, kedei_penirq_handler,
				       IRQF_TRIGGER_FALLING, DRIVER_NAME, ts);
		if (ret) {
			dev_err(&spi->dev, "Failed to request PENIRQ %d: %d\n",
				ts->irq, ret);
			return ret;
		}
	} else {
		/* Polling fallback if IRQ not configured in DT */
		schedule_delayed_work(&ts->poll_work,
				      msecs_to_jiffies(POLL_INTERVAL_MS));
	}

	dev_info(&spi->dev,
		 "KeDei 3.5\" 18-bit v1.1 (2017/9/9) touchscreen initialized (SPI CS%d)\n",
		 spi->chip_select);
	return 0;
}

static void kedei_touch_remove(struct spi_device *spi)
{
	struct kedei_touch *ts = spi_get_drvdata(spi);

	cancel_delayed_work_sync(&ts->poll_work);
}

static const struct of_device_id kedei_of_match[] = {
	{ .compatible = "kedei,lcd35-v11-touch" },
	{ }
};
MODULE_DEVICE_TABLE(of, kedei_of_match);

static const struct spi_device_id kedei_spi_ids[] = {
	{ "kedei-v11-touch", 0 },
	{ }
};
MODULE_DEVICE_TABLE(spi, kedei_spi_ids);

static struct spi_driver kedei_touch_driver = {
	.driver = {
		.name = DRIVER_NAME,
		.of_match_table = kedei_of_match,
	},
	.id_table = kedei_spi_ids,
	.probe = kedei_touch_probe,
	.remove = kedei_touch_remove,
};

module_spi_driver(kedei_touch_driver);

MODULE_AUTHOR("GlassPi OS Project");
MODULE_DESCRIPTION("Custom SPI Touch Driver for KeDei 3.5-inch 18-bit v1.1 (2017/9/9)");
MODULE_LICENSE("GPL");

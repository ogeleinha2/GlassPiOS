#!/usr/bin/env bash
# GlassPi OS - Custom Ultra-Light Linux Kernel Builder for Raspberry Pi 3 B+
# Builds:
#   1. Stripped BCM2837 Linux Kernel (zImage / kernel7.img for armhf, saving ~25% RAM on 1GB Pi 3B+)
#   2. Custom KeDei 3.5" 18-bit v1.1 (2017/9/9) SPI touch module (kedei_v11_touch.ko)
#   3. Device Tree Overlay (kedei35-v11.dtbo)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK_DIR="${WORK_DIR:-/tmp/glasspi-kernel-build}"
OUT_DIR="${OUT_DIR:-${SCRIPT_DIR}/out}"
RPI_KERNEL_BRANCH="${RPI_KERNEL_BRANCH:-rpi-6.6.y}"
ARCH="${ARCH:-arm}"
CROSS_COMPILE="${CROSS_COMPILE:-arm-linux-gnueabihf-}"
JOBS="${JOBS:-$(nproc)}"

mkdir -p "${WORK_DIR}" "${OUT_DIR}/boot/overlays" "${OUT_DIR}/modules"

echo "=== [1/5] Fetching Raspberry Pi Linux kernel (${RPI_KERNEL_BRANCH}) ==="
if [ ! -d "${WORK_DIR}/linux" ]; then
    git clone --depth=1 --branch "${RPI_KERNEL_BRANCH}" \
        https://github.com/raspberrypi/linux.git "${WORK_DIR}/linux"
fi

cd "${WORK_DIR}/linux"

echo "=== [2/5] Applying GlassPi ultra-light BCM2837 kernel config ==="
make ARCH="${ARCH}" CROSS_COMPILE="${CROSS_COMPILE}" bcm2709_defconfig
./scripts/kconfig/merge_config.sh -m .config "${SCRIPT_DIR}/glasspi_bcm2837_defconfig"
make ARCH="${ARCH}" CROSS_COMPILE="${CROSS_COMPILE}" olddefconfig

echo "=== [3/5] Compiling custom Linux kernel, modules & DTBs (${JOBS} cores) ==="
make -j"${JOBS}" ARCH="${ARCH}" CROSS_COMPILE="${CROSS_COMPILE}" zImage modules dtbs

echo "=== [4/5] Compiling custom KeDei 3.5\" 18-bit v1.1 touch driver & DT overlay ==="
make -C "${WORK_DIR}/linux" \
    M="${SCRIPT_DIR}/drivers/kedei_v11_touch" \
    ARCH="${ARCH}" CROSS_COMPILE="${CROSS_COMPILE}" modules

dtc -@ -I dts -O dtb \
    -o "${OUT_DIR}/boot/overlays/kedei35-v11.dtbo" \
    "${SCRIPT_DIR}/drivers/kedei_v11_touch/kedei35-v11.dts"

echo "=== [5/5] Installing kernel artifacts to ${OUT_DIR} ==="
cp arch/arm/boot/zImage "${OUT_DIR}/boot/kernel7.img"
cp arch/arm/boot/dts/broadcom/bcm2710-rpi-3-b-plus.dtb "${OUT_DIR}/boot/" || \
    cp arch/arm/boot/dts/bcm2710-rpi-3-b-plus.dtb "${OUT_DIR}/boot/"
cp arch/arm/boot/dts/overlays/*.dtbo "${OUT_DIR}/boot/overlays/"
make ARCH="${ARCH}" CROSS_COMPILE="${CROSS_COMPILE}" \
    INSTALL_MOD_PATH="${OUT_DIR}/modules" modules_install

KVER="$(make -s ARCH="${ARCH}" CROSS_COMPILE="${CROSS_COMPILE}" kernelrelease)"
mkdir -p "${OUT_DIR}/modules/lib/modules/${KVER}/extra"
cp "${SCRIPT_DIR}/drivers/kedei_v11_touch/kedei_v11_touch.ko" \
    "${OUT_DIR}/modules/lib/modules/${KVER}/extra/"

echo "=== DONE! Custom GlassPi Linux kernel (${KVER}) ready in ${OUT_DIR} ==="

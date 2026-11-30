#!/usr/bin/env bash
# ==============================================================================
# GlassPi OS - Gerador Oficial de Imagem Gravavel (.img) para Raspberry Pi 3 B+
# Saida: dist/GlassPiOS-rpi3bplus.img e dist/GlassPiOS-rpi3bplus.img.xz
# ==============================================================================
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
    echo "Execute como root: sudo $0" >&2
    exit 1
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK_DIR="${WORK_DIR:-/tmp/glasspi-img-work}"
OUT_DIR="${OUT_DIR:-${REPO_ROOT}/dist}"
IMG_NAME="${IMG_NAME:-GlassPiOS-rpi3bplus.img}"
IMG_SIZE_MB="${IMG_SIZE_MB:-3200}"
DEBIAN_RELEASE="${DEBIAN_RELEASE:-bookworm}"
DEBIAN_MIRROR="${DEBIAN_MIRROR:-http://deb.debian.org/debian}"
BUILD_CUSTOM_KERNEL="${BUILD_CUSTOM_KERNEL:-1}"

ROOTFS="${WORK_DIR}/rootfs"
BOOTFS="${ROOTFS}/boot/firmware"
IMG_PATH="${OUT_DIR}/${IMG_NAME}"
LOOP_DEV=""

cleanup() {
    set +e
    for m in "${ROOTFS}/dev/pts" "${ROOTFS}/dev" "${ROOTFS}/proc" "${ROOTFS}/sys" "${BOOTFS}" "${ROOTFS}"; do
        mountpoint -q "$m" && umount -lf "$m"
    done
    [ -n "${LOOP_DEV}" ] && losetup -d "${LOOP_DEV}" 2>/dev/null || true
}
trap cleanup EXIT

mkdir -p "${WORK_DIR}" "${OUT_DIR}" "${ROOTFS}"

echo "============================================================"
echo "  GlassPi OS Builder — Raspberry Pi 3 B+ + KeDei 3.5\" v1.1"
echo "============================================================"

# 1. Compilar kernel Linux enxuto customizado + driver KeDei v1.1
if [ "${BUILD_CUSTOM_KERNEL}" = "1" ]; then
    echo ">>> [1/7] Compilando kernel Linux ultra-enxuto + driver KeDei 3.5\" v1.1..."
    OUT_DIR="${WORK_DIR}/kernel-out" "${REPO_ROOT}/linux-kernel/build-kernel.sh"
fi

# 2. Compilar o bonus educacional: Mini-Kernel Bare-Metal ARM64 em C/Assembly
echo ">>> [2/7] Compilando bonus bare-metal kernel8.img (ARM64 C + Assembly)..."
make -C "${REPO_ROOT}/baremetal-kernel" clean all

# 3. Criar arquivo .img bruto com particao FAT32 (256MB) + ext4 (restante)
echo ">>> [3/7] Criando imagem de disco ${IMG_PATH} (${IMG_SIZE_MB} MB)..."
rm -f "${IMG_PATH}" "${IMG_PATH}.xz"
truncate -s "${IMG_SIZE_MB}M" "${IMG_PATH}"

parted -s "${IMG_PATH}" \
    mklabel msdos \
    mkpart primary fat32 4MiB 260MiB \
    set 1 lba on \
    mkpart primary ext4 260MiB 100%

LOOP_DEV="$(losetup --find --show --partscan "${IMG_PATH}")"
PART_BOOT="${LOOP_DEV}p1"
PART_ROOT="${LOOP_DEV}p2"
sleep 1

mkfs.vfat -F 32 -n "GLASSPIBOOT" "${PART_BOOT}"
mkfs.ext4 -F -L "glasspiroot" "${PART_ROOT}"

mount "${PART_ROOT}" "${ROOTFS}"
mkdir -p "${BOOTFS}"
mount "${PART_BOOT}" "${BOOTFS}"

# 4. Bootstrap do sistema Debian Bookworm ARMhf ultra-enxuto (usa ~25% menos RAM em 1GB Pi 3B+)
echo ">>> [4/7] Instalando base Linux minimal (Debian ${DEBIAN_RELEASE} armhf)..."
debootstrap --arch=armhf --variant=minbase --foreign \
    "${DEBIAN_RELEASE}" "${ROOTFS}" "${DEBIAN_MIRROR}"

cp /usr/bin/qemu-arm-static "${ROOTFS}/usr/bin/"
mount --bind /dev "${ROOTFS}/dev"
mount --bind /dev/pts "${ROOTFS}/dev/pts"
mount -t proc proc "${ROOTFS}/proc"
mount -t sysfs sysfs "${ROOTFS}/sys"

chroot "${ROOTFS}" /debootstrap/debootstrap --second-stage

# Garante resolucao DNS dentro do chroot
cp -L /etc/resolv.conf "${ROOTFS}/etc/resolv.conf" || true

# 5. Instalar pacotes essenciais super leves (Chromium + GPU + Openbox + RetroArch + Wi-Fi + Audio)
echo ">>> [5/7] Instalando Chromium, WebGL/H.264, Openbox, RetroArch, Wi-Fi e Audio..."
cat > "${ROOTFS}/etc/apt/sources.list" <<EOF
deb ${DEBIAN_MIRROR} ${DEBIAN_RELEASE} main contrib non-free non-free-firmware
deb ${DEBIAN_MIRROR} ${DEBIAN_RELEASE}-updates main contrib non-free non-free-firmware
deb http://security.debian.org/debian-security ${DEBIAN_RELEASE}-security main contrib non-free non-free-firmware
EOF

chroot "${ROOTFS}" /bin/bash -euo pipefail -c '
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends \
    systemd systemd-sysv udev kmod sudo locales ca-certificates curl wget \
    network-manager wpasupplicant rfkill \
    alsa-utils \
    xserver-xorg-core xserver-xorg-input-libinput xserver-xorg-video-fbdev \
    xinit x11-xserver

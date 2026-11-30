#!/usr/bin/env bash
# ==============================================================================
# GlassPi OS - Gerador Oficial de Imagem Gravavel (.img) para Raspberry Pi 3 B+
# Saida: dist/GlassPiOS-rpi3bplus.img e dist/GlassPiOS-rpi3bplus.img.xz
# Requisitos (Linux / WSL2 / Docker / GitHub Actions):
#   debootstrap, qemu-user-static, parted, dosfstools, e2fsprogs, kpartx/losetup,
#   gcc-arm-linux-gnueabihf, gcc-aarch64-linux-gnu, device-tree-compiler, bc, bison,
#   flex, libssl-dev, curl, git, xz-utils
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

# 1. Compilar kernel Linux enxuto customizado + driver KeDei v1.1 (ou pular se BUILD_CUSTOM_KERNEL=0)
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
    systemd systemd-sysv udev sudo locales ca-certificates curl wget \
    network-manager wpasupplicant wireless-tools rfkill firmware-brcm80211 \
    alsa-utils pipewire-audio-client-libraries \
    xserver-xorg-core xserver-xorg-input-libinput xserver-xorg-video-fbdev \
    xinit x11-xserver-utils xinput xinput-calibrator \
    openbox picom matchbox-keyboard pcmanfm lxterminal \
    chromium ffmpeg mesa-utils libgl1-mesa-dri libgles2-mesa \
    retroarch libretro-snes9x libretro-mgba libretro-nestopia \
    python3 zram-tools fonts-dejavu-core fonts-noto-color-emoji

apt-get clean
rm -rf /var/lib/apt/lists/*

# Criar usuario padrao "pi" (senha: glasspi)
useradd -m -s /bin/bash -G video,audio,input,plugdev,netdev,gpio,spi pi || true
echo "pi:glasspi" | chpasswd
echo "glasspi" > /etc/hostname

mkdir -p /home/pi/ROMs/{NES,SNES,GBA,MegaDrive,Arcade}
chown -R pi:pi /home/pi
'

# 6. Copiar firmware de boot do Raspberry Pi, kernel customizado, overlays e GlassPi OS Overlay
echo ">>> [6/7] Aplicando kernel GlassPi, firmware Pi 3 B+ e interface GlassPi OS..."
if [ ! -d "${WORK_DIR}/rpi-firmware" ]; then
    git clone --depth=1 https://github.com/raspberrypi/firmware.git "${WORK_DIR}/rpi-firmware"
fi
cp "${WORK_DIR}/rpi-firmware/boot/"{bootcode.bin,start*.elf,fixup*.dat} "${BOOTFS}/"

if [ "${BUILD_CUSTOM_KERNEL}" = "1" ]; then
    cp "${WORK_DIR}/kernel-out/boot/kernel7.img" "${BOOTFS}/"
    cp "${WORK_DIR}/kernel-out/boot/bcm2710-rpi-3-b-plus.dtb" "${BOOTFS}/"
    mkdir -p "${BOOTFS}/overlays"
    cp "${WORK_DIR}/kernel-out/boot/overlays/"*.dtbo "${BOOTFS}/overlays/"
    cp -a "${WORK_DIR}/kernel-out/modules/lib/modules" "${ROOTFS}/lib/"
else
    cp "${WORK_DIR}/rpi-firmware/boot/kernel7.img" "${BOOTFS}/"
    cp "${WORK_DIR}/rpi-firmware/boot/bcm2710-rpi-3-b-plus.dtb" "${BOOTFS}/"
    mkdir -p "${BOOTFS}/overlays"
    cp "${WORK_DIR}/rpi-firmware/boot/overlays/"*.dtbo "${BOOTFS}/overlays/"
    cp -a "${WORK_DIR}/rpi-firmware/modules/"* "${ROOTFS}/lib/modules/" 2>/dev/null || true
    dtc -@ -I dts -O dtb -o "${BOOTFS}/overlays/kedei35-v11.dtbo" \
        "${REPO_ROOT}/linux-kernel/drivers/kedei_v11_touch/kedei35-v11.dts"
fi

# Bonus educacional: copia o mini-kernel bare-metal ARM64 para /boot/firmware/bonus-baremetal
mkdir -p "${BOOTFS}/bonus-baremetal"
cp "${REPO_ROOT}/baremetal-kernel/kernel8.img" "${BOOTFS}/bonus-baremetal/"

# Overlay do GlassPi OS (scripts, daemon da loja, desktop, arcade, configs KeDei/HDMI)
cp -a "${REPO_ROOT}/rootfs-overlay/." "${ROOTFS}/"
cp "${BOOTFS}/config-hybrid.txt" "${BOOTFS}/config.txt"

cat > "${BOOTFS}/cmdline.txt" <<'EOF'
console=serial0,115200 console=tty3 root=LABEL=glasspiroot rootfstype=ext4 fsck.repair=yes rootwait quiet splash loglevel=3 vt.global_cursor_default=0
EOF

cat > "${ROOTFS}/etc/fstab" <<'EOF'
LABEL=glasspiroot  /               ext4  defaults,noatime,commit=60  0  1
LABEL=GLASSPIBOOT  /boot/firmware  vfat  defaults,noatime            0  2
tmpfs              /tmp            tmpfs defaults,noatime,nosuid,size=128m 0 0
EOF

# Permissoes executaveis e sudoers restrito para a GlassPi Store
chmod +x "${ROOTFS}/opt/glasspi/bin/"* "${ROOTFS}/opt/glasspi/backend/glasspi_daemon.py"
chmod +x "${ROOTFS}/etc/xdg/openbox/autostart"

cat > "${ROOTFS}/etc/sudoers.d/glasspi-store" <<'EOF'
pi ALL=(root) NOPASSWD: /usr/bin/apt-get, /opt/glasspi/bin/glasspi-display-mode, /bin/systemctl reboot, /bin/systemctl poweroff
EOF
chmod 0440 "${ROOTFS}/etc/sudoers.d/glasspi-store"

# Autologin grafico ultra-rapido no tty1 -> Openbox -> GlassPi OS
mkdir -p "${ROOTFS}/etc/systemd/system/getty@tty1.service.d"
cat > "${ROOTFS}/etc/systemd/system/getty@tty1.service.d/autologin.conf" <<'EOF'
[Service]
ExecStart=
ExecStart=-/sbin/agetty --autologin pi --noclear %I $TERM
EOF

cat > "${ROOTFS}/home/pi/.bash_profile" <<'EOF'
if [ -z "${DISPLAY:-}" ] && [ "$(tty)" = "/dev/tty1" ]; then
    exec startx -- -nocursor
fi
EOF
cat > "${ROOTFS}/home/pi/.xinitrc" <<'EOF'
exec openbox-session
EOF
chown pi:pi "${ROOTFS}/home/pi/.bash_profile" "${ROOTFS}/home/pi/.xinitrc"

# Ativar servicos GlassPi e remover qemu-arm-static
chroot "${ROOTFS}" systemctl enable glasspi-zram.service glasspi-displayd.service glasspi-store.service NetworkManager.service
rm -f "${ROOTFS}/usr/bin/qemu-arm-static"

# 7. Desmontar e comprimir imagem .img -> .img.xz
echo ">>> [7/7] Finalizando e comprimindo imagem..."
sync
cleanup
trap - EXIT

xz -T0 -6 -k "${IMG_PATH}"
echo "============================================================"
echo "  PRONTO! Imagens geradas em:"
echo "    - ${IMG_PATH}"
echo "    - ${IMG_PATH}.xz"
echo "  Grave no microSD usando Raspberry Pi Imager ou Balena Etcher!"
echo "============================================================"

#!/usr/bin/env bash
# GlassPi OS - Configura 1.5 GB de ZRAM LZ4 (fundamental para Chromium + TikTok em 1GB RAM)
set -euo pipefail

modprobe zram num_devices=1 || true

if [ -b /dev/zram0 ]; then
    swapoff /dev/zram0 2>/dev/null || true
    echo 1 > /sys/block/zram0/reset 2>/dev/null || true
    echo lz4 > /sys/block/zram0/comp_algorithm 2>/dev/null || true
    # 1536 MB de swap comprimido na propria RAM (taxa media ~2.5x a 3x com LZ4)
    echo 1610612736 > /sys/block/zram0/disksize
    mkswap /dev/zram0 >/dev/null
    swapon -p 100 /dev/zram0
fi

# Ajustes de kernel para responsividade do desktop e jogos
sysctl -q -w vm.swappiness=100
sysctl -q -w vm.vfs_cache_pressure=50
sysctl -q -w vm.page-cluster=0
sysctl -q -w vm.dirty_background_ratio=5
sysctl -q -w vm.dirty_ratio=15

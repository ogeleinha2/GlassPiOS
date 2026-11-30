FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    bash ca-certificates curl git xz-utils \
    debootstrap qemu-user-static binfmt-support \
    parted dosfstools e2fsprogs util-linux udev \
    build-essential bc bison flex libssl-dev libncurses-dev \
    device-tree-compiler \
    gcc-arm-linux-gnueabihf g++-arm-linux-gnueabihf \
    gcc-aarch64-linux-gnu binutils-aarch64-linux-gnu \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src
ENTRYPOINT ["/bin/bash", "/src/build/build-img.sh"]

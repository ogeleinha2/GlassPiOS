# 🍓 GlassPi OS — Sistema Linux Ultra-Leve para Raspberry Pi 3 B+

**GlassPi OS** é um sistema operacional Linux super leve com visual **Windows 11 Dark Glass**, projetado especialmente para o **Raspberry Pi 3 Model B+ (1 GB RAM)** com suporte nativo à **minitela KeDei 3.5" 18-bit v1.1 (2017/9/9)** (acoplador HDMI + toque SPI) e **Monitores HDMI externos**.

---

## ✨ O que vem incluído

1. **Kernel Linux Ultra-Enxuto (`linux-kernel/`)**:
   - Configurado sob medida para o SoC **BCM2837** (`glasspi_bcm2837_defconfig`) em 32-bit `armhf` (economiza ~25% de RAM no Pi 3 B+ de 1 GB).
   - **ZRAM LZ4 de 1,5 GB** ativado no boot (`glasspi-zram.service`) para rodar Chromium + TikTok + WebGL sem travar por falta de memória.
   - **Driver de toque escrito do zero em C** (`kedei_v11_touch.c`) + **Device Tree Overlay** (`kedei35-v11.dts` → `kedei35-v11.dtbo`) com filtro mediano de 5 amostras para a KeDei 3.5" v1.1.
2. **Bônus Educacional — Kernel Bare-Metal do Zero (`baremetal-kernel/`)**:
   - Kernel 100% independente (sem Linux!) em **Assembly ARM64 + C** (`boot.S`, `uart.c`, `mbox.c`, `fb.c`, `kernel.c`).
   - Gera `kernel8.img`, inicializa o framebuffer HDMI via VideoCore Mailbox (funciona na KeDei 3.5" e no monitor HDMI!) e abre um mini-shell serial via UART.
3. **Suporte Híbrido: Mini Tela KeDei 3.5" ↔ Monitor HDMI**:
   - Como o Pi 3 B+ possui 1 saída HDMI física, o serviço `glasspi-displayd` detecta automaticamente o EDID ao ligar:
     - **Acoplador HDMI da KeDei 3.5" conectado:** entra em modo **720×480 escalado** (ou **480×320 nativo** em 1 clique), ativa layout responsivo compacto, toque resistivo calibrável e botão de teclado virtual.
     - **Cabo HDMI de Monitor/TV conectado:** aplica automaticamente **1280×720** ou **1920×1080** em tela cheia.
   - Atalho rápido na barra de tarefas (ou `Ctrl + Alt + D`) para alternar perfis na hora!
4. **Chromium Tunado (TikTok + Todos os Jogos de Navegador)**:
   - Flags em `/etc/chromium.d/glasspi-flags` com aceleração GPU VideoCore IV (`--use-gl=egl`, `--enable-gpu-rasterization`, `--enable-webgl2`, decodificação de vídeo H.264/FFmpeg) e limite de RAM por processo.
   - Atalho **TikTok** pré-configurado em modo WebApp mobile super leve (economiza ~35% de CPU/RAM na tela de 3.5").
5. **Área Arcade Completa na Área de Trabalho**:
   - Widget Arcade fixo no desktop + janela **GlassPi Arcade Hub** com:
     - **6 jogos nativos offline 60 FPS** (teclado, controle e botões touch na tela!): **Neon Snake**, **Glass Tetris**, **Cosmic Invaders**, **Cyber Breakout**, **Retro Pong** e **Flappy Pi**.
     - **RetroArch integrado** (NES, SNES, GBA, Mega Drive, MAME) com scanner automático de `/home/pi/ROMs` e pendrives USB.
     - **Hub de Jogos WebGL** (Poki, CrazyGames, Minecraft Classic, Krunker, Slither.io, 2048).
6. **GlassPi Store (estilo Microsoft Store)**:
   - Backend em Python puro (`glasspi_daemon.py`, ~12 MB de RAM) conectado ao **APT real do Debian** + instalação em 1 clique de **WebApps (0 MB)** (TikTok, YouTube, Spotify, Discord, WhatsApp Web, Poki, CrazyGames).

---

## 🖥️ Testar a Interface e os 6 Jogos AGORA no Windows

Você já pode abrir o desktop completo do GlassPi OS, testar a Loja, simular o tamanho da minitela KeDei 3.5" e jogar os 6 jogos do Arcade direto no seu PC:

1. Abra o arquivo `rootfs-overlay\opt\glasspi\ui\index.html` no seu navegador (ou execute `.\build\build-windows.ps1 -Mode preview`).
2. Clique no ícone de **Configurações Rápidas** (canto inferior direito) → **Modo 3.5"** para ver exatamente como o sistema se adapta à sua minitela KeDei!

---

## 💿 Como gerar o arquivo `.img` para gravar no Cartão SD

Como a compilação de um kernel Linux ARM + imagem `ext4` exige ferramentas Linux, você tem **3 opções fáceis**:

### Opção 1 (Mais fácil no Windows — 0 programas instalados): GitHub Actions na Nuvem (Grátis)
1. Crie um repositório no GitHub e envie esta pasta `GlassPiOS`.
2. Vá na aba **Actions** → **Build GlassPi OS (.img) for Raspberry Pi 3 B+** → **Run workflow**.
3. Aguarde a compilação automática e baixe o arquivo **`GlassPiOS-rpi3bplus.img.xz`** nos *Artifacts*.

### Opção 2: WSL2 Ubuntu no Windows
```powershell
wsl --install -d Ubuntu
# Após reiniciar e abrir o Ubuntu uma vez:
.\build\build-windows.ps1 -Mode wsl
```

### Opção 3: Docker Desktop no Windows ou Linux nativo
```powershell
.\build\build-windows.ps1 -Mode docker
```
*(No Linux nativo, basta rodar `sudo ./build/build-img.sh`.)*

---

## ⚡ Gravando no Cartão SD e Ligando na KeDei 3.5"

1. Baixe o **Raspberry Pi Imager** ou **Balena Etcher**.
2. Selecione `dist/GlassPiOS-rpi3bplus.img` (ou `.img.xz`) e grave no cartão microSD (mínimo 8 GB, recomendado 16 GB Classe 10).
3. **Para usar na Mini Tela KeDei 3.5" 18-bit v1.1 (2017/9/9):**
   - Encaixe a tela nos primeiros 26 pinos GPIO do Pi 3 B+ (alimentação + toque SPI).
   - Conecte a **peçinha acopladora HDMI** ligando a saída HDMI do Raspberry Pi à entrada HDMI da KeDei.
   - Ligue o Pi! Para calibrar o toque na primeira vez, abra **Tela 3.5" / HDMI → Calibrar Toque**.
4. **Para usar em um Monitor HDMI:**
   - Retire o acoplador da minitela e plugue o cabo HDMI do monitor. O sistema detecta automaticamente o monitor (ou clique em **Monitor HD** no painel rápido).
5. **Login padrão (se precisar via SSH/Terminal):** usuário `pi`, senha `glasspi`.

---

## 🧪 Como testar o Bônus: Mini-Kernel Bare-Metal (Sem Linux!)

Após o build, o arquivo `baremetal-kernel/kernel8.img` também fica salvo em `/boot/firmware/bonus-baremetal/kernel8.img`.
Para testar o kernel 100% do zero em outro cartão SD (FAT32):
1. Copie `bootcode.bin`, `start.elf`, `fixup.dat` e `kernel8.img` para a raiz do cartão FAT32.
2. Crie um `config.txt` contendo `arm_64bit=1` e `hdmi_force_hotplug=1`.
3. Ligue o Raspberry Pi 3 B+ — você verá a tela **GLASSPI KERNEL BARE-METAL ARM64** renderizada diretamente pelos nossos drivers em C/Assembly!

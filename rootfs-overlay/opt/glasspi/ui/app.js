/* ==========================================================================
   GlassPi OS Desktop Shell, Store Client, Display Switcher & System Controller
   Funciona 100% conectado ao glasspi_daemon.py no Raspberry Pi 3 B+
   E tambem roda em modo Preview Interativo direto no navegador do Windows!
   ========================================================================== */

(() => {
  const FALLBACK_CATALOG = [
    { id: "tiktok-webapp", name: "TikTok", category: "Redes & Vídeo", type: "webapp", url: "https://www.tiktok.com", profile: "app-mobile", icon: "🎵", color: "#ff0050", size: "WebApp (0 MB)", installed: true, description: "TikTok acelerado no Chromium em modo ultra-leve para Pi 3 B+." },
    { id: "youtube-webapp", name: "YouTube", category: "Redes & Vídeo", type: "webapp", url: "https://m.youtube.com", profile: "app-mobile", icon: "▶️", color: "#ff2e2e", size: "WebApp (0 MB)", installed: true, description: "YouTube leve em janela dedicada sem consumir RAM extra." },
    { id: "poki-webapp", name: "Poki Games", category: "Jogos Web", type: "webapp", url: "https://poki.com/br", profile: "app", icon: "🕹️", color: "#00d4ff", size: "WebApp (0 MB)", installed: true, description: "Centenas de jogos HTML5 e WebGL direto no Chromium." },
    { id: "crazygames-webapp", name: "CrazyGames", category: "Jogos Web", type: "webapp", url: "https://www.crazygames.com.br", profile: "app", icon: "🚀", color: "#7c3aed", size: "WebApp (0 MB)", installed: false, description: "Jogos de navegador 3D e 2D com suporte a WebGL." },
    { id: "spotify-webapp", name: "Spotify Web", category: "Redes & Vídeo", type: "webapp", url: "https://open.spotify.com", profile: "app", icon: "🎧", color: "#1db954", size: "WebApp (0 MB)", installed: false, description: "Spotify em janela nativa super leve." },
    { id: "discord-webapp", name: "Discord", category: "Redes & Vídeo", type: "webapp", url: "https://discord.com/app", profile: "app", icon: "👾", color: "#5865f2", size: "WebApp (0 MB)", installed: false, description: "Chat gamer sem pesar o cliente desktop." },
    { id: "retroarch", name: "RetroArch Arcade", category: "Emuladores", type: "apt", package: "retroarch", exec: "retroarch", icon: "🎮", color: "#38bdf8", size: "28 MB", installed: true, description: "Emulador NES, SNES, GBA, Mega Drive e MAME com OpenGL ES." },
    { id: "supertux", name: "SuperTux", category: "Jogos Linux", type: "apt", package: "supertux", exec: "supertux2", icon: "🐧", color: "#06b6d4", size: "140 MB", installed: false, description: "Jogo de plataforma 2D estilo Mario nativo no Linux." },
    { id: "dosbox", name: "DOSBox", category: "Emuladores", type: "apt", package: "dosbox", exec: "dosbox", icon: "💾", color: "#eab308", size: "4 MB", installed: false, description: "Emulador MS-DOS para clássicos como DOOM." },
    { id: "vlc", name: "VLC Media Player", category: "Ferramentas", type: "apt", package: "vlc", exec: "vlc", icon: "🎬", color: "#f97316", size: "45 MB", installed: false, description: "Player de vídeo e música universal." },
    { id: "geany", name: "Geany Code IDE", category: "Ferramentas", type: "apt", package: "geany", exec: "geany", icon: "⚡", color: "#ec4899", size: "8 MB", installed: false, description: "IDE super leve em C/Python para programar no Pi." },
    { id: "onboard", name: "Teclado Virtual Touch", category: "Sistema", type: "apt", package: "matchbox-keyboard", exec: "matchbox-keyboard", icon: "⌨️", color: "#38bdf8", size: "1 MB", installed: true, description: "Teclado na tela otimizado para KeDei 3.5\"." },
  ];

  let isLivePi = false;
  let catalog = [...FALLBACK_CATALOG];
  let activeCategory = "Todos";

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add("hidden"), 3000);
  }

  async function api(path, opts) {
    try {
      const res = await fetch(path, opts);
      if (!res.ok) throw new Error("HTTP " + res.status);
      isLivePi = true;
      return await res.json();
    } catch {
      return null;
    }
  }

  /* ================= RELÓGIO & TELEMETRIA ================= */
  function updateClock() {
    const now = new Date();
    $("#tb-clock").textContent = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  setInterval(updateClock, 1000);
  updateClock();

  async function refreshStats() {
    const data = await api("/api/stats");
    const st = data || {
      ram_used_mb: 168,
      ram_total_mb: 1024,
      zram_used_mb: 42,
      zram_total_mb: 1536,
      temp_c: 43.2,
      cpu_load: 0.18,
      display: { mode: document.body.classList.contains("sim-kedei") ? "kedei-720" : "monitor-720p", resolution: document.body.classList.contains("sim-kedei") ? "720x480" : "1280x720" },
    };

    $("#tb-ram").textContent = `RAM ${st.ram_used_mb}/${st.ram_total_mb}MB`;
    $("#qt-ram").textContent = `${st.ram_used_mb} MB`;
    $("#qt-temp").textContent = `${st.temp_c} °C`;
    $("#st-ram").textContent = `${st.ram_used_mb} / ${st.ram_total_mb} MB`;
    $("#st-zram").textContent = `${st.zram_used_mb} / ${st.zram_total_mb} MB`;
    $("#st-temp").textContent = `${st.temp_c} °C`;
    $("#st-load").textContent = String(st.cpu_load);
    $("#st-disp").textContent = `${st.display.mode} (${st.display.resolution})`;
    $("#tb-disp-icon").textContent = st.display.mode.startsWith("kedei") ? "📱" : "🖥️";
  }
  setInterval(refreshStats, 4000);

  /* ================= JANELAS & POPUPS ================= */
  function closePopups() {
    $("#start-menu").classList.add("hidden");
    $("#quick-panel").classList.add("hidden");
  }

  function openWindow(id) {
    closePopups();
    $$(".window").forEach(w => w.classList.add("hidden"));
    const win = $(`#win-${id}`);
    if (win) win.classList.remove("hidden");
    if (id === "store") renderStore();
    if (id === "arcade") loadRoms();
    if (id === "settings") refreshStats();
  }

  function closeWindow(id) {
    const win = $(`#win-${id}`);
    if (win) win.classList.add("hidden");
    if (id === "arcade") {
      GlassPiArcade.stop();
      $("#arcade-stage").classList.add("hidden");
      $("#arcade-selector").classList.remove("hidden");
    }
  }

  /* ================= LANÇAMENTO DE APPS / CHROMIUM / TIKTOK ================= */
  async function launchUrl(url, profile = "desktop", label = "Chromium") {
    closePopups();
    const res = await api("/api/launch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "browser", url, profile }),
    });
    if (res && res.ok) {
      showToast(`Abrindo ${label} no Chromium otimizado...`);
    } else {
      window.open(url, "_blank", "noopener");
      showToast(`Modo Preview: abrindo ${label} em nova aba`);
    }
  }

  async function launchApp(execCmd, label) {
    closePopups();
    const res = await api("/api/launch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "app", exec: execCmd }),
    });
    if (res && res.ok) showToast(`Iniciando ${label || execCmd}...`);
    else showToast(`No Raspberry Pi isso inicia nativamente: ${execCmd}`);
  }

  async function switchDisplay(mode) {
    closePopups();
    if (mode.startsWith("kedei")) document.body.classList.add("sim-kedei");
    else if (mode.startsWith("monitor")) document.body.classList.remove("sim-kedei");

    const res = await api("/api/display", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    });
    showToast(res && res.ok ? `Modo de vídeo aplicado: ${mode}` : `Preview alterado para perfil: ${mode}`);
    refreshStats();
  }

  /* ================= GLASSPI STORE ================= */
  async function loadCatalog() {
    const data = await api("/api/store/catalog");
    if (data && Array.isArray(data.items)) catalog = data.items;
    renderStore();
    renderStartMenu();
  }

  function renderStore(overrideItems) {
    const grid = $("#store-grid");
    const q = ($("#store-search").value || "").toLowerCase().trim();
    const source = overrideItems || catalog;

    const filtered = source.filter(item => {
      if (!overrideItems) {
        if (activeCategory === "Instalados" && !item.installed) return false;
        if (activeCategory !== "Todos" && activeCategory !== "Instalados" && item.category !== activeCategory) return false;
      }
      if (q && !(`${item.name} ${item.description} ${item.category}`).toLowerCase().includes(q)) return false;
      return true;
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="glass-card">Nenhum item encontrado. Clique em <b>Buscar APT</b> para pesquisar nos repositórios Debian Linux!</div>`;
      return;
    }

    grid.innerHTML = filtered.map(item => `
      <article class="store-card">
        <div>
          <div class="store-card-top">
            <div class="store-icon" style="background:${item.color || '#0284c7'}33;border:1px solid ${item.color || '#38bdf8'}">${item.icon || '📦'}</div>
            <div>
              <strong>${item.name}</strong>
              <small>${item.category} • ${item.size || 'APT'}</small>
            </div>
          </div>
          <p style="margin-top:8px">${item.description}</p>
        </div>
        <div class="store-card-actions">
          ${item.installed ? `<button class="btn-soft btn-sm" data-store-open="${item.id}">Abrir</button>` : ""}
          <button class="${item.installed ? 'btn-danger' : 'btn-primary'} btn-sm"
                  data-store-toggle="${item.id}"
                  data-store-type="${item.type}"
                  data-store-pkg="${item.package || ''}">
            ${item.installed ? "Remover" : "Instalar"}
          </button>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll("[data-store-open]").forEach(btn => {
      btn.onclick = () => {
        const item = source.find(i => i.id === btn.dataset.storeOpen);
        if (!item) return;
        if (item.type === "webapp") launchUrl(item.url, item.profile || "app", item.name);
        else launchApp(item.exec || item.package, item.name);
      };
    });

    grid.querySelectorAll("[data-store-toggle]").forEach(btn => {
      btn.onclick = async () => {
        const item = source.find(i => i.id === btn.dataset.storeToggle);
        if (!item) return;
        const endpoint = item.installed ? "/api/store/uninstall" : "/api/store/install";
        btn.disabled = true;
        btn.textContent = item.installed ? "Removendo..." : "Instalando...";

        const res = await api(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, type: item.type, package: item.package }),
        });

        if (res && res.job_id) {
          showToast(`APT em segundo plano: ${item.package}...`);
          setTimeout(loadCatalog, 5000);
        } else {
          item.installed = !item.installed;
          showToast(item.installed ? `${item.name} instalado com sucesso!` : `${item.name} removido.`);
          renderStore(overrideItems);
          renderStartMenu();
        }
      };
    });
  }

  /* ================= MENU INICIAR ================= */
  function renderStartMenu(filter = "") {
    const container = $("#start-pinned");
    const q = filter.toLowerCase().trim();
    const baseApps = [
      { name: "Chromium", icon: "🌐", onClick: () => launchUrl("https://www.google.com", "desktop", "Chromium") },
      { name: "TikTok", icon: "🎵", onClick: () => launchUrl("https://www.tiktok.com", "app-mobile", "TikTok") },
      { name: "Arcade", icon: "🕹️", onClick: () => openWindow("arcade") },
      { name: "Store", icon: "🛍️", onClick: () => openWindow("store") },
      { name: "Tela 3.5\"", icon: "📱", onClick: () => openWindow("settings") },
      ...catalog.filter(i => i.installed && !["tiktok-webapp"].includes(i.id)).slice(0, 7).map(i => ({
        name: i.name.split(" ")[0],
        icon: i.icon,
        onClick: () => i.type === "webapp" ? launchUrl(i.url, i.profile || "app", i.name) : launchApp(i.exec || i.package, i.name),
      })),
    ].filter(a => !q || a.name.toLowerCase().includes(q));

    container.innerHTML = "";
    baseApps.forEach(a => {
      const btn = document.createElement("button");
      btn.className = "start-app";
      btn.innerHTML = `<span>${a.icon}</span><b>${a.name}</b>`;
      btn.onclick = a.onClick;
      container.appendChild(btn);
    });
  }

  /* ================= ARCADE UI ================= */
  function initArcadeUI() {
    const sel = $("#arcade-selector");
    sel.innerHTML = GlassPiArcade.GAMES.map(g => `
      <div class="game-tile" data-play-card="${g.id}">
        <div class="game-tile-icon">${g.icon}</div>
        <strong>${g.name}</strong>
        <p>${g.desc}</p>
        <button class="btn-primary btn-sm">▶ Jogar</button>
      </div>
    `).join("");

    sel.querySelectorAll("[data-play-card]").forEach(el => {
      el.onclick = () => launchOfflineGame(el.dataset.playCard);
    });

    const webGrid = $("#web-games-grid");
    webGrid.innerHTML = GlassPiArcade.WEB_GAMES.map(w => `
      <div class="game-tile" data-web-url="${w.url}" data-web-name="${w.name}">
        <div class="game-tile-icon">${w.icon}</div>
        <strong>${w.name}</strong>
        <p>${w.desc}</p>
        <button class="btn-soft btn-sm">🌐 Abrir WebGL</button>
      </div>
    `).join("");
    webGrid.querySelectorAll("[data-web-url]").forEach(el => {
      el.onclick = () => launchUrl(el.dataset.webUrl, "app", el.dataset.webName);
    });

    GlassPiArcade.setScoreListener((sc, best) => {
      $("#stage-score").textContent = `Pontos: ${sc}`;
      $("#stage-best").textContent = `Recorde: ${best}`;
    });

    $("#arcade-back-btn").onclick = () => {
      GlassPiArcade.stop();
      $("#arcade-stage").classList.add("hidden");
      $("#arcade-selector").classList.remove("hidden");
    };
    $("#arcade-restart-btn").onclick = () => {
      const cur = GlassPiArcade.getCurrentGame();
      if (cur) GlassPiArcade.startGame(cur);
    };

    /* Touch controls para KeDei 3.5" */
    $$("#arcade-touch-pad .tbtn").forEach(btn => {
      const code = btn.dataset.key;
      const down = (e) => { e.preventDefault(); GlassPiArcade.pressKey(code, true); };
      const up = (e) => { e.preventDefault(); GlassPiArcade.pressKey(code, false); };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointerleave", up);
    });
  }

  function launchOfflineGame(id) {
    openWindow("arcade");
    $$(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.arcadeTab === "offline"));
    $$(".arcade-pane").forEach(p => p.classList.toggle("active", p.id === "arcade-pane-offline"));
    $("#arcade-selector").classList.add("hidden");
    $("#arcade-stage").classList.remove("hidden");
    const g = GlassPiArcade.GAMES.find(x => x.id === id);
    $("#stage-game-name").textContent = g ? `${g.icon} ${g.name}` : id;
    GlassPiArcade.startGame(id);
  }

  async function loadRoms() {
    const list = $("#roms-list");
    const data = await api("/api/arcade/roms");
    const roms = (data && data.roms) || [];
    if (!roms.length) {
      list.innerHTML = `<div class="glass-card">Nenhuma ROM encontrada em <code>/home/pi/ROMs</code> ou USB ainda. Copie arquivos <b>.nes, .sfc, .gba, .md, .zip</b> para jogar direto aqui!</div>`;
      return;
    }
    list.innerHTML = roms.map(r => `
      <div class="glass-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div><strong>${r.name}</strong><div class="muted" style="margin:2px 0 0">${r.system}</div></div>
        <button class="btn-primary btn-sm" data-rom-path="${r.path}">▶</button>
      </div>
    `).join("");
    list.querySelectorAll("[data-rom-path]").forEach(btn => {
      btn.onclick = () => api("/api/launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "rom", path: btn.dataset.romPath }),
      });
    });
  }

  /* ================= EVENTOS GLOBAIS ================= */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action], [data-close], [data-play], [data-display], [data-power], [data-arcade-tab]");
    if (!el) {
      if (!e.target.closest("#start-menu, #btn-start, #quick-panel, #btn-quick")) closePopups();
      return;
    }

    if (el.dataset.close) return closeWindow(el.dataset.close);
    if (el.dataset.play) return launchOfflineGame(el.dataset.play);
    if (el.dataset.display) return switchDisplay(el.dataset.display);

    if (el.dataset.arcadeTab) {
      const tab = el.dataset.arcadeTab;
      $$(".tab-btn").forEach(b => b.classList.toggle("active", b === el));
      $$(".arcade-pane").forEach(p => p.classList.toggle("active", p.id === `arcade-pane-${tab}`));
      if (tab !== "offline") GlassPiArcade.stop();
      return;
    }

    if (el.dataset.power) {
      api("/api/power", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: el.dataset.power }),
      });
      showToast(el.dataset.power === "reboot" ? "Reiniciando Raspberry Pi..." : "Desligando Raspberry Pi...");
      return;
    }

    const act = el.dataset.action;
    if (act === "open-window") openWindow(el.dataset.win);
    if (act === "launch-browser") launchUrl("https://www.google.com", "desktop", "Chromium");
    if (act === "launch-tiktok") launchUrl("https://www.tiktok.com", "app-mobile", "TikTok");
    if (act === "launch-poki") launchUrl("https://poki.com/br", "app", "Poki Games");
    if (act === "launch-retroarch") launchApp("retroarch", "RetroArch");
    if (act === "launch-app") launchApp(el.dataset.exec, el.textContent.trim());
  });

  $("#btn-start").onclick = (e) => {
    e.stopPropagation();
    $("#quick-panel").classList.add("hidden");
    $("#start-menu").classList.toggle("hidden");
  };
  $("#btn-quick").onclick = (e) => {
    e.stopPropagation();
    $("#start-menu").classList.add("hidden");
    $("#quick-panel").classList.toggle("hidden");
  };

  $("#start-search-input").oninput = (e) => renderStartMenu(e.target.value);
  $("#store-search").oninput = () => renderStore();

  $$(".store-cat").forEach(btn => {
    btn.onclick = () => {
      activeCategory = btn.dataset.cat;
      $$(".store-cat").forEach(b => b.classList.toggle("active", b === btn));
      renderStore();
    };
  });

  $("#store-apt-search-btn").onclick = async () => {
    const q = $("#store-search").value.trim();
    if (!q) return renderStore();
    showToast(`Pesquisando "${q}" nos repositórios APT...`);
    const data = await api(`/api/store/search?q=${encodeURIComponent(q)}`);
    if (data && data.items && data.items.length) {
      renderStore(data.items);
    } else {
      showToast("Mostrando resultados do catálogo local (conecte no Pi para APT online).");
      renderStore();
    }
  };

  const toggle35 = () => {
    document.body.classList.toggle("sim-kedei");
    showToast(document.body.classList.contains("sim-kedei") ? "Simulando minitela KeDei 3.5\" (720×480)" : "Modo Monitor HDMI completo");
    refreshStats();
  };
  $("#toggle-compact-preview").onclick = toggle35;
  $("#quick-preview-35").onclick = toggle35;

  /* Inicializacao */
  initArcadeUI();
  loadCatalog();
  refreshStats();
})();

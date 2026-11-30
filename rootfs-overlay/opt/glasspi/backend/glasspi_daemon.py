#!/usr/bin/env python3
"""
GlassPi OS Local System & Store Daemon (Zero external dependencies, ~12 MB RAM)
Serves the Windows 11 Dark Glass Desktop Shell on 127.0.0.1:8765 and provides
real Linux system integration:
  - GlassPi Store (APT install/remove/search + 1-click WebApps)
  - Live Pi 3 B+ Telemetry (CPU, RAM, ZRAM, Temp, Display Mode)
  - KeDei 3.5" 18-bit v1.1 <-> HDMI Monitor switcher
  - RetroArch ROM scanner & app launcher
"""

import json
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
UI_DIR = BASE_DIR / "ui"
CATALOG_PATH = Path(__file__).resolve().parent / "catalog.json"
STATE_DIR = Path(os.environ.get("GLASSPI_STATE_DIR", "/var/lib/glasspi"))
WEBAPPS_STATE = STATE_DIR / "webapps.json"
HOST = "127.0.0.1"
PORT = int(os.environ.get("GLASSPI_PORT", "8765"))

PKG_RE = re.compile(r"^[a-z0-9][a-z0-9+.\-]{0,63}$")
URL_RE = re.compile(r"^https?://[^\s\"'<>]{3,512}$")

JOBS = {}
JOBS_LOCK = threading.Lock()


def ensure_state_dir():
    try:
        STATE_DIR.mkdir(parents=True, exist_ok=True)
    except OSError:
        pass


def load_catalog():
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def load_installed_webapps():
    if WEBAPPS_STATE.exists():
        try:
            return set(json.loads(WEBAPPS_STATE.read_text(encoding="utf-8")))
        except Exception:
            pass
    return {item["id"] for item in load_catalog() if item.get("type") == "webapp" and item.get("preinstalled")}


def save_installed_webapps(webapp_ids):
    ensure_state_dir()
    try:
        WEBAPPS_STATE.write_text(json.dumps(sorted(webapp_ids)), encoding="utf-8")
    except OSError:
        pass


def is_apt_installed(pkg_name):
    if not shutil.which("dpkg-query"):
        return False
    res = subprocess.run(
        ["dpkg-query", "-W", "-f=${Status}", pkg_name],
        capture_output=True,
        text=True,
        timeout=3,
    )
    return res.returncode == 0 and "install ok installed" in res.stdout


def get_system_stats():
    ram_total, ram_avail, swap_total, swap_free = 1024, 720, 1536, 1536
    try:
        info = {}
        with open("/proc/meminfo", "r", encoding="utf-8") as f:
            for line in f:
                parts = line.split()
                if len(parts) >= 2:
                    info[parts[0].rstrip(":")] = int(parts[1]) // 1024
        ram_total = info.get("MemTotal", 1024)
        ram_avail = info.get("MemAvailable", ram_total // 2)
        swap_total = info.get("SwapTotal", 0)
        swap_free = info.get("SwapFree", 0)
    except OSError:
        pass

    temp_c = 44.0
    try:
        raw = Path("/sys/class/thermal/thermal_zone0/temp").read_text(encoding="utf-8").strip()
        temp_c = round(int(raw) / 1000.0, 1)
    except Exception:
        pass

    load_1m = 0.25
    try:
        load_1m = round(os.getloadavg()[0], 2)
    except Exception:
        pass

    display = {"mode": "kedei-720", "resolution": "720x480"}
    if shutil.which("/opt/glasspi/bin/glasspi-display-mode"):
        try:
            out = subprocess.check_output(
                ["/opt/glasspi/bin/glasspi-display-mode", "status"],
                text=True,
                timeout=3,
            ).strip()
            display = json.loads(out)
        except Exception:
            pass

    return {
        "ram_total_mb": ram_total,
        "ram_used_mb": max(0, ram_total - ram_avail),
        "zram_total_mb": swap_total,
        "zram_used_mb": max(0, swap_total - swap_free),
        "temp_c": temp_c,
        "cpu_load": load_1m,
        "display": display,
        "platform": "Raspberry Pi 3 B+ (GlassPi OS)",
    }


def scan_roms():
    roms = []
    exts = {
        ".nes": "NES",
        ".sfc": "SNES",
        ".smc": "SNES",
        ".gba": "GBA",
        ".gb": "GameBoy",
        ".gbc": "GBC",
        ".md": "Mega Drive",
        ".gen": "Mega Drive",
        ".zip": "Arcade / MAME",
    }
    search_roots = [Path("/home/pi/ROMs"), Path("/media")]
    for root in search_roots:
        if not root.exists():
            continue
        for dirpath, _, filenames in os.walk(root):
            for fname in sorted(filenames):
                ext = Path(fname).suffix.lower()
                if ext in exts:
                    full = Path(dirpath) / fname
                    roms.append({
                        "name": full.stem,
                        "system": exts[ext],
                        "path": str(full),
                    })
                    if len(roms) >= 200:
                        return roms
    return roms


def run_apt_job(job_id, action, package):
    with JOBS_LOCK:
        JOBS[job_id]["status"] = "running"
    try:
        cmd = ["sudo", "-n", "apt-get", "-y"]
        if action == "install":
            subprocess.run(["sudo", "-n", "apt-get", "update", "-qq"], timeout=120, check=False)
            cmd.extend(["install", "--no-install-recommends", package])
        else:
            cmd.extend(["remove", package])

        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        with JOBS_LOCK:
            JOBS[job_id]["status"] = "done" if proc.returncode == 0 else "error"
            JOBS[job_id]["log"] = (proc.stdout + "\n" + proc.stderr)[-1200:]
    except Exception as exc:
        with JOBS_LOCK:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["log"] = str(exc)


class GlassPiHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(UI_DIR), **kwargs)

    def log_message(self, format, *args):
        return  # Keep logs quiet to save SD card wear

    def send_json(self, data, status=200):
        payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 65536:
            return {}
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            return self.send_json({"ok": True, "os": "GlassPi OS 1.0"})

        if path == "/api/stats":
            return self.send_json(get_system_stats())

        if path == "/api/store/catalog":
            catalog = load_catalog()
            webapps = load_installed_webapps()
            for item in catalog:
                if item["type"] == "webapp":
                    item["installed"] = item["id"] in webapps
                else:
                    item["installed"] = is_apt_installed(item["package"])
            return self.send_json({"items": catalog})

        if path == "/api/store/search":
            qs = urllib.parse.parse_qs(parsed.query)
            q = (qs.get("q", [""])[0]).strip()[:64]
            results = []
            if q and shutil.which("apt-cache"):
                try:
                    out = subprocess.check_output(
                        ["apt-cache", "search", "--names-only", q],
                        text=True,
                        timeout=5,
                    )
                    for line in out.splitlines()[:25]:
                        if " - " in line:
                            pkg, desc = line.split(" - ", 1)
                            pkg = pkg.strip()
                            if PKG_RE.match(pkg):
                                results.append({
                                    "id": f"apt-{pkg}",
                                    "name": pkg,
                                    "category": "Repositório APT",
                                    "type": "apt",
                                    "package": pkg,
                                    "exec": pkg,
                                    "icon": "📦",
                                    "color": "#38bdf8",
                                    "size": "APT",
                                    "installed": is_apt_installed(pkg),
                                    "description": desc.strip(),
                                })
                except Exception:
                    pass
            return self.send_json({"items": results})

        if path == "/api/store/jobs":
            with JOBS_LOCK:
                return self.send_json({"jobs": JOBS})

        if path == "/api/arcade/roms":
            return self.send_json({"roms": scan_roms()})

        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        body = self.read_json()

        if path in ("/api/store/install", "/api/store/uninstall"):
            action = "install" if path.endswith("/install") else "uninstall"
            item_type = body.get("type", "webapp")
            item_id = str(body.get("id", ""))

            if item_type == "webapp":
                webapps = load_installed_webapps()
                if action == "install":
                    webapps.add(item_id)
                else:
                    webapps.discard(item_id)
                save_installed_webapps(webapps)
                return self.send_json({"ok": True, "installed": action == "install"})

            pkg = str(body.get("package", "")).strip()
            if not PKG_RE.match(pkg):
                return self.send_json({"ok": False, "error": "Pacote inválido"}, 400)

            job_id = f"{action}-{pkg}-{int(time.time())}"
            with JOBS_LOCK:
                JOBS[job_id] = {"id": job_id, "action": action, "package": pkg, "status": "queued", "log": ""}
            t = threading.Thread(target=run_apt_job, args=(job_id, action, pkg), daemon=True)
            t.start()
            return self.send_json({"ok": True, "job_id": job_id})

        if path == "/api/launch":
            kind = body.get("kind", "browser")
            env = os.environ.copy()
            env.setdefault("DISPLAY", ":0")

            if kind in ("browser", "webapp"):
                url = str(body.get("url", "https://www.google.com"))
                profile = str(body.get("profile", "desktop"))
                if not URL_RE.match(url):
                    return self.send_json({"ok": False, "error": "URL inválida"}, 400)
                if profile not in ("desktop", "mobile", "app", "app-mobile"):
                    profile = "desktop"
                subprocess.Popen(["/opt/glasspi/bin/glasspi-browser", url, profile], env=env)
                return self.send_json({"ok": True})

            if kind == "app":
                cmd = str(body.get("exec", "")).strip()
                allowed = {item.get("exec") for item in load_catalog() if item.get("exec")}
                if cmd not in allowed and not PKG_RE.match(cmd):
                    return self.send_json({"ok": False, "error": "App não permitido"}, 400)
                subprocess.Popen([cmd], env=env)
                return self.send_json({"ok": True})

            if kind == "rom":
                rom_path = str(body.get("path", ""))
                if rom_path and os.path.isfile(rom_path):
                    subprocess.Popen(["retroarch", rom_path], env=env)
                    return self.send_json({"ok": True})
                return self.send_json({"ok": False, "error": "ROM não encontrada"}, 404)

            return self.send_json({"ok": False, "error": "Ação desconhecida"}, 400)

        if path == "/api/display":
            mode = str(body.get("mode", "auto"))
            if mode not in ("auto", "kedei-720", "kedei-480", "monitor-720p", "monitor-1080p"):
                return self.send_json({"ok": False, "error": "Modo inválido"}, 400)
            subprocess.Popen(["sudo", "-n", "/opt/glasspi/bin/glasspi-display-mode", mode])
            return self.send_json({"ok": True, "mode": mode})

        if path == "/api/power":
            action = str(body.get("action", ""))
            if action == "reboot":
                subprocess.Popen(["sudo", "-n", "systemctl", "reboot"])
                return self.send_json({"ok": True})
            if action == "poweroff":
                subprocess.Popen(["sudo", "-n", "systemctl", "poweroff"])
                return self.send_json({"ok": True})
            return self.send_json({"ok": False, "error": "Ação inválida"}, 400)

        return self.send_json({"ok": False, "error": "Endpoint não encontrado"}, 404)


def main():
    ensure_state_dir()
    server = ThreadingHTTPServer((HOST, PORT), GlassPiHandler)
    print(f"GlassPi OS Daemon running at http://{HOST}:{PORT}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()

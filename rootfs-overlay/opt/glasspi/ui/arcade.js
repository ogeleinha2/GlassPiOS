/* ==========================================================================
   GlassPi Arcade Engine — 6 Jogos Nativos Offline Ultra-Leves (60 FPS)
   Funciona com Teclado, Mouse, Controle Gamepad e Toque na KeDei 3.5"!
   ========================================================================== */

window.GlassPiArcade = (() => {
  const GAMES = [
    { id: "snake",    name: "Neon Snake",      icon: "🐍", desc: "Coma energia neon e cresça sem bater nas bordas." },
    { id: "tetris",   name: "Glass Tetris",    icon: "🧱", desc: "Empilhe blocos de vidro e limpe linhas." },
    { id: "invaders", name: "Cosmic Invaders", icon: "👾", desc: "Defenda o Pi de ondas de alienígenas retrô." },
    { id: "breakout", name: "Cyber Breakout",  icon: "⚡", desc: "Destrua todos os blocos com a bola de plasma." },
    { id: "pong",     name: "Retro Pong",      icon: "🏓", desc: "Desafie a IA no clássico arcade 60 FPS." },
    { id: "flappy",   name: "Flappy Pi",       icon: "🐦", desc: "Toque ou pressione Espaço para passar pelos tubos." },
  ];

  const WEB_GAMES = [
    { name: "Poki Games",        icon: "🕹️", url: "https://poki.com/br",              desc: "Subway Surfers, Temple Run, Stickman e +1000 jogos." },
    { name: "CrazyGames",        icon: "🚀", url: "https://www.crazygames.com.br",     desc: "Jogos WebGL 3D, corrida, FPS e ação no navegador." },
    { name: "Minecraft Classic", icon: "⛏️", url: "https://classic.minecraft.net",     desc: "Minecraft oficial rodando direto no Chromium!" },
    { name: "Krunker.io FPS",    icon: "🔫", url: "https://krunker.io",                desc: "FPS multiplayer leve otimizado para WebGL." },
    { name: "Slither.io",        icon: "🐍", url: "https://slither.io",                desc: "Arena multiplayer online leve." },
    { name: "2048 Clássico",     icon: "🔢", url: "https://play2048.co",               desc: "Puzzle perfeito para a minitela touch de 3.5\"." },
  ];

  let canvas, ctx;
  let rafId = null;
  let currentGame = null;
  let score = 0;
  let keys = {};
  let onScoreCb = () => {};

  function getBest(id) {
    return parseInt(localStorage.getItem(`glasspi_best_${id}`) || "0", 10);
  }
  function setScore(val) {
    score = val;
    if (currentGame && score > getBest(currentGame)) {
      localStorage.setItem(`glasspi_best_${currentGame}`, String(score));
    }
    onScoreCb(score, currentGame ? getBest(currentGame) : 0);
  }

  function stop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    keys = {};
  }

  function pressKey(code, down) {
    keys[code] = down;
    if (down && activeKeyHandler) activeKeyHandler(code);
  }

  let activeKeyHandler = null;

  /* ---------------------- 1. NEON SNAKE ---------------------- */
  function startSnake() {
    const grid = 20, cols = 21, rows = 15;
    let snake = [{ x: 10, y: 7 }, { x: 9, y: 7 }, { x: 8, y: 7 }];
    let dir = { x: 1, y: 0 }, nextDir = { x: 1, y: 0 };
    let food = { x: 15, y: 7 };
    let alive = true, lastStep = 0;

    function spawnFood() {
      food = { x: Math.floor(Math.random() * cols), y: Math.floor(Math.random() * rows) };
    }

    activeKeyHandler = (code) => {
      if (code === "ArrowUp" && dir.y === 0) nextDir = { x: 0, y: -1 };
      if (code === "ArrowDown" && dir.y === 0) nextDir = { x: 0, y: 1 };
      if (code === "ArrowLeft" && dir.x === 0) nextDir = { x: -1, y: 0 };
      if (code === "ArrowRight" && dir.x === 0) nextDir = { x: 1, y: 0 };
      if (code === "Space" && !alive) startGame("snake");
    };

    function loop(ts) {
      rafId = requestAnimationFrame(loop);
      const speed = Math.max(70, 145 - score * 2);
      if (alive && ts - lastStep > speed) {
        lastStep = ts;
        dir = nextDir;
        const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
        if (head.x < 0 || head.x >= cols || head.y < 0 || head.y >= rows ||
            snake.some(s => s.x === head.x && s.y === head.y)) {
          alive = false;
        } else {
          snake.unshift(head);
          if (head.x === food.x && head.y === food.y) {
            setScore(score + 10);
            spawnFood();
          } else {
            snake.pop();
          }
        }
      }

      ctx.fillStyle = "#060b16";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      ctx.arc(food.x * grid + grid / 2, food.y * grid + grid / 2, 7, 0, Math.PI * 2);
      ctx.fill();

      snake.forEach((s, i) => {
        ctx.fillStyle = i === 0 ? "#38bdf8" : "#0ea5e9";
        ctx.fillRect(s.x * grid + 2, s.y * grid + 2, grid - 4, grid - 4);
      });

      if (!alive) drawGameOver("FIM DE JOGO! Espaço/Reiniciar");
    }
    rafId = requestAnimationFrame(loop);
  }

  /* ---------------------- 2. GLASS TETRIS ---------------------- */
  function startTetris() {
    const COLS = 10, ROWS = 15, SIZE = 20, OX = 110;
    const COLORS = [null, "#38bdf8", "#818cf8", "#f43f5e", "#22c55e", "#f59e0b", "#a855f7", "#06b6d4"];
    const SHAPES = [
      [[1,1,1,1]],
      [[2,2],[2,2]],
      [[0,3,0],[3,3,3]],
      [[4,0,0],[4,4,4]],
      [[0,0,5],[5,5,5]],
      [[0,6,6],[6,6,0]],
      [[7,7,0],[0,7,7]],
    ];
    const board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    let piece = null, alive = true, lastDrop = 0;

    function spawn() {
      const m = SHAPES[Math.floor(Math.random() * SHAPES.length)].map(r => [...r]);
      piece = { m, x: Math.floor((COLS - m[0].length) / 2), y: 0 };
      if (collides(piece.m, piece.x, piece.y)) alive = false;
    }

    function collides(m, px, py) {
      for (let y = 0; y < m.length; y++) {
        for (let x = 0; x < m[y].length; x++) {
          if (!m[y][x]) continue;
          const nx = px + x, ny = py + y;
          if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
          if (ny >= 0 && board[ny][nx]) return true;
        }
      }
      return false;
    }

    function rotate(m) {
      return m[0].map((_, i) => m.map(row => row[i]).reverse());
    }

    function merge() {
      piece.m.forEach((row, y) => row.forEach((v, x) => {
        if (v && piece.y + y >= 0) board[piece.y + y][piece.x + x] = v;
      }));
      let cleared = 0;
      for (let y = ROWS - 1; y >= 0; y--) {
        if (board[y].every(v => v !== 0)) {
          board.splice(y, 1);
          board.unshift(Array(COLS).fill(0));
          cleared++;
          y++;
        }
      }
      if (cleared) setScore(score + cleared * 100);
      spawn();
    }

    spawn();

    activeKeyHandler = (code) => {
      if (!alive) { if (code === "Space") startGame("tetris"); return; }
      if (code === "ArrowLeft" && !collides(piece.m, piece.x - 1, piece.y)) piece.x--;
      if (code === "ArrowRight" && !collides(piece.m, piece.x + 1, piece.y)) piece.x++;
      if (code === "ArrowDown" && !collides(piece.m, piece.x, piece.y + 1)) piece.y++;
      if (code === "ArrowUp" || code === "Space") {
        const r = rotate(piece.m);
        if (!collides(r, piece.x, piece.y)) piece.m = r;
      }
    };

    function loop(ts) {
      rafId = requestAnimationFrame(loop);
      if (alive && ts - lastDrop > Math.max(180, 520 - Math.floor(score / 2))) {
        lastDrop = ts;
        if (!collides(piece.m, piece.x, piece.y + 1)) piece.y++;
        else merge();
      }

      ctx.fillStyle = "#060b16";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "rgba(56,189,248,0.35)";
      ctx.strokeRect(OX - 1, 0, COLS * SIZE + 2, ROWS * SIZE);

      board.forEach((row, y) => row.forEach((v, x) => {
        if (v) {
          ctx.fillStyle = COLORS[v];
          ctx.fillRect(OX + x * SIZE + 1, y * SIZE + 1, SIZE - 2, SIZE - 2);
        }
      }));
      if (piece) {
        piece.m.forEach((row, y) => row.forEach((v, x) => {
          if (v) {
            ctx.fillStyle = COLORS[v];
            ctx.fillRect(OX + (piece.x + x) * SIZE + 1, (piece.y + y) * SIZE + 1, SIZE - 2, SIZE - 2);
          }
        }));
      }
      if (!alive) drawGameOver("GAME OVER! Espaço/Reiniciar");
    }
    rafId = requestAnimationFrame(loop);
  }

  /* ---------------------- 3. COSMIC INVADERS ---------------------- */
  function startInvaders() {
    let px = 195, bullets = [], enemies = [], dir = 1, alive = true, lastShot = 0;

    function spawnWave() {
      enemies = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 8; c++) {
          enemies.push({ x: 35 + c * 44, y: 28 + r * 30, w: 26, h: 18, alive: true });
        }
      }
    }
    spawnWave();

    function fire() {
      const now = performance.now();
      if (now - lastShot < 220) return;
      lastShot = now;
      bullets.push({ x: px + 14, y: 264 });
    }

    activeKeyHandler = (code) => {
      if (code === "Space" || code === "ArrowUp") {
        if (!alive) startGame("invaders"); else fire();
      }
    };

    function loop() {
      rafId = requestAnimationFrame(loop);
      if (alive) {
        if (keys["ArrowLeft"]) px = Math.max(8, px - 4.5);
        if (keys["ArrowRight"]) px = Math.min(canvas.width - 38, px + 4.5);
        if (keys["Space"]) fire();

        bullets.forEach(b => b.y -= 7);
        bullets = bullets.filter(b => b.y > -10);

        let hitEdge = false;
        enemies.forEach(e => {
          if (!e.alive) return;
          e.x += dir * (1.0 + score * 0.002);
          if (e.x < 10 || e.x + e.w > canvas.width - 10) hitEdge = true;
          if (e.y + e.h >= 260) alive = false;
        });
        if (hitEdge) {
          dir *= -1;
          enemies.forEach(e => { e.y += 14; });
        }

        bullets.forEach(b => {
          enemies.forEach(e => {
            if (e.alive && b.x > e.x && b.x < e.x + e.w && b.y > e.y && b.y < e.y + e.h) {
              e.alive = false;
              b.y = -999;
              setScore(score + 25);
            }
          });
        });

        if (enemies.every(e => !e.alive)) spawnWave();
      }

      ctx.fillStyle = "#060b16";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(px, 270, 30, 12);
      ctx.fillRect(px + 10, 262, 10, 8);

      ctx.fillStyle = "#fbbf24";
      bullets.forEach(b => ctx.fillRect(b.x - 2, b.y, 4, 10));

      enemies.forEach(e => {
        if (!e.alive) return;
        ctx.fillStyle = "#a855f7";
        ctx.fillRect(e.x, e.y, e.w, e.h);
        ctx.fillStyle = "#060b16";
        ctx.fillRect(e.x + 5, e.y + 5, 4, 4);
        ctx.fillRect(e.x + e.w - 9, e.y + 5, 4, 4);
      });

      if (!alive) drawGameOver("INVADIDO! Espaço/Reiniciar");
    }
    rafId = requestAnimationFrame(loop);
  }

  /* ---------------------- 4. CYBER BREAKOUT ---------------------- */
  function startBreakout() {
    let padX = 170, ball = { x: 210, y: 200, vx: 3.1, vy: -3.2 }, alive = true;
    const bricks = [];
    const colors = ["#f43f5e", "#f59e0b", "#22c55e", "#38bdf8", "#818cf8"];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 8; c++) {
        bricks.push({ x: 14 + c * 50, y: 24 + r * 20, w: 44, h: 14, color: colors[r], alive: true });
      }
    }

    activeKeyHandler = (code) => {
      if (code === "Space" && !alive) startGame("breakout");
    };

    function loop() {
      rafId = requestAnimationFrame(loop);
      if (alive) {
        if (keys["ArrowLeft"]) padX = Math.max(4, padX - 5.5);
        if (keys["ArrowRight"]) padX = Math.min(canvas.width - 84, padX + 5.5);

        ball.x += ball.vx;
        ball.y += ball.vy;
        if (ball.x < 6 || ball.x > canvas.width - 6) ball.vx *= -1;
        if (ball.y < 6) ball.vy *= -1;
        if (ball.y > canvas.height) alive = false;

        if (ball.y >= 266 && ball.y <= 280 && ball.x >= padX && ball.x <= padX + 80 && ball.vy > 0) {
          ball.vy *= -1;
          ball.vx = ((ball.x - (padX + 40)) / 40) * 4.2;
        }

        bricks.forEach(b => {
          if (b.alive && ball.x > b.x && ball.x < b.x + b.w && ball.y > b.y && ball.y < b.y + b.h) {
            b.alive = false;
            ball.vy *= -1;
            setScore(score + 15);
          }
        });
        if (bricks.every(b => !b.alive)) bricks.forEach(b => b.alive = true);
      }

      ctx.fillStyle = "#060b16";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      bricks.forEach(b => {
        if (!b.alive) return;
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.w, b.h);
      });
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(padX, 272, 80, 10);

      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 6, 0, Math.PI * 2);
      ctx.fill();

      if (!alive) drawGameOver("FIM DE JOGO! Espaço/Reiniciar");
    }
    rafId = requestAnimationFrame(loop);
  }

  /* ---------------------- 5. RETRO PONG ---------------------- */
  function startPong() {
    let py = 120, ay = 120, aiScore = 0;
    let ball = { x: 210, y: 150, vx: 3.6, vy: 2.4 };
    activeKeyHandler = null;

    function resetBall(dir) {
      ball = { x: 210, y: 150, vx: 3.6 * dir, vy: (Math.random() * 4 - 2) };
    }

    function loop() {
      rafId = requestAnimationFrame(loop);
      if (keys["ArrowUp"]) py = Math.max(4, py - 5);
      if (keys["ArrowDown"]) py = Math.min(canvas.height - 64, py + 5);

      if (ay + 30 < ball.y) ay += 3.1;
      if (ay + 30 > ball.y) ay -= 3.1;
      ay = Math.max(4, Math.min(canvas.height - 64, ay));

      ball.x += ball.vx;
      ball.y += ball.vy;
      if (ball.y < 6 || ball.y > canvas.height - 6) ball.vy *= -1;

      if (ball.x <= 24 && ball.y >= py && ball.y <= py + 60 && ball.vx < 0) {
        ball.vx = Math.abs(ball.vx) * 1.05;
        ball.vy += (ball.y - (py + 30)) * 0.08;
      }
      if (ball.x >= canvas.width - 24 && ball.y >= ay && ball.y <= ay + 60 && ball.vx > 0) {
        ball.vx = -Math.abs(ball.vx) * 1.05;
      }

      if (ball.x > canvas.width) { setScore(score + 1); resetBall(-1); }
      if (ball.x < 0) { aiScore++; resetBall(1); }

      ctx.fillStyle = "#060b16";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(210, 0); ctx.lineTo(210, 300); ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(12, py, 10, 60);
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(canvas.width - 22, ay, 10, 60);

      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(ball.x, ball.y, 6, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(`VOCÊ ${score}`, 90, 30);
      ctx.fillText(`IA ${aiScore}`, 280, 30);
    }
    rafId = requestAnimationFrame(loop);
  }

  /* ---------------------- 6. FLAPPY PI ---------------------- */
  function startFlappy() {
    let by = 140, bv = 0, alive = true;
    let pipes = [{ x: 320, gapY: 110 }, { x: 520, gapY: 140 }];

    function flap() {
      if (!alive) { startGame("flappy"); return; }
      bv = -5.2;
    }

    activeKeyHandler = (code) => {
      if (code === "Space" || code === "ArrowUp") flap();
    };
    canvas.onclick = flap;

    function loop() {
      rafId = requestAnimationFrame(loop);
      if (alive) {
        bv += 0.28;
        by += bv;
        if (by < 8 || by > canvas.height - 8) alive = false;

        pipes.forEach(p => {
          p.x -= 2.6;
          if (p.x < -40) {
            p.x = canvas.width + 20;
            p.gapY = 60 + Math.random() * 140;
            p.scored = false;
          }
          if (!p.scored && p.x + 36 < 90) {
            p.scored = true;
            setScore(score + 1);
          }
          if (90 + 10 > p.x && 90 - 10 < p.x + 36) {
            if (by - 10 < p.gapY - 46 || by + 10 > p.gapY + 46) alive = false;
          }
        });
      }

      ctx.fillStyle = "#060b16";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#22c55e";
      pipes.forEach(p => {
        ctx.fillRect(p.x, 0, 36, p.gapY - 46);
        ctx.fillRect(p.x, p.gapY + 46, 36, canvas.height - (p.gapY + 46));
      });

      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.arc(90, by, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(98, by - 3, 7, 5);

      if (!alive) drawGameOver("BATEU! Toque/Espaço p/ jogar");
    }
    rafId = requestAnimationFrame(loop);
  }

  function drawGameOver(msg) {
    ctx.fillStyle = "rgba(4, 7, 15, 0.72)";
    ctx.fillRect(0, 115, canvas.width, 70);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(msg, canvas.width / 2, 156);
    ctx.textAlign = "left";
  }

  function startGame(id) {
    stop();
    canvas = document.getElementById("arcade-canvas");
    ctx = canvas.getContext("2d");
    canvas.onclick = null;
    currentGame = id;
    setScore(0);

    const starters = {
      snake: startSnake,
      tetris: startTetris,
      invaders: startInvaders,
      breakout: startBreakout,
      pong: startPong,
      flappy: startFlappy,
    };
    if (starters[id]) starters[id]();
  }

  window.addEventListener("keydown", (e) => {
    if (!currentGame) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
      pressKey(e.code, true);
    }
  });
  window.addEventListener("keyup", (e) => {
    if (keys[e.code]) keys[e.code] = false;
  });

  return {
    GAMES,
    WEB_GAMES,
    startGame,
    stop,
    pressKey,
    setScoreListener: (fn) => { onScoreCb = fn; },
    getCurrentGame: () => currentGame,
  };
})();

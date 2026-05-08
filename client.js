const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const ui = {
  phase: document.getElementById('phase'), status: document.getElementById('status'), win: document.getElementById('win'),
  joinBtn: document.getElementById('joinBtn'), startBtn: document.getElementById('startBtn'), actionBtn: document.getElementById('actionBtn'),
  room: document.getElementById('room'), name: document.getElementById('name'),
};

let state = { players: [], tasks: [], bodies: [], phase: 'lobby', map: { w: 1600, h: 900 }, win: '' };
let playerId = null;
const keys = new Set();

const api = (route, payload = {}) => fetch(`/api/${route}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ room: ui.room.value.trim(), id: playerId, ...payload }),
}).then((r) => r.json());

function resize() {
  canvas.width = innerWidth * devicePixelRatio;
  canvas.height = innerHeight * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}
resize();
addEventListener('resize', resize);

async function join() {
  const res = await api('join', { name: ui.name.value.trim() });
  if (res.ok) {
    playerId = res.id;
    ui.status.textContent = 'Подключено';
  }
}

async function sync() {
  if (!playerId) return;
  const res = await api('state');
  if (!res.ok) return;
  state = res.state;
  const me = getSelf();
  ui.phase.textContent = `Фаза: ${state.phase}`;
  ui.win.textContent = state.win || '';
  if (me) ui.status.textContent = `${me.impostor ? 'Предатель' : 'Экипаж'} • Задач: ${me.tasksDone}/${state.tasks.length}`;
}

ui.joinBtn.onclick = () => join();
ui.startBtn.onclick = () => api('start');
ui.actionBtn.onclick = () => api('action');

addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  if (e.key.toLowerCase() === 'e') api('action');
  if (state.phase === 'meeting' && e.key >= '1' && e.key <= '9') {
    const alive = state.players.filter((p) => p.alive);
    const idx = Number(e.key) - 1;
    if (alive[idx]) api('vote', { target: alive[idx].id });
  }
  if (state.phase === 'meeting' && e.key.toLowerCase() === 'x') api('vote', { target: 'skip' });
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function getSelf() { return state.players.find((p) => p.id === playerId) || null; }

async function tick() {
  const me = getSelf();
  if (me && state.phase === 'playing' && me.alive) {
    let dx = 0, dy = 0;
    if (keys.has('w') || keys.has('arrowup')) dy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) dy += 1;
    if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
    if (keys.has('d') || keys.has('arrowright')) dx += 1;
    const len = Math.hypot(dx, dy) || 1;
    if (dx || dy) await api('move', { x: me.x + (dx / len) * 4, y: me.y + (dy / len) * 4 });
  }
  await sync();
  render();
  requestAnimationFrame(tick);
}

function worldToScreen(x, y) {
  const me = getSelf();
  const cx = me ? me.x : state.map.w / 2;
  const cy = me ? me.y : state.map.h / 2;
  return { x: x - cx + innerWidth / 2, y: y - cy + innerHeight / 2 };
}

function drawPlayer(p) {
  const q = worldToScreen(p.x, p.y);
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.roundRect(q.x - 20, q.y - 24, 40, 48, 14);
  ctx.fill();
  ctx.fillStyle = '#bfe9ff';
  ctx.beginPath();
  ctx.ellipse(q.x + 7, q.y - 8, 13, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!p.alive) {
    ctx.strokeStyle = '#ff3a3a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(q.x - 18, q.y - 18);
    ctx.lineTo(q.x + 18, q.y + 18);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.font = '12px sans-serif';
  ctx.fillText(p.name, q.x - 20, q.y - 30);
}

function render() {
  ctx.fillStyle = '#101827';
  ctx.fillRect(0, 0, innerWidth, innerHeight);

  for (let x = 0; x < state.map.w; x += 100) {
    const a = worldToScreen(x, 0), b = worldToScreen(x, state.map.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (let y = 0; y < state.map.h; y += 100) {
    const a = worldToScreen(0, y), b = worldToScreen(state.map.w, y);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  state.tasks.forEach((t, i) => {
    const q = worldToScreen(t.x, t.y);
    ctx.fillStyle = '#ffd94e';
    ctx.beginPath(); ctx.arc(q.x, q.y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#000'; ctx.font = '11px sans-serif'; ctx.fillText(String(i + 1), q.x - 3, q.y + 4);
  });

  state.bodies.forEach((b) => {
    const q = worldToScreen(b.x, b.y);
    ctx.fillStyle = '#a92222';
    ctx.fillRect(q.x - 14, q.y - 8, 28, 16);
  });

  state.players.forEach(drawPlayer);

  if (state.phase === 'meeting') {
    ctx.fillStyle = 'rgba(0,0,0,0.66)';
    ctx.fillRect(0, 0, innerWidth, innerHeight);
    ctx.fillStyle = '#fff';
    ctx.font = '22px sans-serif';
    ctx.fillText(`Собрание ${state.meetingTimer}s | Голос: 1..9, пропуск X`, 24, 54);
    const alive = state.players.filter((p) => p.alive);
    alive.forEach((p, i) => ctx.fillText(`${i + 1}. ${p.name}`, 30, 94 + i * 28));
  }
}

join().then(() => requestAnimationFrame(tick));
setInterval(sync, 250);

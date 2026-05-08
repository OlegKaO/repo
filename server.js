const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8080;
const MAP = { w: 1600, h: 900 };
const TASKS = [
  { x: 220, y: 200 }, { x: 760, y: 160 }, { x: 1320, y: 250 },
  { x: 1250, y: 700 }, { x: 640, y: 720 }, { x: 240, y: 620 },
];
const rooms = new Map();
let seq = 1;

function roomOf(code) {
  if (!rooms.has(code)) rooms.set(code, { players: new Map(), phase: 'lobby', bodies: [], win: '', meetingTimer: 0, lastSeen: Date.now() });
  return rooms.get(code);
}
function spawn() { return { x: 800 + (Math.random() * 120 - 60), y: 450 + (Math.random() * 120 - 60) }; }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function alivePlayers(r) { return [...r.players.values()].filter((p) => p.alive); }

function evaluateWin(r) {
  const alive = alivePlayers(r);
  const impostors = alive.filter((p) => p.impostor).length;
  const crew = alive.length - impostors;
  const total = [...r.players.values()].filter((p) => !p.impostor).length * TASKS.length;
  const done = [...r.players.values()].filter((p) => !p.impostor).reduce((a, p) => a + p.tasksDone.size, 0);
  if (r.phase !== 'lobby' && impostors === 0) r.win = 'Победа экипажа: предатель найден';
  else if (r.phase !== 'lobby' && impostors >= crew) r.win = 'Победа предателя';
  else if (r.phase !== 'lobby' && total > 0 && done >= total) r.win = 'Победа экипажа: задачи выполнены';
}

function snapshot(r, meId) {
  return {
    phase: r.phase, win: r.win, map: MAP, tasks: TASKS, bodies: r.bodies, meetingTimer: r.meetingTimer,
    players: [...r.players.values()].map((p) => ({
      id: p.id, name: p.name, x: p.x, y: p.y, color: p.color, alive: p.alive,
      impostor: p.id === meId ? p.impostor : false,
      tasksDone: p.tasksDone.size, votes: p.votes,
    })),
  };
}

function startGame(r) {
  const arr = [...r.players.values()];
  if (arr.length < 3) return false;
  r.phase = 'playing'; r.bodies = []; r.win = '';
  const imp = arr[Math.floor(Math.random() * arr.length)].id;
  arr.forEach((p) => {
    const s = spawn();
    p.x = s.x; p.y = s.y; p.alive = true; p.impostor = p.id === imp; p.tasksDone = new Set(); p.killCooldown = 0; p.votes = null;
  });
  return true;
}

function parseBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); }
    });
  });
}

function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }

  if (req.url.startsWith('/api/')) {
    const body = await parseBody(req);
    const room = roomOf((body.room || 'alpha').toLowerCase());
    room.lastSeen = Date.now();

    if (req.url === '/api/join' && req.method === 'POST') {
      const id = `p${seq++}`;
      const s = spawn();
      room.players.set(id, {
        id,
        name: (body.name || 'Player').slice(0, 16),
        x: s.x,
        y: s.y,
        color: `hsl(${Math.floor(Math.random() * 360)} 80% 60%)`,
        alive: true,
        impostor: false,
        tasksDone: new Set(),
        killCooldown: 0,
        votes: null,
        lastPing: Date.now(),
      });
      return send(res, 200, { ok: true, id });
    }

    const me = room.players.get(body.id);
    if (!me) return send(res, 404, { ok: false, error: 'player not found' });
    me.lastPing = Date.now();

    if (req.url === '/api/state' && req.method === 'POST') return send(res, 200, { ok: true, state: snapshot(room, me.id) });

    if (req.url === '/api/move' && req.method === 'POST') {
      if (room.phase === 'playing' && me.alive) {
        me.x = Math.max(30, Math.min(MAP.w - 30, Number(body.x) || me.x));
        me.y = Math.max(30, Math.min(MAP.h - 30, Number(body.y) || me.y));
        me.killCooldown = Math.max(0, me.killCooldown - 0.05);
      }
      return send(res, 200, { ok: true });
    }

    if (req.url === '/api/start' && req.method === 'POST') {
      const ok = startGame(room);
      return send(res, 200, { ok });
    }

    if (req.url === '/api/action' && req.method === 'POST') {
      if (room.phase === 'playing' && me.alive) {
        if (me.impostor) {
          if (me.killCooldown <= 0) {
            const victim = [...room.players.values()].find((p) => p.alive && !p.impostor && p.id !== me.id && dist(p, me) < 65);
            if (victim) { victim.alive = false; room.bodies.push({ x: victim.x, y: victim.y, id: victim.id }); me.killCooldown = 12; }
          }
        } else {
          TASKS.forEach((t, i) => { if (dist(t, me) < 65) me.tasksDone.add(i); });
        }

        const bodyNear = room.bodies.find((b) => dist(b, me) < 70);
        if (bodyNear) {
          room.phase = 'meeting';
          room.meetingTimer = 20;
          room.players.forEach((p) => (p.votes = null));
        }
        evaluateWin(room);
      }
      return send(res, 200, { ok: true });
    }

    if (req.url === '/api/vote' && req.method === 'POST') {
      if (room.phase === 'meeting') {
        me.votes = body.target || 'skip';
        const alive = alivePlayers(room);
        if (alive.every((p) => p.votes !== null)) {
          const tally = {};
          alive.forEach((p) => { tally[p.votes] = (tally[p.votes] || 0) + 1; });
          const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
          if (sorted[0] && sorted[0][0] !== 'skip') {
            const kicked = room.players.get(sorted[0][0]);
            if (kicked) kicked.alive = false;
          }
          room.phase = 'playing';
        }
        evaluateWin(room);
      }
      return send(res, 200, { ok: true });
    }

    return send(res, 404, { ok: false, error: 'bad api route' });
  }

  const file = req.url === '/' ? '/index.html' : req.url;
  const fp = path.join(process.cwd(), decodeURIComponent(file));
  if (!fp.startsWith(process.cwd())) return res.writeHead(403).end('Forbidden');
  fs.readFile(fp, (err, data) => {
    if (err) return res.writeHead(404).end('Not found');
    const ext = path.extname(fp);
    const type = ext === '.html' ? 'text/html' : ext === '.css' ? 'text/css' : 'application/javascript';
    res.writeHead(200, { 'Content-Type': type });
    res.end(data);
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    for (const [id, p] of room.players) if (now - p.lastPing > 12000) room.players.delete(id);
    if (room.phase === 'meeting') {
      room.meetingTimer -= 1;
      if (room.meetingTimer <= 0) {
        room.phase = 'playing';
        room.players.forEach((p) => { if (p.votes === null) p.votes = 'skip'; });
      }
      evaluateWin(room);
    }
    if (room.players.size === 0 && now - room.lastSeen > 15000) rooms.delete(code);
  }
}, 1000);

server.listen(PORT, '0.0.0.0', () => console.log(`Among LAN server on http://0.0.0.0:${PORT}`));

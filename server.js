// Adventskalender-Server: statische Dateien + WebSocket-Räume + Punktestand
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const DATA = path.join(__dirname, 'data.json');
const PUB = path.join(__dirname, 'public');
let db = {};
try { db = JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch {}
let dirty = false;
setInterval(() => { if (dirty) { fs.writeFileSync(DATA, JSON.stringify(db)); dirty = false; } }, 2000);

// Welche Türchen sind offen? ALL=1 -> alle (Testmodus), DAY=n -> bis Tag n
function unlocked() {
  if (process.env.ALL) return 24;
  if (process.env.DAY) return Math.min(24, +process.env.DAY);
  const d = new Date();
  return d.getMonth() === 11 ? Math.min(24, d.getDate()) : 0;
}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  let p = req.url.split('?')[0];
  if (p === '/') p = '/index.html';
  const f = path.join(PUB, path.normalize(p));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, buf) => {
    if (e) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
    res.end(buf);
  });
});

const wss = new WebSocketServer({ server });
const clean = (s, n) => String(s || '').replace(/[<>&"']/g, '').trim().slice(0, n);

function broadcast(room) {
  const online = [...wss.clients].filter(c => c.room === room && c.name).map(c => c.name);
  const msg = JSON.stringify({ type: 'state', unlocked: unlocked(), scores: (db[room] || {}), online: [...new Set(online)] });
  wss.clients.forEach(c => { if (c.room === room && c.readyState === 1) c.send(msg); });
}

wss.on('connection', ws => {
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.type === 'join') {
      ws.room = clean(m.room, 20).toLowerCase() || 'familie';
      ws.name = clean(m.name, 16) || 'Gast';
      db[ws.room] = db[ws.room] || {};
      broadcast(ws.room);
    } else if (m.type === 'score' && ws.room) {
      const day = +m.day, score = Math.round(+m.score);
      if (!(day >= 1 && day <= 24) || day > unlocked() || !isFinite(score) || score < 0 || score > 1e6) return;
      const r = (db[ws.room][day] = db[ws.room][day] || {});
      if (!(ws.name in r) || score > r[ws.name]) { r[ws.name] = score; dirty = true; }
      const note = JSON.stringify({ type: 'toast', text: `${ws.name} hat ${score} Punkte in Türchen ${day}!` });
      wss.clients.forEach(c => { if (c.room === ws.room && c.readyState === 1) c.send(note); });
      broadcast(ws.room);
    }
  });
  ws.on('close', () => ws.room && broadcast(ws.room));
});

server.listen(PORT, '0.0.0.0', () => {
  const ip = Object.values(require('os').networkInterfaces()).flat().find(i => i.family === 'IPv4' && !i.internal);
  console.log(`Adventskalender läuft: http://localhost:${PORT}` + (ip ? `  |  im WLAN: http://${ip.address}:${PORT}` : ''));
  console.log(`Freigeschaltet bis Türchen: ${unlocked()}${process.env.ALL ? ' (Testmodus)' : ''}`);
});

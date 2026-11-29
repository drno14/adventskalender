// Adventskalender-Server: statische Dateien + Login (Name + 6-stelliger Code) + WebSocket-Räume + Punktestand
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const DATA = path.join(__dirname, 'data.json');
const USERS = path.join(__dirname, 'users.json');
const PUB = path.join(__dirname, 'docs');
const load = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
let db = load(DATA) || {};
let users = load(USERS) || { byName: {}, sessions: {} }; // byName[name klein]={name,salt,hash}, sessions[sha256(token)]=name klein
let dirty = false, udirty = false;
setInterval(() => {
  if (dirty) { fs.writeFileSync(DATA, JSON.stringify(db)); dirty = false; }
  if (udirty) { fs.writeFileSync(USERS, JSON.stringify(users)); udirty = false; }
}, 2000);

// Welche Türchen sind offen? ALL=1 -> alle (Testmodus), DAY=n -> bis Tag n
function unlocked() {
  if (process.env.ALL) return 24;
  if (process.env.DAY) return Math.min(24, +process.env.DAY);
  // Datum in Schweizer/Deutscher Zeit, egal in welcher Zeitzone der Server läuft
  const [m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', month: 'numeric', day: 'numeric' }).format(new Date()).split('-').map(Number).slice(-2);
  return m === 12 ? Math.min(24, d) : 0;
}

const clean = (s, n) => String(s || '').replace(/[<>&"']/g, '').trim().slice(0, n);
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');

// ---- Login-API: Name + 6-stelliger Code (neuer Name -> Konto wird angelegt, Code wird einmalig angezeigt) ----
const ipHits = new Map(), fails = new Map();
function limited(ip) {
  const h = (ipHits.get(ip) || []).filter(t => Date.now() - t < 3600e3); h.push(Date.now()); ipHits.set(ip, h); return h.length > 60;
}
function api(name, body, ip) {
  if (name !== 'login') return { error: 'Unbekannt' };
  if (limited(ip)) return { error: 'Zu viele Versuche, bitte später erneut.' };
  const nm = clean(body.name, 16), pin = String(body.pin || '');
  if (!nm) return { error: 'Bitte einen Namen eingeben.' };
  const key = nm.toLowerCase(), f = fails.get(key) || { n: 0, until: 0 };
  if (Date.now() < f.until) return { error: 'Zu viele Fehlversuche. Bitte in 5 Minuten erneut versuchen.' };
  const u = users.byName[key];
  let token, created = false, newPin;
  if (!u) {
    newPin = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const salt = crypto.randomBytes(16).toString('hex');
    users.byName[key] = { name: nm, salt, hash: hashPw(newPin, salt) }; created = true;
  } else {
    if (!/^\d{6}$/.test(pin)) return { needPin: true };
    if (!crypto.timingSafeEqual(Buffer.from(hashPw(pin, u.salt)), Buffer.from(u.hash))) {
      f.n++; if (f.n >= 8) { f.n = 0; f.until = Date.now() + 5 * 60e3; } fails.set(key, f);
      return { error: 'Falscher Code.' };
    }
  }
  fails.delete(key);
  token = crypto.randomBytes(24).toString('hex');
  users.sessions[sha(token)] = key; udirty = true;
  return { ok: true, token, name: users.byName[key].name, created, pin: newPin };
}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (p.startsWith('/api/')) {
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
    let raw = ''; req.on('data', c => { raw += c; if (raw.length > 2000) req.destroy(); });
    req.on('end', async () => {
      let body = {}; try { body = JSON.parse(raw); } catch {}
      const out = api(p.slice(5), body, req.socket.remoteAddress);
      res.writeHead(200, { ...CORS, 'Content-Type': 'application/json' }); res.end(JSON.stringify(out));
    });
    return;
  }
  const f = path.join(PUB, path.normalize(p === '/' ? '/index.html' : p));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, buf) => {
    if (e) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

// ---- WebSocket ----
const wss = new WebSocketServer({ server });
function broadcast(room) {
  const online = [...wss.clients].filter(c => c.room === room && c.name).map(c => c.name);
  const msg = JSON.stringify({ type: 'state', unlocked: unlocked(), scores: (db[room] || {}), online: [...new Set(online)] });
  wss.clients.forEach(c => { if (c.room === room && c.readyState === 1) c.send(msg); });
}

wss.on('connection', ws => {
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.type === 'join') {
      const key = users.sessions[sha(String(m.token || ''))], u = key && users.byName[key];
      if (!u) return ws.send(JSON.stringify({ type: 'auth_error' }));
      ws.room = clean(m.room, 20).toLowerCase() || 'familie';
      ws.name = u.name;
      db[ws.room] = db[ws.room] || {};
      broadcast(ws.room);
    } else if (m.type === 'score' && ws.room) {
      const day = +m.day, score = Math.round(+m.score);
      if (!(day >= 1 && day <= 24) || (day > unlocked() && m.code !== (process.env.UNLOCK_CODE || '4646544')) || !isFinite(score) || score < 0 || score > 1e6) return;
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

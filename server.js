// Adventskalender-Server: statische Dateien + E-Mail-Login + WebSocket-Räume + Punktestand
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const nodemailer = require('nodemailer');

// .env (lokal, nicht im Git) einlesen: Zeilen der Form NAME=wert
try { fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split('\n').forEach(l => { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2]; }); } catch {}
const PORT = process.env.PORT || 3000;
const DATA = path.join(__dirname, 'data.json');
const USERS = path.join(__dirname, 'users.json');
const PUB = path.join(__dirname, 'docs');
const load = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
let db = load(DATA) || {};
let users = load(USERS) || { byEmail: {}, sessions: {} }; // byEmail[email]={name}, sessions[sha256(token)]=email
let dirty = false, udirty = false;
setInterval(() => {
  if (dirty) { fs.writeFileSync(DATA, JSON.stringify(db)); dirty = false; }
  if (udirty) { fs.writeFileSync(USERS, JSON.stringify(users)); udirty = false; }
}, 2000);

// E-Mail-Versand über SMTP_USER + SMTP_PASS (+ SMTP_HOST, Standard mail.gmx.net) oder SMTP_URL. Zugangsdaten NIE in den Code schreiben.
const mailer = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL)
  : process.env.SMTP_PASS ? nodemailer.createTransport({ host: process.env.SMTP_HOST || 'mail.gmx.net', port: +(process.env.SMTP_PORT || 587), secure: false, requireTLS: true, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } })
  : null;
if (!mailer) console.log('⚠️  Kein E-Mail-Zugang (SMTP_USER/SMTP_PASS) gesetzt: Login-Codes erscheinen nur hier im Log (Testbetrieb).');

// Welche Türchen sind offen? ALL=1 -> alle (Testmodus), DAY=n -> bis Tag n
function unlocked() {
  if (process.env.ALL) return 24;
  if (process.env.DAY) return Math.min(24, +process.env.DAY);
  const d = new Date();
  return d.getMonth() === 11 ? Math.min(24, d.getDate()) : 0;
}

const clean = (s, n) => String(s || '').replace(/[<>&"']/g, '').trim().slice(0, n);
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 100;

// ---- Login-API ----
const pending = new Map(); // email -> {code, exp, tries, last}
const ipHits = new Map();
function limited(ip) {
  const h = (ipHits.get(ip) || []).filter(t => Date.now() - t < 3600e3); h.push(Date.now()); ipHits.set(ip, h); return h.length > 30;
}
async function api(name, body, ip) {
  const email = clean(body.email, 100).toLowerCase();
  if (name === 'request') {
    if (limited(ip)) return { error: 'Zu viele Versuche, bitte später erneut.' };
    if (!validEmail(email)) return { error: 'Bitte eine gültige E-Mail eingeben.' };
    let user = users.byEmail[email];
    if (!user) {
      const nm = clean(body.name, 16);
      if (!nm) return { needName: true };
      if (Object.values(users.byEmail).some(u => u.name.toLowerCase() === nm.toLowerCase())) return { error: 'Dieser Name ist schon vergeben.' };
      user = { name: nm, isNew: true };
    }
    const p = pending.get(email);
    if (p && Date.now() - p.last < 30e3) return { error: 'Bitte kurz warten, bevor du einen neuen Code anforderst.' };
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    pending.set(email, { code, exp: Date.now() + 10 * 60e3, tries: 0, last: Date.now(), newUser: user.isNew ? user.name : null });
    if (mailer) {
      try {
        await mailer.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER || 'adventskalender@localhost', to: email, subject: `Dein Adventskalender-Code: ${code}`, text: `Hallo ${user.name}!\n\nDein Code: ${code}\n\nEr ist 10 Minuten gültig.` });
      } catch (e) { console.error('Mailfehler:', e.message); return { error: 'E-Mail konnte nicht gesendet werden.' }; }
    } else console.log(`[Testbetrieb] Code für ${email}: ${code}`);
    return { ok: true, name: user.name };
  }
  if (name === 'verify') {
    const p = pending.get(email), code = clean(body.code, 6);
    if (!p || Date.now() > p.exp) return { error: 'Code abgelaufen, bitte neu anfordern.' };
    if (++p.tries > 5) { pending.delete(email); return { error: 'Zu viele Fehlversuche, bitte neuen Code anfordern.' }; }
    if (code !== p.code) return { error: 'Falscher Code.' };
    pending.delete(email);
    if (p.newUser) { users.byEmail[email] = { name: p.newUser }; }
    const token = crypto.randomBytes(24).toString('hex');
    users.sessions[sha(token)] = email; udirty = true;
    return { ok: true, token, name: users.byEmail[email].name };
  }
  return { error: 'Unbekannt' };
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
      const out = await api(p.slice(5), body, req.socket.remoteAddress);
      res.writeHead(200, { ...CORS, 'Content-Type': 'application/json' }); res.end(JSON.stringify(out));
    });
    return;
  }
  const f = path.join(PUB, path.normalize(p === '/' ? '/index.html' : p));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, buf) => {
    if (e) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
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
      const email = users.sessions[sha(String(m.token || ''))], u = email && users.byEmail[email];
      if (!u) return ws.send(JSON.stringify({ type: 'auth_error' }));
      ws.room = clean(m.room, 20).toLowerCase() || 'familie';
      ws.name = u.name;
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

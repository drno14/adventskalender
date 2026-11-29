// 24 Minispiele. Jedes: run(stage, done(score), reg(cleanupFn)). Höherer Score = besser.
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
const now = () => performance.now();

// Countdown-Timer: tick(restSekunden), end()
function timer(secs, tick, end, reg) {
  const t0 = now(); let over = false;
  const id = setInterval(() => {
    const left = secs - (now() - t0) / 1000;
    if (left <= 0) { stop(); end(); } else tick(left);
  }, 100);
  const stop = () => { clearInterval(id); over = true; };
  reg(stop); tick(secs); return stop;
}
function key(reg, fn) { document.addEventListener('keydown', fn); reg(() => document.removeEventListener('keydown', fn)); }

// Wiederverwendbar: Dinge poppen auf, anklicken. items: [{e, pts, w}]
function popper(el, done, reg, { secs, items, life }) {
  let score = 0;
  el.innerHTML = '<div class="big" id="hud"></div><div id="field" style="position:relative;height:340px;background:#0d2140;border-radius:10px;overflow:hidden"></div>';
  const field = el.querySelector('#field'), hud = el.querySelector('#hud');
  const spawn = setInterval(() => {
    const it = pick(items.flatMap(i => Array(i.w || 1).fill(i)));
    const b = document.createElement('div');
    b.textContent = it.e; b.style.cssText = `position:absolute;font-size:2.4rem;cursor:pointer;left:${rnd(80)}%;top:${rnd(80)}%;user-select:none`;
    const hit = e => { e.preventDefault(); score += it.pts; if (score < 0) score = 0; b.remove(); upd(); };
    b.onpointerdown = hit; field.appendChild(b); setTimeout(() => b.remove(), life);
  }, life / 2.2);
  reg(() => clearInterval(spawn));
  let left = secs; const upd = () => hud.textContent = `⏱ ${Math.ceil(left)}s   Punkte: ${score}`;
  timer(secs, l => { left = l; upd(); }, () => { clearInterval(spawn); done(score); }, reg);
}

const GAMES = {
  1: { icon: '🖱️', title: 'Klick-Rennen', desc: 'Klicke in 10 Sekunden so oft du kannst!', run(el, done, reg) {
    let n = 0, started = false;
    el.innerHTML = '<div class="big" id="h">Klick los!</div><button id="b" style="font-size:2rem;padding:30px 50px;margin-top:10px">🎁</button>';
    el.querySelector('#b').onpointerdown = () => { if (!started) { started = true; timer(10, l => el.querySelector('#h').textContent = `⏱ ${l.toFixed(1)}s – ${n}`, () => done(n), reg); } n++; };
  } },
  2: { icon: '⚡', title: 'Reaktionstest', desc: 'Klicke sobald das Feld GRÜN wird. 3 Runden. Zu früh = 0 Punkte.', run(el, done, reg) {
    let round = 0, total = 0, t0, ready = false, to;
    el.innerHTML = '<div id="f" style="height:180px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:1.3rem;cursor:pointer"></div>';
    const f = el.querySelector('#f'); reg(() => clearTimeout(to));
    function next() {
      if (round === 3) return done(total);
      ready = false; f.style.background = '#c1121f'; f.textContent = 'Warte…';
      to = setTimeout(() => { ready = true; t0 = now(); f.style.background = '#2a9d8f'; f.textContent = 'JETZT!'; }, 1000 + rnd(2500));
    }
    f.onpointerdown = () => {
      if (!f.dataset.w && round < 3) {
        if (ready) { const ms = now() - t0; total += Math.max(0, 1000 - Math.round(ms)); f.textContent = Math.round(ms) + ' ms'; }
        else { clearTimeout(to); f.textContent = 'Zu früh! 0 Punkte'; }
        round++; f.dataset.w = 1; ready = false; setTimeout(() => { f.dataset.w = ''; next(); }, 900);
      }
    };
    next();
  } },
  3: { icon: '🔔', title: 'Glocken-Memory', desc: 'Merke dir die Reihenfolge der leuchtenden Felder und wiederhole sie.', run(el, done, reg) {
    const cols = ['#e63946', '#2a9d8f', '#ffd166', '#4361ee'], seq = []; let pos = 0, busy = true, dead = false;
    el.innerHTML = '<div class="big" id="h"></div><div class="g4" style="grid-template-columns:1fr 1fr">' + cols.map((c, i) => `<button data-i="${i}" style="background:${c};opacity:.5;font-size:2rem"></button>`).join('') + '</div>';
    const bs = [...el.querySelectorAll('button')], h = el.querySelector('#h'); reg(() => dead = true);
    const flash = i => new Promise(r => { bs[i].style.opacity = 1; setTimeout(() => { bs[i].style.opacity = .5; setTimeout(r, 150); }, 400); });
    async function play() { busy = true; pos = 0; seq.push(rnd(4)); h.textContent = 'Level ' + seq.length; for (const i of seq) { if (dead) return; await flash(i); } busy = false; }
    bs.forEach((b, i) => b.onclick = async () => {
      if (busy) return; busy = true; await flash(i);
      if (i !== seq[pos]) return done(seq.length - 1);
      pos++; busy = false; if (pos === seq.length) { busy = true; setTimeout(play, 600); }
    });
    play();
  } },
  4: { icon: '🃏', title: 'Memory', desc: 'Finde alle Paare – mit möglichst wenigen Zügen und schnell.', run(el, done) {
    const em = ['🎅', '🎄', '⭐', '🔔', '🎁', '🦌', '⛄', '🍪'], cards = shuffle([...em, ...em]); let open = [], moves = 0, found = 0; const t0 = now();
    el.innerHTML = '<div class="big" id="h">Züge: 0</div><div class="g4">' + cards.map((c, i) => `<button class="cell" data-i="${i}">❓</button>`).join('') + '</div>';
    const bs = [...el.querySelectorAll('button')];
    bs.forEach((b, i) => b.onclick = () => {
      if (open.length === 2 || open.includes(i) || b.disabled) return;
      b.textContent = cards[i]; open.push(i);
      if (open.length === 2) {
        moves++; el.querySelector('#h').textContent = 'Züge: ' + moves;
        const [a, c] = open;
        if (cards[a] === cards[c]) { bs[a].disabled = bs[c].disabled = true; open = []; if (++found === 8) done(1000 - moves * 20 - (now() - t0) / 1000 * 5); }
        else setTimeout(() => { bs[a].textContent = bs[c].textContent = '❓'; open = []; }, 700);
      }
    });
  } },
  5: { icon: '➕', title: 'Mathe-Blitz', desc: '30 Sekunden: so viele Rechenaufgaben wie möglich lösen. Enter zum Bestätigen.', run(el, done, reg) {
    let a, b, op, n = 0;
    el.innerHTML = '<div class="big" id="h"></div><div class="big" id="q" style="font-size:2.2rem;margin:10px"></div><input id="i" type="number" inputmode="numeric" autofocus style="max-width:160px;text-align:center">';
    const i = el.querySelector('#i'), q = el.querySelector('#q');
    const ask = () => { op = pick(['+', '-', '×']); a = 2 + rnd(op === '×' ? 10 : 40); b = 2 + rnd(op === '×' ? 10 : 40); if (op === '-' && b > a) [a, b] = [b, a]; q.textContent = `${a} ${op} ${b} = ?`; i.value = ''; };
    const ans = () => op === '+' ? a + b : op === '-' ? a - b : a * b;
    i.onkeydown = e => { if (e.key === 'Enter') { if (+i.value === ans() && i.value !== '') n++; ask(); } };
    ask(); i.focus(); timer(30, l => el.querySelector('#h').textContent = `⏱ ${Math.ceil(l)}s – richtig: ${n}`, () => done(n * 10), reg);
  } },
  6: { icon: '❄️', title: 'Schneeflocken fangen', desc: '20 Sekunden: Bewege den Korb (Maus/Finger) – fange ❄️, weiche 🪨 aus!', run(el, done, reg) {
    el.innerHTML = '<canvas width="360" height="400"></canvas>'; const c = el.querySelector('canvas'), x = c.getContext('2d');
    let bx = 180, score = 0, items = [], over = false; const t0 = now();
    c.onpointermove = c.onpointerdown = e => { const r = c.getBoundingClientRect(); bx = (e.clientX - r.left) * c.width / r.width; };
    const id = setInterval(() => {
      const left = 20 - (now() - t0) / 1000; if (left <= 0) { clearInterval(id); return done(score); }
      if (Math.random() < .12 + (20 - left) * .004) items.push({ x: 15 + rnd(330), y: 0, bad: Math.random() < .25, v: 3 + Math.random() * 3 });
      x.clearRect(0, 0, 360, 400); x.font = '26px serif'; x.textAlign = 'center';
      items.forEach(i => { i.y += i.v; x.fillText(i.bad ? '🪨' : '❄️', i.x, i.y); });
      items = items.filter(i => { if (i.y > 370 && i.y < 400 && Math.abs(i.x - bx) < 32) { score = Math.max(0, score + (i.bad ? -3 : 1)); return false; } return i.y < 410; });
      x.fillText('🧺', bx, 390); x.font = '16px sans-serif'; x.fillStyle = '#fff'; x.textAlign = 'left'; x.fillText(`⏱ ${Math.ceil(left)}  Punkte: ${score}`, 8, 20);
    }, 30); reg(() => clearInterval(id));
  } },
  7: { icon: '🔤', title: 'Wort-Salat', desc: '60 Sekunden: Bringe die Buchstaben in die richtige Reihenfolge (Weihnachtswörter). Enter bestätigt.', run(el, done, reg) {
    const words = shuffle(['TANNENBAUM', 'LEBKUCHEN', 'SCHNEEMANN', 'GESCHENK', 'RENTIER', 'KERZE', 'WEIHNACHT', 'NIKOLAUS', 'ZIMTSTERN', 'PLAETZCHEN', 'ADVENT', 'SCHLITTEN', 'STERN', 'ENGEL']); let w = 0, n = 0, cur;
    el.innerHTML = '<div class="big" id="h"></div><div class="big" id="q" style="letter-spacing:6px;font-size:2rem;margin:10px"></div><input id="i" autofocus style="max-width:240px;text-align:center;text-transform:uppercase"><div><button id="s">Überspringen</button></div>';
    const i = el.querySelector('#i'), q = el.querySelector('#q');
    const next = () => { cur = words[w++ % words.length]; let s; do s = shuffle(cur.split('')).join(''); while (s === cur); q.textContent = s; i.value = ''; };
    i.onkeydown = e => { if (e.key === 'Enter') { if (i.value.toUpperCase() === cur) n++; next(); } };
    el.querySelector('#s').onclick = () => { next(); i.focus(); };
    next(); timer(60, l => el.querySelector('#h').textContent = `⏱ ${Math.ceil(l)}s – gelöst: ${n}`, () => done(n * 15), reg);
  } },
  8: { icon: '🔢', title: 'Zahlen-Jagd', desc: 'Tippe die Zahlen 1 bis 16 so schnell wie möglich der Reihe nach an.', run(el, done) {
    let nxt = 1; const t0 = now();
    el.innerHTML = '<div class="g4">' + shuffle([...Array(16)].map((_, i) => i + 1)).map(n => `<button class="cell" style="font-size:1.3rem">${n}</button>`).join('') + '</div>';
    el.querySelectorAll('button').forEach(b => b.onclick = () => { if (+b.textContent === nxt) { b.style.visibility = 'hidden'; if (nxt++ === 16) done(Math.max(0, (60000 - (now() - t0)) / 40)); } });
  } },
  9: { icon: '🎨', title: 'Farb-Chaos', desc: '20 Sekunden: Tippe auf die FARBE, in der das Wort geschrieben ist – nicht auf das Wort!', run(el, done, reg) {
    const C = { Rot: '#e63946', Grün: '#2a9d8f', Gelb: '#ffd166', Blau: '#4895ef' }, names = Object.keys(C); let ans, score = 0;
    el.innerHTML = '<div class="big" id="h"></div><div class="big" id="w" style="font-size:3rem;margin:12px"></div><div class="row">' + names.map(n => `<button style="background:${C[n]};color:#111">${n}</button>`).join('') + '</div>';
    const w = el.querySelector('#w'); const ask = () => { const t = pick(names); ans = pick(names); w.textContent = t; w.style.color = C[ans]; };
    el.querySelectorAll('button').forEach(b => b.onclick = () => { score += b.textContent === ans ? 1 : -1; if (score < 0) score = 0; ask(); });
    ask(); timer(20, l => el.querySelector('#h').textContent = `⏱ ${Math.ceil(l)}s – ${score}`, () => done(score * 10), reg);
  } },
  10: { icon: '🧝', title: 'Wichtel-Klopfen', desc: '20 Sekunden: Klicke die Wichtel, wenn sie aus den Löchern kommen!', run(el, done, reg) {
    let score = 0, up = -1; el.innerHTML = '<div class="big" id="h"></div><div class="g4" style="grid-template-columns:repeat(3,1fr)">' + [...Array(9)].map(() => '<button class="cell"></button>').join('') + '</div>';
    const bs = [...el.querySelectorAll('button')];
    bs.forEach((b, i) => b.onpointerdown = () => { if (i === up) { score++; b.textContent = ''; up = -1; } });
    const id = setInterval(() => { bs.forEach(b => b.textContent = ''); up = rnd(9); bs[up].textContent = '🧝'; }, 650); reg(() => clearInterval(id));
    timer(20, l => el.querySelector('#h').textContent = `⏱ ${Math.ceil(l)}s – ${score}`, () => { clearInterval(id); done(score * 10); }, reg);
  } },
  11: { icon: '⌨️', title: 'Tipp-Meister', desc: 'Tippe den Satz fehlerfrei ab – so schnell du kannst.', run(el, done) {
    const s = pick(['Fröhliche Weihnachten und ein gutes neues Jahr', 'Kling Glöckchen klingelingeling kling Glöckchen kling', 'Leise rieselt der Schnee still und starr ruht der See', 'Morgen Kinder wird es was morgen werden wir uns freuen']);
    el.innerHTML = `<div class="big" style="font-size:1.1rem">${s}</div><input id="i" autofocus style="margin-top:10px" autocomplete="off">`; const i = el.querySelector('#i'); let t0;
    i.oninput = () => { if (!t0) t0 = now(); i.style.background = s.startsWith(i.value) ? '#fff' : '#ffb3b3'; if (i.value === s) done((s.length / 5) / ((now() - t0) / 60000) * 3); };
    i.focus();
  } },
  12: { icon: '🎯', title: 'Zielscheibe', desc: '20 Sekunden: Triff die Ziele – je schneller du klickst, desto mehr Punkte!', run(el, done, reg) {
    popper(el, done, reg, { secs: 20, life: 1100, items: [{ e: '🎯', pts: 2 }, { e: '🔴', pts: 1 }] });
  } },
  13: { icon: '🃏', title: 'Höher oder Tiefer', desc: 'Ist die nächste Zahl (1–100) höher oder tiefer? Wie lang wird deine Serie?', run(el, done) {
    let cur = 1 + rnd(100), streak = 0;
    const draw = () => el.innerHTML = `<div class="big" style="font-size:3rem">${cur}</div><div>Serie: ${streak}</div><div class="row" style="margin-top:10px"><button data-d="1">⬆️ Höher</button><button data-d="-1">⬇️ Tiefer</button></div>`;
    el.onclick = e => { const d = +e.target.dataset.d; if (!d) return; const n = 1 + rnd(100); if ((n - cur) * d >= 0) { streak++; cur = n; draw(); } else { el.innerHTML = `<div class="big">Es war ${n}!</div>`; done(streak * 20); } };
    draw();
  } },
  14: { icon: '🎁', title: 'Geschenke zählen', desc: '5 Runden: Geschenke blitzen kurz auf – wie viele waren es?', run(el, done) {
    let r = 0, total = 0;
    function round() {
      if (r++ === 5) return done(total);
      const n = 6 + rnd(25), pos = [...Array(n)].map(() => `<span style="position:absolute;left:${rnd(90)}%;top:${rnd(85)}%;font-size:1.6rem">🎁</span>`).join('');
      el.innerHTML = `<div class="big">Runde ${r}/5</div><div style="position:relative;height:220px;background:#0d2140;border-radius:10px">${pos}</div>`;
      setTimeout(() => {
        el.innerHTML = '<div class="big">Wie viele?</div><input id="i" type="number" inputmode="numeric" autofocus style="max-width:140px;text-align:center"><div><button id="ok">OK</button></div>';
        const i = el.querySelector('#i'), ok = () => { total += Math.max(0, 100 - 10 * Math.abs(+i.value - n)); round(); };
        el.querySelector('#ok').onclick = ok; i.onkeydown = e => e.key === 'Enter' && ok(); i.focus();
      }, 1400);
    } round();
  } },
  15: { icon: '🛷', title: 'Schlitten-Rodeln', desc: 'Weiche den Hindernissen aus! Pfeiltasten ←/→ oder tippe links/rechts. Überlebe so lang wie möglich.', run(el, done, reg) {
    el.innerHTML = '<canvas width="300" height="420"></canvas>'; const c = el.querySelector('canvas'), x = c.getContext('2d');
    let lane = 1, obs = [], t = 0; const t0 = now();
    const move = d => lane = Math.max(0, Math.min(2, lane + d));
    key(reg, e => { if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1); });
    c.onpointerdown = e => { const r = c.getBoundingClientRect(); move(e.clientX - r.left < r.width / 2 ? -1 : 1); };
    const id = setInterval(() => {
      t++; const sp = 5 + t / 120; if (t % Math.max(14, Math.round(40 - t / 40)) === 0) obs.push({ l: rnd(3), y: -30 });
      x.clearRect(0, 0, 300, 420); x.font = '34px serif'; x.textAlign = 'center';
      obs.forEach(o => { o.y += sp; x.fillText('🌲', 50 + o.l * 100, o.y); });
      x.fillText('🛷', 50 + lane * 100, 390);
      if (obs.some(o => o.l === lane && o.y > 355 && o.y < 420)) { clearInterval(id); done((now() - t0) / 100); }
      x.font = '14px sans-serif'; x.fillStyle = '#fff'; x.fillText(((now() - t0) / 1000).toFixed(1) + 's', 30, 18);
    }, 30); reg(() => clearInterval(id));
  } },
  16: { icon: '🎚️', title: 'Genau in die Mitte', desc: '5 Runden: Stoppe den wandernden Balken genau in der Mitte!', run(el, done, reg) {
    let r = 0, total = 0, p = 0, dir = 1, sp = 1.8, id;
    el.innerHTML = '<div class="big" id="h"></div><div style="position:relative;height:50px;background:#0d2140;border-radius:10px"><div style="position:absolute;left:49%;width:2%;height:100%;background:#ffd166"></div><div id="m" style="position:absolute;top:0;width:10px;height:100%;background:#e63946"></div></div><button id="s" style="margin-top:12px;font-size:1.3rem">STOPP</button>';
    const m = el.querySelector('#m'), h = el.querySelector('#h');
    const loop = () => { p += dir * sp; if (p > 100 || p < 0) dir *= -1; m.style.left = `calc(${p}% - 5px)`; };
    const go = () => { if (r === 5) return done(total); h.textContent = `Runde ${r + 1}/5 – ${total} Pkt`; sp = 1.8 + r * .7; id = setInterval(loop, 16); };
    reg(() => clearInterval(id));
    el.querySelector('#s').onclick = () => { if (!id) return; clearInterval(id); id = 0; const pts = Math.max(0, Math.round(100 - Math.abs(p - 50) * 3)); total += pts; r++; h.textContent = `+${pts}!`; setTimeout(go, 700); };
    go();
  } },
  17: { icon: '🔍', title: 'Der Außenseiter', desc: '30 Sekunden: Finde das Symbol, das anders aussieht!', run(el, done, reg) {
    const pairs = [['🎄', '🌲'], ['🎅', '🤶'], ['⭐', '🌟'], ['🔔', '🛎️'], ['🎁', '📦'], ['❄️', '❅']]; let score = 0, size = 4;
    el.innerHTML = '<div class="big" id="h"></div><div id="g"></div>';
    const g = el.querySelector('#g');
    const build = () => {
      const [a, b] = shuffle(pick(pairs)), odd = rnd(size * size);
      g.className = 'g4'; g.style.gridTemplateColumns = `repeat(${size},1fr)`;
      g.innerHTML = [...Array(size * size)].map((_, i) => `<button class="cell" style="font-size:${size > 5 ? 1.2 : 1.6}rem" data-o="${i === odd ? 1 : 0}">${i === odd ? b : a}</button>`).join('');
      g.querySelectorAll('button').forEach(bt => bt.onclick = () => { if (bt.dataset.o === '1') { score++; size = Math.min(7, 4 + Math.floor(score / 3)); } build(); });
    };
    build(); timer(30, l => el.querySelector('#h').textContent = `⏱ ${Math.ceil(l)}s – gefunden: ${score}`, () => done(score * 10), reg);
  } },
  18: { icon: '🎓', title: 'Weihnachts-Quiz', desc: '8 Fragen. Richtig = 100 Punkte, plus Bonus für Schnelligkeit (10 s pro Frage).', run(el, done, reg) {
    const Q = [['In welchem Land entstand der Adventskranz?', ['Deutschland', 'Schweden', 'USA', 'Italien'], 0], ['Wie viele Kerzen hat ein klassischer Adventskranz?', ['3', '4', '5', '6'], 1], ['Welcher Tag ist Nikolaustag?', ['5. Dez', '6. Dez', '24. Dez', '25. Dez'], 1], ['Wie heißt Rudolphs auffälligstes Merkmal?', ['Rote Nase', 'Goldene Hörner', 'Blaue Augen', 'Langer Schwanz'], 0], ['Aus welchem Land stammt der Weihnachtsbaum-Brauch?', ['Frankreich', 'Spanien', 'Deutschland', 'Japan'], 2], ['Was ist Stollen?', ['Ein Gebäck', 'Ein Getränk', 'Ein Lied', 'Ein Spielzeug'], 0], ['Wie viele Türchen hat ein Adventskalender meist?', ['12', '20', '24', '31'], 2], ['Welches Tier zieht den Schlitten des Weihnachtsmanns?', ['Pferde', 'Rentiere', 'Hunde', 'Ochsen'], 1]];
    let i = 0, total = 0, stop;
    function ask() {
      if (i === Q.length) return done(total);
      const [q, opts, ok] = Q[i++]; let t0 = now();
      el.innerHTML = `<div class="big" style="font-size:1.1rem">${i}/8 – ${q}</div><div id="h"></div><div class="row" style="flex-direction:column;margin-top:10px">${opts.map((o, k) => `<button data-k="${k}">${o}</button>`).join('')}</div>`;
      stop = timer(10, l => { const h = el.querySelector('#h'); if (h) h.textContent = '⏱ ' + Math.ceil(l); }, ask, reg);
      el.querySelectorAll('button').forEach(b => b.onclick = () => { stop(); if (+b.dataset.k === ok) total += 100 + Math.round(10 - (now() - t0) / 1000) * 5; ask(); });
    } ask();
  } },
  19: { icon: '⬆️', title: 'Pfeil-Rhythmus', desc: '20 Sekunden: Drücke die passende Pfeiltaste (oder tippe den Pfeil) so schnell wie möglich.', run(el, done, reg) {
    const A = { ArrowUp: '⬆️', ArrowDown: '⬇️', ArrowLeft: '⬅️', ArrowRight: '➡️' }, ks = Object.keys(A); let cur, score = 0;
    el.innerHTML = '<div class="big" id="h"></div><div id="a" style="font-size:4rem;margin:10px"></div><div class="row">' + ks.map(k => `<button data-k="${k}">${A[k]}</button>`).join('') + '</div>';
    const a = el.querySelector('#a'); const nx = () => { cur = pick(ks); a.textContent = A[cur]; };
    const hit = k => { if (!A[k]) return; score += k === cur ? 1 : -1; if (score < 0) score = 0; nx(); };
    key(reg, e => { if (A[e.key]) { e.preventDefault(); hit(e.key); } });
    el.querySelectorAll('button').forEach(b => b.onclick = () => hit(b.dataset.k));
    nx(); timer(20, l => el.querySelector('#h').textContent = `⏱ ${Math.ceil(l)}s – ${score}`, () => done(score * 8), reg);
  } },
  20: { icon: '💡', title: 'Lichterkette', desc: 'Schalte alle Lichter aus! Ein Klick schaltet das Feld und seine Nachbarn um.', run(el, done) {
    let g = Array(9).fill(0), moves = 0; const t0 = now();
    const tog = i => { const x = i % 3, y = Math.floor(i / 3); [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < 3 && ny >= 0 && ny < 3) g[ny * 3 + nx] ^= 1; }); };
    do { for (let k = 0; k < 6; k++) tog(rnd(9)); } while (g.every(v => !v));
    const draw = () => {
      el.innerHTML = `<div class="big">Züge: ${moves}</div><div class="g4" style="grid-template-columns:repeat(3,1fr);max-width:260px;margin-top:10px">` + g.map((v, i) => `<button class="cell" data-i="${i}" style="background:${v ? '#ffd166' : '#243b64'}!important">${v ? '💡' : ''}</button>`).join('') + '</div>';
      el.querySelectorAll('button').forEach(b => b.onclick = () => { tog(+b.dataset.i); moves++; if (g.every(v => !v)) return done(Math.max(0, 1000 - moves * 20 - (now() - t0) / 100)); draw(); });
    }; draw();
  } },
  21: { icon: '⏳', title: '10 Sekunden', desc: 'Starte die Uhr und stoppe sie nach genau 10 Sekunden – ohne die Zeit zu sehen!', run(el, done) {
    let t0 = 0, run = false;
    el.innerHTML = '<div class="big" id="d" style="font-size:3rem">0.00</div><button id="b" style="font-size:1.3rem;margin-top:10px">Start</button>';
    const d = el.querySelector('#d'), b = el.querySelector('#b'); let id;
    b.onclick = () => {
      if (!run) { run = true; t0 = now(); b.textContent = 'Stopp'; id = setInterval(() => { const s = (now() - t0) / 1000; d.textContent = s < 2 ? s.toFixed(2) : '❓'; }, 30); }
      else { clearInterval(id); const ms = now() - t0; d.textContent = (ms / 1000).toFixed(2) + ' s'; b.disabled = true; done(Math.max(0, 1000 - Math.abs(ms - 10000) / 3)); }
    };
  } },
  22: { icon: '🐍', title: 'Weihnachts-Snake', desc: 'Sammle 🍪! Steuerung: Pfeiltasten oder Buttons. Nicht in Wand oder dich selbst fahren.', run(el, done, reg) {
    el.innerHTML = '<canvas width="300" height="300"></canvas><div class="row" style="margin-top:8px"><button data-d="L">⬅️</button><button data-d="U">⬆️</button><button data-d="D">⬇️</button><button data-d="R">➡️</button></div>';
    const x = el.querySelector('canvas').getContext('2d'), N = 15, S = 20; let s = [[7, 7], [6, 7], [5, 7]], d = [1, 0], nd = d, f = [11, 7], sc = 0;
    const M = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] }, K = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D' };
    const set = k => { const v = M[k]; if (v[0] + d[0] !== 0 || v[1] + d[1] !== 0) nd = v; };
    key(reg, e => { if (K[e.key]) { e.preventDefault(); set(K[e.key]); } });
    el.querySelectorAll('button').forEach(b => b.onclick = () => set(b.dataset.d));
    const id = setInterval(() => {
      d = nd; const h = [s[0][0] + d[0], s[0][1] + d[1]];
      if (h[0] < 0 || h[1] < 0 || h[0] >= N || h[1] >= N || s.some(p => p[0] === h[0] && p[1] === h[1])) { clearInterval(id); return done(sc * 10); }
      s.unshift(h); if (h[0] === f[0] && h[1] === f[1]) { sc++; do f = [rnd(N), rnd(N)]; while (s.some(p => p[0] === f[0] && p[1] === f[1])); } else s.pop();
      x.fillStyle = '#0d2140'; x.fillRect(0, 0, 300, 300); x.font = '18px serif'; x.fillText('🍪', f[0] * S, f[1] * S + 16);
      s.forEach((p, i) => { x.fillStyle = i ? '#2a9d8f' : '#e63946'; x.fillRect(p[0] * S + 1, p[1] * S + 1, S - 2, S - 2); });
    }, 130); reg(() => clearInterval(id));
  } },
  23: { icon: '🍪', title: 'Lebkuchen-Turm', desc: 'Klicke, um den Lebkuchen fallen zu lassen. Was übersteht, wird abgeschnitten. Baue den höchsten Turm!', run(el, done, reg) {
    el.innerHTML = '<canvas width="300" height="420"></canvas>'; const c = el.querySelector('canvas'), x = c.getContext('2d');
    let layers = [{ x: 90, w: 120 }], cur = { x: 0, w: 120 }, dir = 1, sp = 2.5, H = 22;
    const drop = () => {
      const L = layers[layers.length - 1], l = Math.max(cur.x, L.x), r = Math.min(cur.x + cur.w, L.x + L.w);
      if (r - l < 3) { clearInterval(id); return done((layers.length - 1) * 15); }
      layers.push({ x: l, w: r - l }); cur = { x: 0, w: r - l }; sp += .25;
    };
    c.onpointerdown = drop; key(reg, e => { if (e.key === ' ') { e.preventDefault(); drop(); } });
    const id = setInterval(() => {
      cur.x += dir * sp; if (cur.x + cur.w > 300 || cur.x < 0) dir *= -1;
      x.fillStyle = '#0d2140'; x.fillRect(0, 0, 300, 420);
      const off = Math.max(0, (layers.length - 14) * H);
      layers.forEach((l, i) => { x.fillStyle = i % 2 ? '#b5651d' : '#d98e4f'; x.fillRect(l.x, 400 - (i + 1) * H + off, l.w, H - 2); });
      x.fillStyle = '#ffd166'; x.fillRect(cur.x, 400 - (layers.length + 1) * H + off, cur.w, H - 2);
      x.fillStyle = '#fff'; x.font = '14px sans-serif'; x.fillText('Höhe: ' + (layers.length - 1), 8, 18);
    }, 16); reg(() => clearInterval(id));
  } },
  24: { icon: '🎅', title: 'FINALE: Geschenke-Jagd', desc: 'Heiligabend! 30 Sekunden: 🎁 = 1 Punkt, 🎅 = 5 Punkte, 🪨 = −3. Doppelte Gesamtwertung!', run(el, done, reg) {
    popper(el, s => done(s * 2), reg, { secs: 30, life: 900, items: [{ e: '🎁', pts: 1, w: 5 }, { e: '🎅', pts: 5, w: 1 }, { e: '🪨', pts: -3, w: 2 }] });
  } },
};

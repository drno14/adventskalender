// 24 Minispiele – Endlos-Spiele mit Leben, Combo (🔥), steigender Schwierigkeit und Live-Rang. Max. 5 Minuten.
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
const now = () => performance.now();
const esc = s => String(s).replace(/[<>&"']/g, '');

// ---- Sound ----
let AC;
function sfx(t) {
  try {
    if (localStorage.mute === '1') return;
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.frequency.value = { ok: 660, bad: 150, lvl: 880, combo: 1040 }[t] || 440; o.type = t === 'bad' ? 'sawtooth' : 'sine';
    g.gain.value = .04; o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + (t === 'bad' ? .22 : .1));
  } catch { }
}

// ---- Framework: HUD, Effekte, Events, Live-Jagd auf den nächsten Spieler ----
function playGame(day, stage, o, done, reg) {
  const G = GAMES[day], MAX = G.max || 150, PEN = 4;
  let score = 0, pen = 0, streak = 0, level = 1, over = false, t0 = now(), dblUntil = 0, nextEv = 0, lx = 0, ly = 0;
  const timers = [], hs = [], others = o.others; // [{n, s}]
  stage.innerHTML = '<div class="hud" id="hud"></div><div id="pw" style="position:relative;border-radius:12px"><div id="play"></div><div class="fx" id="fx"></div></div>';
  const hud = stage.querySelector('#hud'), pw = stage.querySelector('#pw'), play = stage.querySelector('#play'), fx = stage.querySelector('#fx');
  const mult = () => Math.min(5, 1 + Math.floor(streak / 5)) * (now() < dblUntil ? 2 : 1);
  pw.addEventListener('pointerdown', e => { const r = pw.getBoundingClientRect(); lx = e.clientX - r.left; ly = e.clientY - r.top; }, true);
  const cen = () => lx || ly ? [lx, ly] : [pw.clientWidth / 2, pw.clientHeight / 2];
  function addFx(html, cls, x, y, life) { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; if (x !== undefined) { e.style.left = x + 'px'; e.style.top = y + 'px'; } fx.appendChild(e); setTimeout(() => e.remove(), life || 1000); return e; }
  const banner = (t, col) => { const e = addFx(t, 'ban', undefined, undefined, 1200); if (col) e.style.textShadow = '0 0 14px ' + col; };
  function sparks(n, em) { const [x, y] = cen(); for (let i = 0; i < n; i++) { const e = addFx(em || pick(['✨', '⭐', '❄️']), 'spark', x, y, 650), a = Math.random() * 6.28, d = 30 + Math.random() * 40; e.style.setProperty('--dx', Math.cos(a) * d + 'px'); e.style.setProperty('--dy', Math.sin(a) * d + 'px'); } }
  function nextTarget() { const above = others.filter(x => x.s > score).sort((a, b) => a.s - b.s); return above[0]; }
  function rankLine() {
    if (!others.length) return '🏆 Du führst – noch niemand sonst gespielt!';
    const r = others.filter(x => x.s > score).length + 1, t = nextTarget();
    if (r === 1) { const second = others.slice().sort((a, b) => b.s - a.s)[0]; return `👑 PLATZ 1! ${esc(second.n)} jagt dich (${second.s})`; }
    return `🏆 Platz ${r} – noch ${t.s - score + 1} bis ${esc(t.n)} (${t.s})`;
  }
  function draw() {
    const left = Math.max(0, MAX - pen - (now() - t0) / 1000), t = nextTarget(), pct = t ? Math.min(100, score / t.s * 100) : 100;
    hud.innerHTML = `<span style="${left < 15 ? 'color:#ff6b6b' : ''}">⏱ ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}</span><span>⭐ ${score}</span>` +
      (mult() > 1 ? `<span style="color:#ff9f1c">🔥 x${mult()}</span>` : '') + (now() < dblUntil ? '<span style="color:#7ae582">⚡ DOPPELT</span>' : '') + `<span>Lv ${level}</span>` +
      `<div class="rank">${rankLine()}${o.best ? ` · Rekord ${o.best}` : ''}</div><div class="prog"><i style="width:${pct}%"></i></div>`;
  }
  const c = {
    el: play,
    get over() { return over; }, get score() { return score; }, get level() { return level; }, 
    time: () => (now() - t0) / 1000,
    hit(base = 10) {
      streak++; const p = base * mult(); score += p; sfx(streak % 5 === 0 ? 'combo' : 'ok'); const [x, y] = cen();
      addFx('+' + p, 'pp', x - 12, y - 14, 900); sparks(5); if (streak > 0 && streak % 5 === 0) banner(`🔥 COMBO x${mult()}!`, '#ff9f1c'); draw(); return p;
    },
    add(n) { score += n; draw(); },
    reset() { streak = 0; draw(); },
    miss(cost = 1) {
      streak = 0; sfx('bad'); hud.style.background = '#c1121f66'; setTimeout(() => hud.style.background = '', 250); pw.classList.remove('shake'); void pw.offsetWidth; pw.classList.add('shake');
      const [x, y] = cen(); addFx('−' + Math.round(PEN * cost) + 's', 'pp', x - 14, y - 10, 900).style.color = '#ff6b6b';
      pen += PEN * cost; if (MAX - pen - (now() - t0) / 1000 <= 0) { draw(); c.end(); return; }
      draw();
    },
    lvl(n) { if (n !== level) { level = n; sfx('lvl'); banner(`LEVEL ${n}!`, '#4895ef'); pw.style.boxShadow = `0 0 26px hsl(${(n * 47) % 360} 90% 60% / .7)`; draw(); } },
    end() { if (over) return; over = true; timers.forEach(t => { clearInterval(t); clearTimeout(t); }); hs.forEach(f => f()); done(score); },
    every(ms, fn) { const id = setInterval(() => { if (!over) fn(); }, ms); timers.push(id); return id; },
    after(ms, fn) { const id = setTimeout(() => { if (!over) fn(); }, ms); timers.push(id); return id; },
    clear(id) { clearTimeout(id); clearInterval(id); },
    key(fn) { const h = e => { if (!over) fn(e); }; document.addEventListener('keydown', h); hs.push(() => document.removeEventListener('keydown', h)); },
  };
  reg(() => { over = true; timers.forEach(t => { clearInterval(t); clearTimeout(t); }); hs.forEach(f => f()); });
  // 3-2-1-LOS!
  draw(); let n = 3; const cd = addFx('3', 'cd', undefined, undefined, 4000); sfx('lvl');
  function begin() {
    if (over) return; cd.remove(); t0 = now(); nextEv = 30 + rnd(15); c.every(250, () => {
      const el = (now() - t0) / 1000; if (el + pen >= MAX) return c.end();
      if (el > nextEv) { nextEv = el + 30 + rnd(20); if (Math.random() < .3) { pen = Math.max(-15, pen - 10); banner('⏱ +10 SEKUNDEN!', '#4895ef'); sfx('lvl'); } else { dblUntil = now() + 10000; banner('⚡ DOPPELTE PUNKTE!', '#7ae582'); sfx('lvl'); } }
      draw();
    }); G.run(play, c);
  }
  const iv = setInterval(() => { if (over) return clearInterval(iv); n--; if (n > 0) { cd.textContent = n; sfx('ok'); } else { clearInterval(iv); cd.textContent = 'LOS!'; sfx('combo'); setTimeout(begin, 450); } }, 800); timers.push(iv);
}

// Ziffernblock zum Antippen (+ Tastatur)
function numpad(el, submit, maxlen = 3) {
  el.innerHTML = `<input class="np" inputmode="numeric" maxlength="${maxlen}" autocomplete="off" style="text-align:center;font-size:1.6rem;max-width:150px"><div class="g4" style="grid-template-columns:repeat(3,1fr);max-width:230px;margin:6px auto">` +
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 'c', 0, 'ok'].map(k => `<button type="button" data-k="${k}" style="aspect-ratio:auto;padding:10px;font-size:1.2rem">${k === 'c' ? '⌫' : k === 'ok' ? '✔' : k}</button>`).join('') + '</div>';
  const i = el.querySelector('.np'), go = () => { const v = i.value; i.value = ''; if (v !== '') submit(+v); };
  i.oninput = () => i.value = i.value.replace(/\D/g, '').slice(0, maxlen);
  i.onkeydown = e => { if (e.key === 'Enter') go(); };
  el.querySelector('.g4').onclick = e => { const k = e.target.dataset.k; if (k === undefined) return; if (k === 'c') i.value = i.value.slice(0, -1); else if (k === 'ok') go(); else if (i.value.length < maxlen) i.value += k; };
}

const WORDS = ['TANNENBAUM', 'LEBKUCHEN', 'SCHNEEMANN', 'GESCHENK', 'RENTIER', 'KERZE', 'WEIHNACHT', 'NIKOLAUS', 'ZIMTSTERN', 'ADVENT', 'SCHLITTEN', 'ENGEL', 'WICHTEL', 'STOLLEN', 'MARZIPAN', 'BRATAPFEL', 'CHRISTBAUM', 'BESCHERUNG', 'HEILIGABEND', 'SCHNEEFLOCKE', 'EISZAPFEN', 'KAMIN', 'KRIPPE', 'ADVENTSKRANZ', 'LAMETTA', 'KUGEL', 'SPEKULATIUS', 'PUNSCH', 'MANDARINE', 'WALNUSS', 'HASELNUSS', 'POSTKARTE', 'GLOCKE', 'STERN', 'MISTELZWEIG', 'CHRISTSTERN'];

const QUIZ = [
  ['In welchem Land entstand der Adventskranz?', ['Deutschland', 'Schweden', 'USA', 'Italien'], 0], ['Wie viele Sonntage hat die Adventszeit?', ['3', '4', '5', '6'], 1],
  ['Wann ist Nikolaustag?', ['5. Dez', '6. Dez', '24. Dez', '25. Dez'], 1], ['Welche Farbe hat Rudolphs Nase?', ['Rot', 'Gelb', 'Blau', 'Grün'], 0],
  ['Was ist Stollen?', ['Ein Gebäck', 'Ein Getränk', 'Ein Lied', 'Ein Spielzeug'], 0], ['Wie viele Türchen hat ein Adventskalender meist?', ['12', '20', '24', '31'], 2],
  ['Welches Tier zieht den Schlitten des Weihnachtsmanns?', ['Pferde', 'Rentiere', 'Hunde', 'Ochsen'], 1], ['Wo wurde „Stille Nacht“ erstmals gesungen?', ['Österreich', 'Italien', 'England', 'Polen'], 0],
  ['Wer schrieb „Eine Weihnachtsgeschichte“?', ['Charles Dickens', 'Mark Twain', 'Astrid Lindgren', 'Goethe'], 0], ['Wie heißt der Weihnachtsmann in den USA?', ['Santa Claus', 'Saint Peter', 'Father Joe', 'Mr. Winter'], 0],
  ['Welcher war KEIN Heiliger Drei König?', ['Balthasar', 'Kaspar', 'Melchior', 'Nikolaus'], 3], ['Wie viele Rentiere (ohne Rudolph) hat Santa klassisch?', ['6', '8', '10', '12'], 1],
  ['Welches Gebäck enthält Honig und Gewürze?', ['Lebkuchen', 'Croissant', 'Brezel', 'Baguette'], 0], ['Wann ist Heiligabend?', ['23. Dez', '24. Dez', '25. Dez', '26. Dez'], 1],
  ['Wann ist Silvester?', ['30. Dez', '31. Dez', '1. Jan', '6. Jan'], 1], ['Was ist Hauptzutat von Glühwein?', ['Rotwein', 'Bier', 'Milch', 'Wasser'], 0],
  ['Aus welchem Land stammt der Weihnachtsstern (Pflanze)?', ['Mexiko', 'Kanada', 'Norwegen', 'Indien'], 0], ['Welche Farbe hat der Grinch?', ['Grün', 'Rot', 'Blau', 'Lila'], 0],
  ['Wie heißt der Junge in „Kevin – Allein zu Haus“?', ['Kevin', 'Tim', 'Max', 'Leon'], 0], ['Wie heißt der Schneemann in „Die Eiskönigin“?', ['Olaf', 'Sven', 'Hans', 'Frosty'], 0],
  ['Was ist Marzipan?', ['Mandel-Zucker-Masse', 'Ein Käse', 'Ein Gewürz', 'Ein Brot'], 0], ['Wann beginnt der Adventskalender traditionell?', ['1. Dez', '6. Dez', '15. Dez', '24. Dez'], 0],
  ['Wer begleitet den Nikolaus?', ['Knecht Ruprecht', 'Hans Wurst', 'Peter Pan', 'Rübezahl'], 0], ['Was steckt traditionell im Nikolausstiefel?', ['Mandarinen & Nüsse', 'Spaghetti', 'Fisch', 'Eis'], 0],
  ['Welches Land schenkt London jedes Jahr einen Weihnachtsbaum?', ['Norwegen', 'Spanien', 'Brasilien', 'Ägypten'], 0], ['Was kommt oft auf die Spitze des Weihnachtsbaums?', ['Stern', 'Hut', 'Schuh', 'Ball'], 0],
  ['„Jingle Bells“ handelt von einer …', ['Schlittenfahrt', 'Bootsfahrt', 'Zugfahrt', 'Radtour'], 0], ['Was ist Lametta?', ['Glänzender Baumschmuck', 'Ein Gewürz', 'Ein Lied', 'Ein Gebäck'], 0],
  ['Wie heißt der 26. Dezember?', ['2. Weihnachtstag', 'Neujahr', 'Dreikönig', 'Nikolaus'], 0], ['Wer bringt in Süddeutschland die Geschenke?', ['Das Christkind', 'Der Osterhase', 'Der Zahnfee', 'Der Weihnachtsbär'], 0],
  ['Wie heißt Heiligabend-Essen in vielen Familien mit Kartoffelsalat?', ['Würstchen', 'Sushi', 'Pizza', 'Burger'], 0], ['Welche Gans steht oft am 25. Dezember auf dem Tisch?', ['Weihnachtsgans', 'Ostergans', 'Pfingstgans', 'Erntegans'], 0],
  ['Welche Farbe hat der Mantel des Weihnachtsmanns?', ['Rot', 'Blau', 'Grün', 'Schwarz'], 0], ['Was brennt auf dem Adventskranz?', ['Kerzen', 'Lampen', 'Fackeln', 'Streichhölzer'], 0],
  ['Wie viele Tage hat der Dezember?', ['30', '31', '29', '28'], 1], ['Woraus sind Spekulatius?', ['Mürbeteig mit Gewürzen', 'Schokolade pur', 'Reis', 'Käse'], 0],
];

const GAMES = {
  1: { icon: '🎁', title: 'Geschenke-Jagd', desc: 'Fange Geschenke, bevor sie verschwinden – Steine 🪨 meiden! Es wird immer schneller.', run(el, c) {
    el.innerHTML = '<div class="field"></div>'; const f = el.firstChild; let life = 1700;
    const spawn = () => {
      const bad = Math.random() < .18, b = document.createElement('div'); let gone = false;
      b.textContent = bad ? '🪨' : pick(['🎁', '🎄', '⭐', '🔔']); b.className = 'item'; b.style.left = rnd(84) + '%'; b.style.top = rnd(80) + '%';
      b.onpointerdown = e => { e.preventDefault(); if (gone || c.over) return; gone = true; b.remove(); bad ? c.miss() : c.hit(10); };
      f.appendChild(b); c.after(life, () => { if (!gone) { gone = true; b.remove(); if (!bad) c.miss(); } });
      life = Math.max(600, life - 14); c.lvl(1 + Math.floor((1700 - life) / 150)); c.after(Math.max(260, life / 2.3), spawn);
    }; spawn();
  } },
  2: { icon: '⚡', title: 'Reaktions-Marathon', desc: 'Klicke sobald das Feld GRÜN wird – nicht zu früh, nicht zu spät! Immer knapper. 3 Leben.', run(el, c) {
    el.innerHTML = '<div class="bigbox" id="f"></div>'; const f = el.firstChild; let phase = 'pause', t0, h, n = 0;
    const next = () => {
      phase = 'wait'; f.style.background = '#c1121f'; f.textContent = 'Warte…';
      h = c.after(900 + rnd(2300), () => { phase = 'go'; t0 = now(); f.style.background = '#2a9d8f'; f.textContent = 'JETZT!'; h = c.after(Math.max(380, 950 - n * 25), () => { phase = 'pause'; f.textContent = 'Zu langsam!'; c.miss(); c.after(800, next); }); });
    };
    f.onpointerdown = () => {
      if (c.over) return;
      if (phase === 'wait') { c.clear(h); phase = 'pause'; f.textContent = 'Zu früh!'; c.miss(); c.after(900, next); }
      else if (phase === 'go') { c.clear(h); phase = 'pause'; const ms = now() - t0; c.hit(Math.max(5, Math.round((950 - ms) / 8))); f.textContent = Math.round(ms) + ' ms'; n++; c.lvl(1 + Math.floor(n / 4)); c.after(700, next); }
    }; next();
  } },
  3: { icon: '🔔', title: 'Glocken-Memory', desc: 'Merke dir die Reihenfolge und wiederhole sie. Jede Runde eine Glocke mehr! 3 Leben.', run(el, c) {
    const cols = ['#e63946', '#2a9d8f', '#ffd166', '#4361ee'], seq = []; let pos = 0, busy = true;
    el.innerHTML = '<div class="g4" style="grid-template-columns:1fr 1fr;max-width:300px">' + cols.map((k, i) => `<button data-i="${i}" style="background:${k};opacity:.45;font-size:2rem;aspect-ratio:1.3"></button>`).join('') + '</div>';
    const bs = [...el.querySelectorAll('button')];
    const flash = (i, d) => new Promise(r => { bs[i].style.opacity = 1; sfx('ok'); setTimeout(() => { bs[i].style.opacity = .45; setTimeout(r, 120); }, d); });
    async function play(again) {
      busy = true; pos = 0; if (!again) seq.push(rnd(4)); c.lvl(seq.length); const d = Math.max(170, 480 - seq.length * 18);
      await new Promise(r => setTimeout(r, 500)); for (const i of seq) { if (c.over) return; await flash(i, d); } busy = false;
    }
    bs.forEach((b, i) => b.onpointerdown = async () => {
      if (busy || c.over) return; busy = true; bs[i].style.opacity = 1; setTimeout(() => bs[i].style.opacity = .45, 150);
      if (i !== seq[pos]) { c.miss(); if (!c.over) play(true); return; }
      pos++; busy = false; if (pos === seq.length) { c.hit(seq.length * 5); busy = true; play(false); }
    }); play(false);
  } },
  4: { icon: '🃏', title: 'Memory-Meister', desc: 'Finde alle Paare, bevor die Zeit abläuft. Jedes Level mehr Karten. 3 Leben.', run(el, c) {
    const em = shuffle(['🎅', '🎄', '⭐', '🔔', '🎁', '🦌', '⛄', '🍪', '🕯️', '🧦', '🍷', '🛷', '❄️', '🧝', '🎶', '🍬']); let lv = 0;
    function level() {
      lv++; c.lvl(lv); const pairs = Math.min(10, 2 + lv), cards = shuffle([...em.slice(0, pairs), ...em.slice(0, pairs)]); let open = [], found = 0, tl = 12 + pairs * 4;
      el.innerHTML = `<div class="big" id="t"></div><div class="g4" style="grid-template-columns:repeat(${pairs > 6 ? 5 : 4},1fr);max-width:380px">` + cards.map((_, i) => `<button class="cell" style="font-size:1.4rem;background:#2b4a7a">❓</button>`).join('') + '</div>';
      const bs = [...el.querySelectorAll('button')], t = el.querySelector('#t'); const iv = c.every(250, () => { tl -= .25; t.textContent = '⏱ ' + Math.ceil(tl) + 's – Paare: ' + found + '/' + pairs; if (tl <= 0) { c.clear(iv); c.miss(); if (!c.over) { lv--; level(); } } });
      bs.forEach((b, i) => b.onclick = () => {
        if (open.length === 2 || open.includes(i) || b.disabled || c.over) return; b.textContent = cards[i]; open.push(i);
        if (open.length === 2) {
          const [a, d] = open;
          if (cards[a] === cards[d]) { bs[a].disabled = bs[d].disabled = true; open = []; found++; c.hit(10); if (found === pairs) { c.clear(iv); c.add(Math.round(tl) * 2); c.after(500, level); } }
          else { c.reset(); c.after(600, () => { bs[a].textContent = bs[d].textContent = '❓'; open = []; }); }
        }
      });
    } level();
  } },
  5: { icon: '➕', title: 'Mathe-Blitz', desc: 'Löse Rechenaufgaben, die Zeit pro Aufgabe wird kürzer. Falsch oder zu langsam = Leben weg. 3 Leben.', run(el, c) {
    let a, b, op, n = 0, tl, tmax, iv;
    el.innerHTML = '<div class="big" id="q" style="font-size:2.2rem;margin:6px"></div><div id="bar" style="height:8px;background:#ffd166;border-radius:4px;margin:4px auto;width:100%"></div><div id="np"></div>';
    const q = el.querySelector('#q'), bar = el.querySelector('#bar');
    const ask = () => {
      n++; c.lvl(1 + Math.floor(n / 6)); const r = Math.min(10 + n * 2, 60), ops = n < 4 ? ['+', '-'] : ['+', '-', '×'];
      op = pick(ops); a = 2 + rnd(op === '×' ? Math.min(12, 4 + Math.floor(n / 3)) : r); b = 2 + rnd(op === '×' ? 10 : r); if (op === '-' && b > a) [a, b] = [b, a];
      q.textContent = `${a} ${op} ${b} = ?`; tmax = tl = Math.max(4, 11 - n * .2);
    };
    const ans = () => op === '+' ? a + b : op === '-' ? a - b : a * b;
    numpad(el.querySelector('#np'), v => { if (v === ans()) { c.hit(5 + Math.ceil(tl)); } else c.miss(); if (!c.over) ask(); }, 4);
    iv = c.every(100, () => { tl -= .1; bar.style.width = Math.max(0, tl / tmax * 100) + '%'; if (tl <= 0) { c.miss(); if (!c.over) ask(); } }); ask();
  } },
  6: { icon: '❄️', title: 'Schneeflocken-Fang', desc: 'Bewege den Korb (Maus/Finger). Fange ❄️ und ⭐, weiche 🪨 aus! 3 Leben.', run(el, c) {
    el.innerHTML = '<canvas width="360" height="420"></canvas>'; const cv = el.firstChild, x = cv.getContext('2d'); let bx = 180, items = [], t = 0;
    cv.onpointermove = cv.onpointerdown = e => { const r = cv.getBoundingClientRect(); bx = (e.clientX - r.left) * cv.width / r.width; };
    c.every(30, () => {
      t++; c.lvl(1 + Math.floor(t / 400)); if (Math.random() < .09 + t * .00006) items.push({ x: 18 + rnd(324), y: 0, k: Math.random() < .2 ? 'rock' : Math.random() < .08 ? 'star' : 'flake', v: 2.6 + Math.random() * 2 + t / 700 });
      x.clearRect(0, 0, 360, 420); x.font = '28px serif'; x.textAlign = 'center';
      items.forEach(i => { i.y += i.v; x.fillText(i.k === 'rock' ? '🪨' : i.k === 'star' ? '⭐' : '❄️', i.x, i.y); });
      items = items.filter(i => { if (i.y > 380 && i.y < 420 && Math.abs(i.x - bx) < 34) { i.k === 'rock' ? c.miss() : c.hit(i.k === 'star' ? 25 : 5); return false; } if (i.y > 430) { if (i.k === 'flake') c.reset(); return false; } return true; });
      x.fillText('🧺', bx, 410);
    });
  } },
  7: { icon: '🔤', title: 'Wort-Salat', desc: 'Tippe die Buchstaben in der richtigen Reihenfolge an. Die Zeit pro Wort wird knapper. 3 Leben.', run(el, c) {
    const list = shuffle(WORDS); let w = 0, cur, pos, tl, tmax;
    el.innerHTML = '<div class="big" id="bar" style="height:8px;background:#ffd166;border-radius:4px"></div><div class="big" id="got" style="font-size:2rem;letter-spacing:6px;min-height:2.4rem;margin:8px"></div><div class="row" id="ls" style="gap:6px"></div>';
    const got = el.querySelector('#got'), ls = el.querySelector('#ls'), bar = el.querySelector('#bar');
    const next = () => {
      cur = list[w++ % list.length]; pos = 0; c.lvl(1 + Math.floor(w / 4)); tmax = tl = Math.max(9, 8 + cur.length * 1.6 - w * .3); got.textContent = '_ '.repeat(cur.length).trim();
      let s; do s = shuffle(cur.split('')); while (s.join('') === cur);
      ls.innerHTML = s.map((ch, i) => `<button data-i="${i}" style="min-width:40px;font-size:1.3rem;background:#2b4a7a">${ch}</button>`).join('');
      ls.querySelectorAll('button').forEach(b => b.onclick = () => {
        if (c.over || b.disabled) return;
        if (b.textContent === cur[pos]) { b.disabled = true; b.style.opacity = .25; pos++; got.textContent = cur.slice(0, pos).split('').join(' ') + ' _'.repeat(cur.length - pos); sfx('ok'); if (pos === cur.length) { c.hit(cur.length * 3 + Math.ceil(tl)); c.after(250, next); } }
        else { c.reset(); b.style.background = '#c1121f'; setTimeout(() => b.style.background = '#2b4a7a', 250); tl -= 1.5; sfx('bad'); }
      });
    };
    c.every(100, () => { tl -= .1; bar.style.width = Math.max(0, tl / tmax * 100) + '%'; if (tl <= 0) { c.miss(); if (!c.over) next(); } }); next();
  } },
  8: { icon: '🔢', title: 'Zahlen-Jagd', desc: 'Tippe die Zahlen der Reihe nach an – das Feld wird immer größer. Falsche Zahl kostet Zeit. 3 Leben.', run(el, c) {
    let lv = 0;
    function level() {
      lv++; c.lvl(lv); const n = Math.min(6, 2 + lv), tot = n * n; let nxt = 1, tl = tot * 1.5 + 4; const t0 = tl;
      el.innerHTML = '<div class="big" id="t"></div><div class="g4" style="grid-template-columns:repeat(' + n + ',1fr);max-width:' + (n * 62) + 'px">' + shuffle([...Array(tot)].map((_, i) => i + 1)).map(k => `<button class="cell" style="font-size:1.1rem;background:#2b4a7a">${k}</button>`).join('') + '</div>';
      const t = el.querySelector('#t'); const iv = c.every(100, () => { tl -= .1; t.textContent = `⏱ ${Math.max(0, Math.ceil(tl))}s – suche ${nxt}`; if (tl <= 0) { c.clear(iv); c.miss(); if (!c.over) { lv--; level(); } } });
      el.querySelectorAll('button').forEach(b => b.onclick = () => {
        if (c.over) return;
        if (+b.textContent === nxt) { b.style.visibility = 'hidden'; c.hit(2); if (nxt++ === tot) { c.clear(iv); c.add(Math.round(tl) * 3); c.after(300, level); } } else { c.reset(); tl -= 2; sfx('bad'); }
      });
    } level();
  } },
  9: { icon: '🎨', title: 'Farb-Chaos', desc: 'Tippe auf die FARBE oder das WORT – je nach Ansage! Zeit pro Frage sinkt. 3 Leben.', run(el, c) {
    const C = { Rot: '#e63946', Grün: '#2a9d8f', Gelb: '#ffd166', Blau: '#4895ef', Lila: '#b565d9' }, names = Object.keys(C); let n = 0, ans, tl, tmax;
    el.innerHTML = '<div class="big" id="m"></div><div id="bar" style="height:8px;background:#ffd166;border-radius:4px"></div><div class="big" id="w" style="font-size:3rem;margin:12px"></div><div class="row">' + names.map(k => `<button style="background:${C[k]};color:#111">${k}</button>`).join('') + '</div>';
    const w = el.querySelector('#w'), m = el.querySelector('#m'), bar = el.querySelector('#bar');
    const ask = () => { n++; c.lvl(1 + Math.floor(n / 8)); const t = pick(names), col = pick(names), byColor = n < 4 || Math.random() < .6; w.textContent = t; w.style.color = C[col]; ans = byColor ? col : t; m.textContent = byColor ? 'Tippe auf die FARBE' : 'Tippe auf das WORT'; tmax = tl = Math.max(1.5, 4.5 - n * .07); };
    el.querySelectorAll('button').forEach(b => b.onclick = () => { if (c.over) return; b.textContent === ans ? c.hit(5) : c.miss(); if (!c.over) ask(); });
    c.every(50, () => { tl -= .05; bar.style.width = Math.max(0, tl / tmax * 100) + '%'; if (tl <= 0) { c.miss(); if (!c.over) ask(); } }); ask();
  } },
  10: { icon: '🧝', title: 'Wichtel-Klopfen', desc: 'Klopfe die Wichtel 🧝 – aber NICHT den Grinch 👹! Verpasste Wichtel kosten ein Leben.', run(el, c) {
    let up = -1, kind, life = 1100, h;
    el.innerHTML = '<div class="g4" style="grid-template-columns:repeat(3,1fr);max-width:300px">' + [...Array(9)].map(() => '<button class="cell" style="font-size:2.2rem;aspect-ratio:1"></button>').join('') + '</div>';
    const bs = [...el.querySelectorAll('button')];
    bs.forEach((b, i) => b.onpointerdown = () => { if (c.over || i !== up) return; c.clear(h); b.textContent = ''; const k = kind; up = -1; k === 'elf' ? c.hit(10) : c.miss(); c.after(250, pop); });
    function pop() {
      bs.forEach(b => b.textContent = ''); up = rnd(9); kind = Math.random() < .2 ? 'grinch' : 'elf'; bs[up].textContent = kind === 'elf' ? '🧝' : '👹'; c.lvl(1 + Math.floor((1100 - life) / 80));
      h = c.after(life, () => { const k = kind; bs[up].textContent = ''; up = -1; if (k === 'elf') c.miss(); c.after(200, pop); }); life = Math.max(480, life - 12);
    } pop();
  } },
  11: { icon: '🔡', title: 'Galgen-Wichtel', desc: 'Errate das Weihnachtswort Buchstabe für Buchstabe. Jeder falsche Buchstabe kostet Zeit.', lives: 5, run(el, c) {
    const list = shuffle(WORDS); let w = 0, cur, found;
    el.innerHTML = '<div class="big" id="got" style="font-size:2rem;letter-spacing:6px;margin:10px"></div><div class="row" id="ks" style="gap:5px;max-width:420px;margin:auto"></div>';
    const got = el.querySelector('#got'), ks = el.querySelector('#ks');
    const next = () => {
      cur = list[w++ % list.length]; found = new Set(); c.lvl(w); show();
      ks.innerHTML = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => `<button style="width:34px;padding:8px 0;background:#2b4a7a">${l}</button>`).join('');
      ks.querySelectorAll('button').forEach(b => b.onclick = () => {
        if (c.over || b.disabled) return; b.disabled = true; b.style.opacity = .3; const l = b.textContent;
        if (cur.includes(l)) { found.add(l); c.hit(5); show(); if (cur.split('').every(x => found.has(x))) { c.add(cur.length * 3); c.after(350, next); } } else c.miss();
      });
    };
    const show = () => got.textContent = cur.split('').map(l => found.has(l) ? l : '_').join(' ');
    next();
  } },
  12: { icon: '🎯', title: 'Zielscheibe', desc: 'Triff die schrumpfenden Ziele – je früher, desto mehr Punkte. Verschwundene Ziele kosten ein Leben.', run(el, c) {
    el.innerHTML = '<div class="field"></div>'; const f = el.firstChild; let life = 1900;
    const spawn = () => {
      const b = document.createElement('div'), t0 = now(), L = life; let gone = false; b.className = 'target'; b.style.left = rnd(80) + '%'; b.style.top = rnd(76) + '%'; b.style.transition = `transform ${L}ms linear`;
      f.appendChild(b); requestAnimationFrame(() => requestAnimationFrame(() => b.style.transform = 'scale(.15)'));
      b.onpointerdown = e => { e.preventDefault(); if (gone || c.over) return; gone = true; const fr = (now() - t0) / L; b.remove(); c.hit(Math.max(2, Math.round(15 * (1 - fr)))); };
      c.after(L, () => { if (!gone) { gone = true; b.remove(); c.miss(); } }); life = Math.max(750, life - 22); c.lvl(1 + Math.floor((1900 - life) / 120)); c.after(Math.max(320, life / 1.9), spawn);
    }; spawn();
  } },
  13: { icon: '🃏', title: 'Höher oder Tiefer', desc: 'Wird die nächste Karte höher oder tiefer? Riskante Tipps geben mehr Punkte! 3 Leben.', run(el, c) {
    let cur = 1 + rnd(13); const nm = v => ({ 1: 'A', 11: 'B', 12: 'D', 13: 'K' }[v] || v);
    const draw = () => {
      const pH = (13 - cur + 1) / 13, pL = cur / 13, ph = Math.min(8, Math.round(1 / pH * 6)), pl = Math.min(8, Math.round(1 / pL * 6));
      el.innerHTML = `<div class="card" style="font-size:3.4rem;background:#fff;color:#111;border-radius:14px;display:inline-block;padding:14px 26px;margin:6px">${nm(cur)}</div><div class="row" style="margin-top:12px"><button data-d="1" style="font-size:1.1rem">⬆️ Höher<br><small>+${ph * 5}</small></button><button data-d="-1" style="font-size:1.1rem">⬇️ Tiefer<br><small>+${pl * 5}</small></button></div>`;
      el.querySelectorAll('button').forEach(b => b.onclick = () => {
        if (c.over) return; const d = +b.dataset.d, n = 1 + rnd(13), win = (n - cur) * d >= 0; el.querySelector('.card').textContent = nm(n);
        if (win) c.hit((d === 1 ? ph : pl) * 5); else c.miss(); cur = n; c.lvl(1 + Math.floor(c.score / 200)); c.after(550, () => !c.over && draw());
        el.querySelectorAll('button').forEach(x => x.disabled = true);
      });
    }; draw();
  } },
  14: { icon: '🎁', title: 'Geschenke zählen', desc: 'Geschenke blitzen kurz auf – wie viele waren es? Mit jeder Runde mehr und schneller. 3 Leben.', run(el, c) {
    let r = 0;
    function round() {
      r++; c.lvl(r); const n = 4 + Math.floor(r * 1.6) + rnd(4), tol = r > 6 ? 1 : 0;
      el.innerHTML = `<div class="big">Runde ${r} – merke dir die Zahl!</div><div class="field" style="height:240px">${[...Array(n)].map(() => `<span style="position:absolute;left:${rnd(90)}%;top:${rnd(86)}%;font-size:1.6rem">🎁</span>`).join('')}</div>`;
      c.after(Math.max(600, 1900 - r * 90), () => {
        el.innerHTML = '<div class="big">Wie viele waren es?</div><div id="np"></div>';
        numpad(el.querySelector('#np'), v => { const d = Math.abs(v - n); if (d === 0) c.hit(30); else if (d <= tol) c.hit(12); else { el.innerHTML = `<div class="big">Es waren ${n}!</div>`; c.miss(); } c.after(d === 0 || d <= tol ? 150 : 900, round); }, 3);
      });
    } round();
  } },
  15: { icon: '🛷', title: 'Schlitten-Rodeln', desc: 'Steuere mit ←/→ oder tippe links/rechts. Sammle ⭐, weiche 🌲 aus. 3 Leben.', run(el, c) {
    el.innerHTML = '<canvas width="300" height="440"></canvas>'; const cv = el.firstChild, x = cv.getContext('2d'); let lane = 1, obs = [], t = 0, inv = 0;
    const move = d => lane = Math.max(0, Math.min(2, lane + d));
    c.key(e => { if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); move(1); } });
    cv.onpointerdown = e => { const r = cv.getBoundingClientRect(); move(e.clientX - r.left < r.width / 2 ? -1 : 1); };
    c.every(30, () => {
      t++; inv = Math.max(0, inv - 1); const sp = 5 + t / 150; c.lvl(1 + Math.floor(t / 500)); if (t % 15 === 0) c.add(1);
      if (t % Math.max(14, Math.round(36 - t / 60)) === 0) obs.push({ l: rnd(3), y: -30, k: Math.random() < .3 ? 'star' : 'tree' });
      x.clearRect(0, 0, 300, 440); x.font = '34px serif'; x.textAlign = 'center';
      obs.forEach(o => { o.y += sp; x.fillText(o.k === 'star' ? '⭐' : '🌲', 50 + o.l * 100, o.y); });
      if (inv % 6 < 3) x.fillText('🛷', 50 + lane * 100, 410);
      obs = obs.filter(o => { if (o.l === lane && o.y > 375 && o.y < 440) { if (o.k === 'star') { c.hit(15); return false; } if (!inv) { inv = 40; c.miss(); } return o.k === 'tree'; } return o.y < 460; });
    });
  } },
  16: { icon: '🎚️', title: 'Genau in die Mitte', desc: 'Stoppe den Balken in der goldenen Zone. Die Zone wird immer kleiner, der Balken schneller. 3 Leben.', run(el, c) {
    let p = 0, dir = 1, n = 0;
    el.innerHTML = '<div style="position:relative;height:56px;background:#0d2140;border-radius:10px;overflow:hidden"><div id="z" style="position:absolute;top:0;height:100%;background:#ffd16688"></div><div id="m" style="position:absolute;top:0;width:8px;height:100%;background:#e63946"></div></div><button id="s" style="margin-top:14px;font-size:1.4rem;padding:16px 40px">STOPP</button><div class="big" id="r" style="min-height:1.6em"></div>';
    const m = el.querySelector('#m'), z = el.querySelector('#z'), r = el.querySelector('#r'); let zc = 50, zw = 22, paused = false;
    const newZone = () => { zw = Math.max(4, 22 - n * 1.3); zc = 12 + rnd(76); z.style.left = (zc - zw / 2) + '%'; z.style.width = zw + '%'; };
    c.every(16, () => { if (paused) return; p += dir * (1.1 + n * .13); if (p > 100 || p < 0) { dir *= -1; p = Math.max(0, Math.min(100, p)); } m.style.left = `calc(${p}% - 4px)`; });
    el.querySelector('#s').onpointerdown = () => {
      if (c.over || paused) return; paused = true; const d = Math.abs(p - zc);
      if (d <= zw / 2) { const q = d < zw / 6 ? 'PERFEKT! ' : 'Treffer '; r.textContent = q; c.hit(d < zw / 6 ? 25 : 12); n++; c.lvl(1 + Math.floor(n / 3)); } else { r.textContent = 'Daneben!'; c.miss(); }
      c.after(600, () => { r.textContent = ''; newZone(); paused = false; });
    }; newZone();
  } },
  17: { icon: '🔍', title: 'Der Außenseiter', desc: 'Finde das Symbol, das anders aussieht. Das Feld wächst, die Zeit sinkt. 3 Leben.', run(el, c) {
    const pairs = [['🎄', '🌲'], ['🎅', '🤶'], ['⭐', '🌟'], ['🔔', '🛎️'], ['🎁', '📦'], ['❄️', '❅'], ['🍪', '🥠'], ['🦌', '🫎']]; let n = 0, tl, tmax;
    el.innerHTML = '<div class="big" id="t"></div><div id="g"></div>'; const g = el.querySelector('#g'), t = el.querySelector('#t');
    const build = () => {
      n++; c.lvl(1 + Math.floor(n / 4)); const size = Math.min(8, 3 + Math.floor(n / 3)), [a, b] = shuffle(pick(pairs)), odd = rnd(size * size); tmax = tl = Math.max(4, 10 - n * .15);
      g.className = 'g4'; g.style.gridTemplateColumns = `repeat(${size},1fr)`; g.style.maxWidth = size * 52 + 'px';
      g.innerHTML = [...Array(size * size)].map((_, i) => `<button class="cell" style="font-size:${size > 5 ? 1.1 : 1.5}rem;background:#2b4a7a" data-o="${i === odd ? 1 : 0}">${i === odd ? b : a}</button>`).join('');
      g.querySelectorAll('button').forEach(bt => bt.onclick = () => { if (c.over) return; if (bt.dataset.o === '1') { c.hit(5 + Math.ceil(tl)); build(); } else { c.miss(); bt.style.opacity = .3; tl -= 1.5; } });
    };
    c.every(100, () => { tl -= .1; t.textContent = '⏱ ' + Math.max(0, tl).toFixed(1) + 's'; if (tl <= 0) { c.miss(); if (!c.over) build(); } }); build();
  } },
  18: { icon: '🎓', title: 'Weihnachts-Quiz', desc: 'Über 35 Fragen, 15 Sekunden pro Frage – je schneller, desto mehr Punkte! Falsch = Leben weg. 3 Leben.', run(el, c) {
    const qs = shuffle(QUIZ); let i = 0, tl;
    const ask = () => {
      const [q, opts, ok] = qs[i++ % qs.length]; c.lvl(1 + Math.floor(i / 5)); tl = 15; const sh = shuffle(opts.map((o, k) => [o, k === ok]));
      el.innerHTML = `<div class="big" style="font-size:1.1rem;min-height:3em">${i}. ${esc(q)}</div><div id="t" class="big"></div><div class="row" style="flex-direction:column;max-width:340px;margin:auto">${sh.map(([o, k]) => `<button data-ok="${k ? 1 : 0}">${esc(o)}</button>`).join('')}</div>`;
      el.querySelectorAll('button').forEach(b => b.onclick = () => { if (c.over) return; if (b.dataset.ok === '1') { c.hit(10 + Math.ceil(tl)); ask(); } else { c.miss(); b.disabled = true; b.style.opacity = .3; } });
    };
    c.every(100, () => { tl -= .1; const t = el.querySelector('#t'); if (t) t.textContent = '⏱ ' + Math.max(0, Math.ceil(tl)); if (tl <= 0) { c.miss(); if (!c.over) ask(); } }); ask();
  } },
  19: { icon: '⬆️', title: 'Pfeil-Rhythmus', desc: 'Pfeile fallen herab – drücke die richtige Pfeiltaste (oder tippe den Pfeil), wenn sie unten leuchten. 3 Leben.', run(el, c) {
    const A = ['⬅️', '⬇️', '⬆️', '➡️'], K = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight']; let arrows = [], t = 0;
    el.innerHTML = '<canvas width="280" height="380"></canvas><div class="row" style="margin-top:8px">' + A.map((a, i) => `<button data-i="${i}" style="font-size:1.4rem;width:64px">${a}</button>`).join('') + '</div>';
    const cv = el.querySelector('canvas'), x = cv.getContext('2d'), Y = 320;
    const press = l => { if (c.over) return; const cand = arrows.filter(a => a.l === l && Math.abs(a.y - Y) < 42).sort((a, b) => Math.abs(a.y - Y) - Math.abs(b.y - Y))[0]; if (cand) { cand.done = true; c.hit(Math.abs(cand.y - Y) < 14 ? 15 : 8); } else c.miss(); };
    c.key(e => { const l = K.indexOf(e.key); if (l >= 0) { e.preventDefault(); press(l); } });
    el.querySelectorAll('button').forEach(b => b.onpointerdown = () => press(+b.dataset.i));
    c.every(30, () => {
      t++; c.lvl(1 + Math.floor(t / 450)); const sp = 3.2 + t / 260; if (t % Math.max(14, Math.round(34 - t / 50)) === 0) arrows.push({ l: rnd(4), y: -20 });
      x.clearRect(0, 0, 280, 380); x.fillStyle = '#ffd16633'; x.fillRect(0, Y - 26, 280, 52); x.font = '34px serif'; x.textAlign = 'center';
      arrows.forEach(a => { a.y += sp; if (!a.done) x.fillText(A[a.l], 35 + a.l * 70, a.y + 12); });
      arrows = arrows.filter(a => { if (!a.done && a.y > Y + 48) { c.miss(); return false; } return !a.done && a.y < 400; });
    });
  } },
  20: { icon: '💡', title: 'Lichterkette', desc: 'Schalte alle Lichter aus! Ein Klick schaltet das Feld und seine Nachbarn um. Größere Rätsel, knappe Zeit. 3 Leben.', run(el, c) {
    let lv = 0;
    function level() {
      lv++; c.lvl(lv); const n = lv < 3 ? 3 : lv < 6 ? 4 : 5; let g = Array(n * n).fill(0), moves = 0, tl = n * n * 6 + 20;
      const tog = i => { const x = i % n, y = Math.floor(i / n); [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const a = x + dx, b = y + dy; if (a >= 0 && a < n && b >= 0 && b < n) g[b * n + a] ^= 1; }); };
      do { for (let k = 0; k < 3 + lv; k++) tog(rnd(n * n)); } while (g.every(v => !v));
      const draw = () => {
        el.innerHTML = `<div class="big" id="t">Züge: ${moves}</div><div class="g4" style="grid-template-columns:repeat(${n},1fr);max-width:${n * 66}px;margin-top:8px">` + g.map((v, i) => `<button class="cell" data-i="${i}" style="background:${v ? '#ffd166' : '#243b64'}!important;font-size:1.4rem">${v ? '💡' : ''}</button>`).join('') + '</div>';
        el.querySelectorAll('button').forEach(b => b.onclick = () => { if (c.over) return; tog(+b.dataset.i); moves++; sfx('ok'); if (g.every(v => !v)) { c.clear(iv); c.hit(Math.max(10, n * 30 - moves * 3) + Math.round(tl)); c.after(400, level); } else draw(); });
      }; draw();
      const iv = c.every(1000, () => { tl--; const t = el.querySelector('#t'); if (t) t.textContent = `Züge: ${moves} · ⏱ ${tl}s`; if (tl <= 0) { c.clear(iv); c.miss(); if (!c.over) { lv--; level(); } } });
    } level();
  } },
  21: { icon: '⏳', title: 'Zeit-Gefühl', desc: 'Stoppe die Uhr nach genau der gezeigten Zeit – die Anzeige verschwindet! Die Toleranz sinkt. 3 Leben.', run(el, c) {
    const T = [3, 5, 4, 7, 6, 8, 10, 5, 9, 12]; let n = 0, run = false, t0, iv, tgt, tol;
    el.innerHTML = '<div class="big" id="g" style="font-size:1.3rem"></div><div class="big" id="d" style="font-size:3rem;margin:10px">0.00</div><div class="big" id="r" style="min-height:1.5em"></div><button id="b" style="font-size:1.3rem;padding:14px 40px">Start</button>';
    const g = el.querySelector('#g'), d = el.querySelector('#d'), r = el.querySelector('#r'), b = el.querySelector('#b');
    const setup = () => { tgt = T[n % T.length]; tol = Math.max(.12, .9 - n * .06); c.lvl(1 + Math.floor(n / 3)); g.textContent = `Stoppe nach genau ${tgt} Sekunden (±${tol.toFixed(2)}s)`; d.textContent = '0.00'; r.textContent = ''; b.textContent = 'Start'; b.disabled = false; run = false; };
    b.onclick = () => {
      if (c.over) return;
      if (!run) { run = true; t0 = now(); b.textContent = 'Stopp'; iv = c.every(30, () => { const s = (now() - t0) / 1000; d.textContent = s < 1.2 ? s.toFixed(2) : '❓'; }); }
      else { c.clear(iv); b.disabled = true; const s = (now() - t0) / 1000, err = Math.abs(s - tgt); d.textContent = s.toFixed(2) + ' s'; n++;
        if (err <= tol) { r.textContent = err < .05 ? 'PERFEKT!' : 'Gut!'; c.hit(Math.round(30 * (1 - err / tol)) + 5); } else { r.textContent = `Daneben (${(s - tgt > 0 ? '+' : '') + (s - tgt).toFixed(2)}s)`; c.miss(); }
        c.after(1300, setup); }
    }; setup();
  } },
  22: { icon: '🐍', title: 'Weihnachts-Snake', desc: 'Sammle 🍪 (Gold-Kekse ⭐ geben mehr). Nicht in Wand oder dich selbst fahren! Wird immer schneller.', lives: 0, run(el, c) {
    el.innerHTML = '<canvas width="300" height="300"></canvas><div class="row" style="margin-top:8px"><button data-d="L">⬅️</button><button data-d="U">⬆️</button><button data-d="D">⬇️</button><button data-d="R">➡️</button></div>';
    const x = el.querySelector('canvas').getContext('2d'), N = 15, S = 20; let s = [[7, 7], [6, 7], [5, 7]], d = [1, 0], nd = d, f = [11, 7], gold = false, last = 0, eaten = 0, speed = 140;
    const M = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] }, K = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D' };
    const set = k => { const v = M[k]; if (v[0] + d[0] !== 0 || v[1] + d[1] !== 0) nd = v; };
    c.key(e => { if (K[e.key]) { e.preventDefault(); set(K[e.key]); } });
    el.querySelectorAll('button').forEach(b => b.onclick = () => set(b.dataset.d));
    function tick() {
      if (c.over) return; d = nd; const h = [s[0][0] + d[0], s[0][1] + d[1]];
      if (h[0] < 0 || h[1] < 0 || h[0] >= N || h[1] >= N || s.some(p => p[0] === h[0] && p[1] === h[1])) { c.miss(2); s = [[7, 7], [6, 7], [5, 7]]; d = [1, 0]; nd = d; c.after(450, tick); return; }
      s.unshift(h);
      if (h[0] === f[0] && h[1] === f[1]) { eaten++; if (c.time() - last > 6) c.reset(); last = c.time(); c.hit(gold ? 40 : 10); speed = Math.max(60, speed - 3); c.lvl(1 + Math.floor(eaten / 5)); gold = Math.random() < .15; do f = [rnd(N), rnd(N)]; while (s.some(p => p[0] === f[0] && p[1] === f[1])); } else s.pop();
      x.fillStyle = '#0d2140'; x.fillRect(0, 0, 300, 300); x.font = '18px serif'; x.fillText(gold ? '⭐' : '🍪', f[0] * S, f[1] * S + 16);
      s.forEach((p, i) => { x.fillStyle = i ? '#2a9d8f' : '#e63946'; x.fillRect(p[0] * S + 1, p[1] * S + 1, S - 2, S - 2); });
      c.after(speed, tick);
    } tick();
  } },
  23: { icon: '🧁', title: 'Lebkuchen-Turm', desc: 'Klicke/Leertaste, um den Lebkuchen fallen zu lassen. Perfekte Treffer lassen den Block wachsen! Kein Leben – ein Fehlwurf beendet.', lives: 0, run(el, c) {
    el.innerHTML = '<canvas width="300" height="440"></canvas>'; const cv = el.firstChild, x = cv.getContext('2d');
    let layers = [{ x: 90, w: 120 }], cur = { x: 0, w: 120 }, dir = 1, sp = 2.4; const H = 22;
    const drop = () => {
      if (c.over) return; const L = layers[layers.length - 1], l = Math.max(cur.x, L.x), r = Math.min(cur.x + cur.w, L.x + L.w);
      if (r - l < 3) { c.miss(2); layers = [{ x: 90, w: 120 }]; cur = { x: 0, w: 120 }; sp = 2.4; return; }
      const perfect = Math.abs(cur.x - L.x) < 4, w = perfect ? Math.min(150, L.w + 8) : r - l, xx = perfect ? L.x - (w - L.w) / 2 : l;
      layers.push({ x: xx, w }); perfect ? c.hit(20) : c.hit(8); if (!perfect) c.reset(); cur = { x: 0, w }; sp = Math.min(7, sp + .12); c.lvl(1 + Math.floor(layers.length / 6));
    };
    cv.onpointerdown = drop; c.key(e => { if (e.key === ' ') { e.preventDefault(); drop(); } });
    c.every(16, () => {
      cur.x += dir * sp; if (cur.x + cur.w > 300 || cur.x < 0) dir *= -1; x.fillStyle = '#0d2140'; x.fillRect(0, 0, 300, 440); const off = Math.max(0, (layers.length - 14) * H);
      layers.forEach((l, i) => { x.fillStyle = i % 2 ? '#b5651d' : '#d98e4f'; x.fillRect(l.x, 420 - (i + 1) * H + off, l.w, H - 2); });
      x.fillStyle = '#ffd166'; x.fillRect(cur.x, 420 - (layers.length + 1) * H + off, cur.w, H - 2);
    });
  } },
  24: { icon: '🎅', title: 'FINALE: Geschenke-Sturm', desc: 'Heiligabend! 🎁 = 20, 🎅 = 100 Punkte, 🪨 kostet Zeit. Alle Punkte doppelt!', lives: 5, run(el, c) {
    el.innerHTML = '<div class="field" style="height:380px"></div>'; const f = el.firstChild; let life = 1500;
    const spawn = () => {
      const r = Math.random(), k = r < .22 ? 'rock' : r < .3 ? 'santa' : 'gift', b = document.createElement('div'); let gone = false;
      b.textContent = k === 'rock' ? '🪨' : k === 'santa' ? '🎅' : pick(['🎁', '🎁', '🎄']); b.className = 'item'; b.style.left = rnd(84) + '%'; b.style.top = rnd(84) + '%';
      b.onpointerdown = e => { e.preventDefault(); if (gone || c.over) return; gone = true; b.remove(); k === 'rock' ? c.miss() : c.hit(k === 'santa' ? 100 : 20); };
      f.appendChild(b); c.after(k === 'santa' ? life * .7 : life, () => { if (!gone) { gone = true; b.remove(); if (k === 'gift') c.miss(.5); } });
      life = Math.max(520, life - 10); c.lvl(1 + Math.floor((1500 - life) / 100)); c.after(Math.max(240, life / 2.6), spawn);
    }; spawn();
  } },
};

// Beschreibungen vereinheitlichen: feste Spielzeit 2:30, Fehler kosten Zeit
Object.values(GAMES).forEach(g => {
  g.desc = g.desc.replace(/\s*Bis zu 5 Minuten\.?/gi, '').replace(/,? bis zu 5 Minuten!?/gi, '').replace(/\s*\d Leben\.?/g, '').replace(/\s*Kein Leben – ein Fehlwurf beendet\.?/, '').replace(/ ?Falsch oder zu langsam = Leben weg\.?/, '').replace(/Leben weg/g, 'Zeitstrafe').replace(/kostet ein Leben/g, 'kostet Zeit').replace(/kosten ein Leben/g, 'kosten Zeit').replace(/Jeder falsche Buchstabe kostet ein Leben \(5 Leben\)\./, 'Jeder falsche Buchstabe kostet Zeit.').replace(/Verpasste Wichtel kosten ein Leben\./, 'Verpasste Wichtel kosten Zeit.').replace(/Doppelte Punkte, 5 Leben/, 'Doppelte Punkte').replace(/Verschwundene Ziele kosten ein Leben\./, 'Verschwundene Ziele kosten Zeit.') + ' ⏱ Du hast 2:30 Minuten – jeder Fehler kostet 4 Sekunden. Hol dir Platz 1!';
  delete g.lives;
});

// 24 3D-Spiele (Three.js). kind 'H' = Highscore (mehr ist besser), 'T' = Bestzeit (weniger ist besser).
// Zeit-Spiele senden score = 600000 - Millisekunden, damit der Server weiter "höher = besser" speichern kann.
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
const now = () => performance.now();
const esc = s => String(s).replace(/[<>&"']/g, '');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TMAX = 600000;
const fmtScore = (d, s) => GAMES[d].kind === 'T' ? ((TMAX - s) / 1000).toFixed(2) + ' s' : String(s);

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

// ================= 3D-Framework =================
function play3D(day, stage, o, done, reg) {
  const G = GAMES[day];
  if (typeof THREE === 'undefined') { stage.innerHTML = '<div class="big">3D konnte nicht geladen werden (Internetverbindung prüfen).</div>'; return; }
  stage.innerHTML = '<div class="c3d"><canvas></canvas><div class="hud3"></div><div class="cdn"></div></div>';
  const wrap = stage.firstChild, cv = wrap.querySelector('canvas'), hud = wrap.querySelector('.hud3'), cdn = wrap.querySelector('.cdn');
  const W = Math.max(280, Math.min(520, wrap.clientWidth || 480)), H = Math.round(W * .75);
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W, H, false); cv.style.width = '100%'; cv.style.height = 'auto';
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
  const scene = new THREE.Scene(); { const cn = document.createElement('canvas'); cn.width = 4; cn.height = 256; const g = cn.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#06122e'); gr.addColorStop(.55, '#2b4a7d'); gr.addColorStop(1, '#5d86bd'); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const tx = new THREE.CanvasTexture(cn); tx.encoding = THREE.sRGBEncoding; scene.background = tx; } scene.fog = new THREE.Fog(0x2a3f68, 28, 105);
  const camera = new THREE.PerspectiveCamera(55, W / H, .1, 300); camera.position.set(0, 8, 10); camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x2a3550, .65)); const sun = new THREE.DirectionalLight(0xfff2d8, 1.15); sun.position.set(12, 26, 14); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: .5, far: 90 }); sun.shadow.bias = -.0006; scene.add(sun);
  const snow = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xaaccff, size: .14 })); const sp = new Float32Array(300 * 3);
  for (let i = 0; i < 300; i++) { sp[i * 3] = rnd(60) - 30; sp[i * 3 + 1] = rnd(25); sp[i * 3 + 2] = rnd(60) - 30; } snow.geometry.setAttribute('position', new THREE.BufferAttribute(sp, 3)); scene.add(snow);

  let over = false, started = false, t0 = 0, points = 0, pen = 0, lookAt = new THREE.Vector3(), camGoal = null;
  const ups = [], downs = [], upEvs = [], keyFns = [], startFns = [], keys = {}, rays = new THREE.Raycaster(), mouse = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ptr = { nx: 0, ny: 0, active: false, ground: new THREE.Vector3() };
  const updPtr = e => { const r = cv.getBoundingClientRect(); ptr.nx = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.ny = -((e.clientY - r.top) / r.height) * 2 + 1; mouse.set(ptr.nx, ptr.ny); rays.setFromCamera(mouse, camera); rays.ray.intersectPlane(plane, ptr.ground); };
  cv.addEventListener('pointermove', e => { ptr.active = true; updPtr(e); });
  cv.addEventListener('pointerdown', e => { e.preventDefault(); ptr.active = true; updPtr(e); if (started && !over) downs.forEach(f => f(e)); });
  const pup = e => { if (e.pointerType === 'touch') ptr.active = false; if (started && !over) upEvs.forEach(f => f(e)); };
  cv.addEventListener('pointerup', pup); cv.addEventListener('pointerleave', () => { ptr.active = false; });
  const kd = e => { keys[e.key.toLowerCase()] = true; if (started && !over) keyFns.forEach(f => f(e)); if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(e.key.toLowerCase())) e.preventDefault(); if (started && !over && e.key === ' ') downs.forEach(f => f({ key: true })); };
  const ku = e => { keys[e.key.toLowerCase()] = false; if (started && !over && e.key === ' ') upEvs.forEach(f => f({ key: true })); };
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);

  const mat = (col, em) => new THREE.MeshStandardMaterial({ color: col, emissive: em || 0, roughness: .5, metalness: .15 });
  const add = (geo, col, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat(col)); m.castShadow = m.receiveShadow = true; m.position.set(x, y, z); scene.add(m); return m; };
  const grp = (x = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); return g; };
  const sub = (g, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); g.add(m); return m; };
  const M = (geo, col) => { const m = new THREE.Mesh(geo, mat(col)); m.castShadow = m.receiveShadow = true; return m; };
  const fxs = [], pgeo = new THREE.SphereGeometry(.13, 6, 5); let shk = 0;
  const gtex = (() => { const cn = document.createElement('canvas'); cn.width = cn.height = 64; const g = cn.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cn); })();
  if (G.cross) { const xh = document.createElement('div'); xh.className = 'xh'; wrap.appendChild(xh); cv.style.cursor = 'none'; cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); xh.style.left = (e.clientX - r.left) + 'px'; xh.style.top = (e.clientY - r.top) + 'px'; xh.style.display = 'block'; }); cv.addEventListener('pointerleave', () => xh.style.display = 'none'); }
  const c = {
    THREE, scene, camera, ptr, keys, mat, add, grp, sub, M,
    get t() { return started ? (now() - t0) / 1000 : 0; }, get over() { return over; }, get points() { return points; }, info: '',
    box: (w, h, d, col, x, y, z) => add(new THREE.BoxGeometry(w, h, d), col, x, y, z),
    sph: (r, col, x, y, z) => add(new THREE.SphereGeometry(r, 18, 14), col, x, y, z),
    cone: (r, h, col, x, y, z) => add(new THREE.ConeGeometry(r, h, 14), col, x, y, z),
    cyl: (r, h, col, x, y, z) => add(new THREE.CylinderGeometry(r, r, h, 20), col, x, y, z),
    tor: (r, t, col, x, y, z) => add(new THREE.TorusGeometry(r, t, 10, 24), col, x, y, z),
    ground(w, d, x = 0, z = 0, col = 0x56657f) { const m = c.box(w, .2, d, col, x, -.1, z); return m; },
    tree(x, z, s = 1) { const g = grp(x, z); sub(g, M(new THREE.CylinderGeometry(.55, .7, 2.8, 10), 0x8a94a6), 0, 1.4, 0); sub(g, M(new THREE.ConeGeometry(.7, 1, 10), 0xe67e22), 0, 3.3, 0); g.scale.setScalar(s); return g; },
    snowman(x, z) { const g = grp(x, z); sub(g, M(new THREE.CylinderGeometry(.08, .08, 2, 8), 0x6b4423), 0, 1, 0);[[1, 0xffffff], [.78, 0xe63946], [.52, 0xffffff], [.28, 0xe63946]].forEach(([r, col], i) => { const d = sub(g, M(new THREE.CylinderGeometry(r, r, .1, 28), col), 0, 2.3, .05 + i * .03); d.rotation.x = Math.PI / 2; }); return g; },
    gift(x, z, col = 0xe63946) { const g = grp(x, z); const gm = sub(g, M(new THREE.OctahedronGeometry(.62), col), 0, .75, 0); gm.scale.y = 1.35; gm.material.emissive.set(col); gm.material.emissive.multiplyScalar(.35); return g; },
    label(text, size = 1) { const cn = document.createElement('canvas'); cn.width = cn.height = 128; const x = cn.getContext('2d'); x.fillStyle = '#fff'; x.font = 'bold 84px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = '#000'; x.lineWidth = 8; x.strokeText(text, 64, 68); x.fillText(text, 64, 68); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cn), depthTest: false })); s.scale.set(size, size, 1); return s; },
    rm(obj) { scene.remove(obj); },
    burst(x, y, z, col = 0xffd166, n = 12, sp = 6) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(pgeo, new THREE.MeshBasicMaterial({ color: col, transparent: true })); m.position.set(x, y, z); scene.add(m); const a = Math.random() * 6.28; fxs.push({ m, v: new THREE.Vector3(Math.cos(a) * sp * Math.random(), Math.random() * sp * .8 + 1, Math.sin(a) * sp * Math.random()), life: .7, max: .7 }); } },
    glow(x, y, z, col = 0xffd166, size = 1.5) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gtex, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.set(size, size, 1); sp.position.set(x, y, z); scene.add(sp); return sp; },
    boom(x, y, z, col = 0xffaa33, size = 3) { c.burst(x, y, z, col, 16, 8); const g = c.glow(x, y, z, col, size * .5); fxs.push({ m: g, grow: size * 3, life: .35, max: .35 }); c.shake(.1); sfx('bad'); },
    shake(a) { shk = Math.max(shk, a); },
    car(col = 0xe63946) { const g = grp(0, 0); sub(g, M(new THREE.BoxGeometry(1.5, .5, 2.6), col), 0, .55, 0); sub(g, M(new THREE.BoxGeometry(1.15, .5, 1.2), 0x1b2536), 0, 1.05, -.1); [[-.85, .8], [.85, .8], [-.85, -.8], [.85, -.8]].forEach(([x, z]) => { const w = sub(g, M(new THREE.CylinderGeometry(.36, .36, .3, 14), 0x111111), x, .36, z); w.rotation.z = Math.PI / 2; }); sub(g, M(new THREE.BoxGeometry(1.2, .08, .08), 0xffffaa), 0, .6, 1.31).material.emissive.set(0xaaaa44); return g; },
    humanoid(col = 0x4a6b3a, skin = 0x7fae6a) { const g = grp(0, 0), legs = []; [-.22, .22].forEach(x => { const lg = new THREE.Group(); lg.position.set(x, .9, 0); g.add(lg); const l = M(new THREE.BoxGeometry(.3, .9, .3), 0x2b3340); l.position.y = -.45; lg.add(l); legs.push(lg); }); sub(g, M(new THREE.BoxGeometry(.8, 1, .4), col), 0, 1.4, 0); [-.55, .55].forEach(x => { const a = sub(g, M(new THREE.BoxGeometry(.25, .85, .25), skin), x, 1.4, .2); a.rotation.x = -1.2; }); const head = sub(g, M(new THREE.SphereGeometry(.34, 14, 12), skin), 0, 2.2, 0); g.userData.head = head; g.userData.legs = legs; return g; },
    pickHit(list) { rays.setFromCamera(mouse, camera); const h = rays.intersectObjects(list, true)[0]; if (!h) return null; let ob = h.object; while (ob && !list.includes(ob)) ob = ob.parent; return ob ? { root: ob, obj: h.object, point: h.point } : null; },
    cam(x, y, z, tx, ty, tz) { camera.position.set(x, y, z); lookAt.set(tx, ty, tz); camera.lookAt(lookAt); },
    onKey: fn => keyFns.push(fn), onStart: fn => startFns.push(fn), get pen() { return pen; }, up: fn => ups.push(fn), down: fn => downs.push(fn), release: fn => upEvs.push(fn),
    pick(list) { rays.setFromCamera(mouse, camera); const h = rays.intersectObjects(list, true)[0]; if (!h) return null; let ob = h.object; while (ob && !list.includes(ob)) ob = ob.parent; return ob || null; },
    steer(p, sp, dt, bx, bz) {
      let dx = 0, dz = 0; if (keys.arrowleft || keys.a) dx--; if (keys.arrowright || keys.d) dx++; if (keys.arrowup || keys.w) dz--; if (keys.arrowdown || keys.s) dz++;
      if (ptr.active && !dx && !dz) { const vx = ptr.ground.x - p.x, vz = ptr.ground.z - p.z, d = Math.hypot(vx, vz); if (d > .35) { dx = vx / d; dz = vz / d; } }
      const l = Math.hypot(dx, dz) || 1; p.x = clamp(p.x + dx / l * sp * dt, -bx, bx); p.z = clamp(p.z + dz / l * sp * dt, -bz, bz); return [dx, dz];
    },
    setScore(n) { points = Math.max(0, Math.round(n)); },
    score(n) { points = Math.max(0, points + n); if (n > 0) sfx('ok'); else if (n < 0) sfx('bad'); },
    penalty(ms) { pen += ms; sfx('bad'); },
    flash(col = '#ff0000') { wrap.style.boxShadow = '0 0 0 4px ' + col; setTimeout(() => wrap.style.boxShadow = '', 160); },
    toast(t) { const e = document.createElement('div'); e.className = 'ban3'; e.textContent = t; wrap.appendChild(e); setTimeout(() => e.remove(), 1000); },
    end(scoreOverride) { // Highscore-Ende (oder Zeit-Spiel gescheitert)
      if (over) return; over = true; cleanup(); done(scoreOverride !== undefined ? Math.round(scoreOverride) : Math.round(points));
    },
    win() { if (over) return; over = true; cleanup(); done(clamp(Math.round(TMAX - ((now() - t0) + pen)), 0, TMAX)); },
    winMs(ms) { if (over) return; over = true; cleanup(); done(clamp(Math.round(TMAX - ms), 0, TMAX)); },
  };
  let raf, last = now(), hudT = 0;
  function cleanup() { cancelAnimationFrame(raf); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); try { renderer.dispose(); } catch { } }
  reg(() => { over = true; cleanup(); });

  function best() { if (!o.others.length) return 'Noch niemand sonst gespielt – du führst!'; const top = o.others.slice().sort((a, b) => b.s - a.s)[0]; return (G.kind === 'T' ? '🏁 Bestzeit: ' : '👑 Highscore: ') + esc(top.n) + ' ' + fmtScore(day, top.s); }
  function drawHud() {
    const el = c.t; let left = '';
    if (G.limit) { const l = Math.max(0, G.limit - el); left = `⏱ ${Math.ceil(l)}s`; }
    const main = G.noClock ? (c.info || '') : G.kind === 'T' ? `⏱ ${(el + pen / 1000).toFixed(1)}s` : `⭐ ${points}`;
    hud.innerHTML = `<b>${main}</b> ${left ? '· ' + left : ''} ${c.info && !G.noClock ? '· ' + c.info : ''}<div>${best()}${o.best ? ' · Dein Rekord: ' + fmtScore(day, o.best) : ''}</div>`;
  }
  function loop() {
    if (over) return; raf = requestAnimationFrame(loop); const n = now(), dt = Math.min(.05, (n - last) / 1000); last = n;
    if (started) { ups.forEach(f => { if (!over) f(dt); }); if (G.limit && c.t >= G.limit) c.end(); }
    const p = snow.geometry.attributes.position; for (let i = 0; i < 300; i++) { p.array[i * 3 + 1] -= dt * .5; if (p.array[i * 3 + 1] < 0) p.array[i * 3 + 1] = 25; } p.needsUpdate = true;
    if (n - hudT > 100) { hudT = n; drawHud(); }
    for (let i = fxs.length - 1; i >= 0; i--) { const f = fxs[i]; f.life -= dt; if (f.v) { f.m.position.addScaledVector(f.v, dt); f.v.y -= 14 * dt; f.m.material.opacity = Math.max(0, f.life / f.max); f.m.scale.setScalar(Math.max(.1, f.life / f.max)); } if (f.grow) { f.m.scale.setScalar(f.m.scale.x + f.grow * dt); f.m.material.opacity = Math.max(0, f.life / f.max); } if (f.life <= 0) { scene.remove(f.m); fxs.splice(i, 1); } }
    let ox = 0, oy = 0; if (shk > .005) { ox = (Math.random() - .5) * shk * 2; oy = (Math.random() - .5) * shk * 2; shk *= .88; } camera.position.x += ox; camera.position.y += oy;
    renderer.render(scene, camera); camera.position.x -= ox; camera.position.y -= oy;
  }
  G.run(c); loop(); drawHud();
  let k = 3; cdn.textContent = k; sfx('lvl');
  const iv = setInterval(() => { if (over) return clearInterval(iv); k--; if (k > 0) { cdn.textContent = k; sfx('ok'); } else { clearInterval(iv); cdn.textContent = 'LOS!'; sfx('combo'); started = true; t0 = now(); startFns.forEach(f => f()); setTimeout(() => cdn.textContent = '', 600); } }, 800);
}

// ================= Die 24 Spiele =================
const GAMES = {
  1: { icon: '🎁', title: 'Geschenke-Sammler', kind: 'H', limit: 60, desc: 'Steuere den Schlitten (Maus/Finger folgt, oder Pfeiltasten) und sammle in 60 Sekunden so viele Geschenke wie möglich. Bäume bremsen dich!', run(c) {
    c.cam(0, 14, 9, 0, 0, 0); c.ground(26, 22); const me = c.car(0xe63946), trees = [...Array(7)].map(() => c.tree(rnd(20) - 10, rnd(15) - 7, 1.1)), gifts = [];
    const spawn = () => gifts.push(c.gift(rnd(20) - 10, rnd(15) - 7, pick([0xffd166, 0x4895ef, 0x2a9d8f, 0xb565d9]))); for (let i = 0; i < 6; i++) spawn(); let slow = 0;
    c.up(dt => {
      const [dx, dz] = c.steer(me.position, slow > 0 ? 4 : 9, dt, 11, 8); slow -= dt; if (dx || dz) me.rotation.y = Math.atan2(dx, dz); gifts.forEach(g => g.rotation.y += dt * 2);
      for (let i = gifts.length - 1; i >= 0; i--) if (Math.hypot(gifts[i].position.x - me.position.x, gifts[i].position.z - me.position.z) < 1.3) { c.rm(gifts[i]); gifts.splice(i, 1); c.score(10); spawn(); }
      trees.forEach(t => { if (Math.hypot(t.position.x - me.position.x, t.position.z - me.position.z) < 1.4 && slow <= 0) { slow = 1.2; c.score(-5); c.flash(); } });
    });
  } },
  2: { icon: '⛄', title: 'Schneemann-Schießstand', kind: 'H', limit: 45, desc: 'Schneemänner tauchen auf – klicke sie ab, bevor sie verschwinden! Je weiter hinten, desto mehr Punkte. 45 Sekunden.', run(c) {
    c.cam(0, 4, 9, 0, 1.5, -6); c.ground(40, 40, 0, -10); let men = [];
    const spawn = () => { const z = pick([-5, -9, -13]), x = pick([-7, -3.5, 0, 3.5, 7]) + rnd(10) / 10; if (men.some(m => Math.abs(m.position.x - x) < 2 && Math.abs(m.position.z - z) < 2)) return; const m = c.snowman(x, z); m.scale.setScalar(.01); m.userData = { born: c.t, life: Math.max(1.1, 2.2 - c.t * .02), z }; men.push(m); };
    c.down(() => { const m = c.pick(men); if (m) { c.score(10 + Math.round((-m.userData.z - 5) * 2)); c.rm(m); men = men.filter(x => x !== m); } });
    let acc = 0; c.up(dt => {
      acc += dt; if (acc > Math.max(.35, .8 - c.t * .008)) { acc = 0; spawn(); }
      men.forEach(m => { const a = c.t - m.userData.born; m.scale.setScalar(clamp(a * 5, .01, 1) * (a > m.userData.life - .25 ? Math.max(.01, (m.userData.life - a) * 4) : 1)); });
      men = men.filter(m => { if (c.t - m.userData.born > m.userData.life) { c.rm(m); return false; } return true; });
    });
  } },
  3: { icon: '🛷', title: 'Schlitten-Runner', kind: 'H', desc: 'Wechsle die Spur (←/→ oder links/rechts tippen), weiche den Bäumen aus und sammle Geschenke. Wie weit kommst du?', run(c) {
    c.cam(0, 5, 9, 0, 1, -8); const L = [-3.5, 0, 3.5]; let lane = 1; const me = c.car(0xe63946), obs = []; c.ground(30, 400, 0, -150);
    for (let i = 0; i < 14; i++) { const t = c.tree((rnd(2) ? 1 : -1) * (7 + rnd(5)), -i * 14, 1.3); t.userData.side = 1; obs.push(t); }
    let dist = 0, sp = 14, acc = 0, coins = 0; const move = d => lane = clamp(lane + d, 0, 2);
    c.down(e => { if (e.key) return; move(c.ptr.nx < 0 ? -1 : 1); }); c.onKey(e => { if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1); });
    c.up(dt => {
      sp = 14 + c.t * .35; dist += sp * dt; c.info = Math.round(dist) + ' m'; me.position.x += (L[lane] - me.position.x) * Math.min(1, dt * 12); acc += dt * sp; if (acc > 12) { acc = 0; const l = rnd(3), g = c.gift(L[l], -70, 0xffd166); g.userData = { coin: 1 }; obs.push(g); if (Math.random() < .8) { const t = c.tree(L[(l + 1 + rnd(2)) % 3], -70, 1.2); t.userData = { bad: 1 }; obs.push(t); } }
      for (let i = obs.length - 1; i >= 0; i--) { const ob = obs[i]; ob.position.z += sp * dt; if (ob.userData.side && ob.position.z > 12) ob.position.z -= 196; if (!ob.userData.side && ob.position.z > 14) { c.rm(ob); obs.splice(i, 1); continue; }
        if (!ob.userData.side && Math.abs(ob.position.z) < 1.5 && Math.abs(ob.position.x - me.position.x) < 1.4) { if (ob.userData.coin) { coins++; sfx('combo'); c.rm(ob); obs.splice(i, 1); } else if (ob.userData.bad) { c.flash(); return c.end(Math.round(dist) + coins * 5); } } }
      c.setScore(Math.round(dist) + coins * 5);
    });
  } },
  4: { icon: '🎄', title: 'Baum-Schmücken', kind: 'T', desc: 'Klicke 15 leuchtende Kugeln am Baum so schnell wie möglich an. Daneben klicken kostet 0,5 Sekunden. Bestzeit zählt!', run(c) {
    c.cam(0, 5, 13, 0, 4, 0); c.ground(30, 30); const tr = c.tree(0, 0, 2.4); let n = 0, ball = null; const cols = [0xff4d4d, 0xffd166, 0x4895ef, 0xb565d9, 0x2ee6a6];
    const spawn = () => { if (ball) c.rm(ball); const h = 1.2 + Math.random() * 5.2, r = (6.4 - h) * .42 * (.5 + Math.random() * .6), a = Math.random() * 6.28; ball = c.sph(.34, pick(cols), Math.cos(a) * Math.min(r, 3), h, Math.sin(a) * 1.4 + 1.2); ball.material.emissive.set(ball.material.color); };
    spawn(); c.info = '0/15'; c.down(() => { if (c.pick([ball])) { n++; c.info = n + '/15'; c.score(1); if (n >= 15) return c.win(); spawn(); } else c.penalty(500); });
    c.up(dt => { tr.rotation.y += dt * .3; if (ball) ball.scale.setScalar(1 + Math.sin(c.t * 9) * .12); });
  } },
  5: { icon: '🧱', title: 'Lebkuchen-Turm 3D', kind: 'H', desc: 'Klicke oder drücke Leertaste, um den Block fallen zu lassen. Was übersteht, wird abgeschnitten. Baue den höchsten Turm!', run(c) {
    const Hh = .6; let layers = [{ p: [0, 0], s: [3, 3] }], axis = 0, cur = null, dir = 1, sp = 3.2; c.ground(30, 30);
    c.box(3, Hh, 3, 0xb5651d, 0, Hh / 2, 0); let camY = 4;
    const spawn = () => { const L = layers[layers.length - 1], m = c.box(L.s[0], Hh, L.s[1], layers.length % 2 ? 0xd98e4f : 0xc77d3a, 0, layers.length * Hh + Hh / 2, 0); cur = { m, s: [...L.s], p: -5 }; dir = 1; };
    spawn(); c.cam(9, 6, 9, 0, 2, 0);
    c.down(() => {
      const L = layers[layers.length - 1], a = axis, lo = Math.max(cur.p - cur.s[a] / 2, L.p[a] - L.s[a] / 2), hi = Math.min(cur.p + cur.s[a] / 2, L.p[a] + L.s[a] / 2);
      if (hi - lo < .12) { c.flash(); return c.end(Math.max(0, layers.length - 1) * 10); }
      const perfect = Math.abs(cur.p - L.p[a]) < .15, ns = [...L.s], np = [...L.p]; if (perfect) { np[a] = L.p[a]; c.toast('PERFEKT!'); sfx('combo'); } else { ns[a] = hi - lo; np[a] = (lo + hi) / 2; }
      cur.m.scale.set(ns[0] / cur.s[0] || 1, 1, ns[1] / cur.s[1] || 1); cur.m.position.x = a === 0 ? np[0] : L.p[0]; cur.m.position.z = a === 1 ? np[1] : L.p[1];
      layers.push({ p: [a === 0 ? np[0] : L.p[0], a === 1 ? np[1] : L.p[1]], s: ns }); c.score(perfect ? 20 : 10); axis = 1 - axis; sp = Math.min(7, sp + .15); camY += Hh; spawn();
    });
    c.up(dt => { cur.p += dir * sp * dt; if (cur.p > 5 || cur.p < -5) dir *= -1; const L = layers[layers.length - 1]; if (axis === 0) { cur.m.position.x = cur.p; cur.m.position.z = L.p[1]; } else { cur.m.position.z = cur.p; cur.m.position.x = L.p[0]; }
      camera3(c, 9, 6 + (layers.length * Hh) * .9, 9, 0, layers.length * Hh * .8, 0, dt); });
  } },
  6: { icon: '🎿', title: 'Slalom-Abfahrt', kind: 'T', desc: 'Steuere den Schlitten mit der Maus/Finger oder ←/→ durch alle 12 Tore. Verpasste Tore kosten 2 Sekunden. Bestzeit zählt!', run(c) {
    c.ground(40, 360, 0, -150); const me = c.car(0x4895ef), gates = []; let z = -22, gi = 0;
    for (let i = 0; i < 12; i++) { const gx = rnd(9) - 4.5; const a = c.cyl(.18, 3, 0xe63946, gx - 2.2, 1.5, z), b = c.cyl(.18, 3, 0xe63946, gx + 2.2, 1.5, z); gates.push({ gx, z, done: false, a, b }); z -= 20 + rnd(6); }
    for (let i = 0; i < 40; i++) c.tree((rnd(2) ? 1 : -1) * (9 + rnd(6)), -rnd(300), 1.3); c.info = '0/12'; const fin = z - 10; c.box(30, .3, 1, 0x2ee6a6, 0, .15, fin);
    c.up(dt => {
      me.position.z -= 17 * dt; let tx = c.ptr.active ? c.ptr.nx * 8 : me.position.x; if (c.keys.arrowleft) tx = me.position.x - 8; if (c.keys.arrowright) tx = me.position.x + 8; me.position.x += (clamp(tx, -9, 9) - me.position.x) * Math.min(1, dt * 6); me.rotation.z = (me.position.x - tx) * -.02;
      c.cam(me.position.x * .6, 4.5, me.position.z + 9, me.position.x * .5, 1, me.position.z - 10);
      gates.forEach(g => { if (!g.done && me.position.z < g.z) { g.done = true; gi++; if (Math.abs(me.position.x - g.gx) < 2.2) { g.a.material.color.set(0x2ee6a6); g.b.material.color.set(0x2ee6a6); sfx('ok'); } else { c.penalty(2000); c.flash(); } c.info = gi + '/12'; } });
      if (me.position.z < fin) c.win();
    });
  } },
  7: { icon: '🔔', title: 'Glocken-Simon 3D', kind: 'H', desc: 'Merke dir die Reihenfolge der leuchtenden Glocken und klicke sie nach. Jede Runde eine mehr! Ein Fehler beendet das Spiel.', run(c) {
    c.cam(0, 5, 9, 0, 1, 0); c.ground(30, 20); const cols = [0xe63946, 0x2a9d8f, 0xffd166, 0x4361ee], bells = cols.map((col, i) => { const b = c.cone(1.2, 2.4, col, (i - 1.5) * 3.2, 1.2, 0); b.rotation.x = Math.PI; b.position.y = 1.4; return b; });
    const seq = []; let pos = 0, busy = true; const light = (i, on) => bells[i].material.emissive.set(on ? cols[i] : 0x000000);
    const play = () => { busy = true; pos = 0; seq.push(rnd(4)); c.info = 'Runde ' + seq.length; let k = 0; const step = () => { if (c.over) return; if (k >= seq.length) { busy = false; return; } const i = seq[k++]; light(i, true); sfx('ok'); setTimeout(() => { light(i, false); setTimeout(step, 160); }, Math.max(220, 520 - seq.length * 20)); }; setTimeout(step, 700); };
    c.down(() => { if (busy) return; const b = c.pick(bells); if (!b) return; const i = bells.indexOf(b); light(i, true); setTimeout(() => light(i, false), 200);
      if (i !== seq[pos]) { c.flash(); return c.end((seq.length - 1) * 10); } pos++; sfx('ok'); if (pos === seq.length) { c.score(10); busy = true; setTimeout(play, 700); } });
    c.up(dt => bells.forEach((b, i) => b.position.y = 1.4 + Math.sin(c.t * 3 + i) * .05)); c.onStart(play);
  } },
  8: { icon: '❄️', title: 'Schneeball-Zielwurf', kind: 'H', desc: '8 Würfe auf die Zielscheibe: Zielen mit der Maus, Klick wirft. Je näher am Zentrum, desto mehr Punkte (max. 100).', run(c) {
    c.cam(0, 2.4, 7, 0, 2, -20); c.ground(30, 60, 0, -20); const tz = -22; [[5, 0xffffff], [3.6, 0xe63946], [2.3, 0xffffff], [1.2, 0xe63946], [.5, 0xffd166]].forEach(([r, col], i) => { const m = c.cyl(r, .1, col, 0, 2.2, tz - i * .01); m.rotation.x = Math.PI / 2; });
    c.box(.3, 2.4, .3, 0x6b4423, 0, 1, tz - .3); let left = 8, ball = null, v = null, lock = false; c.info = 'Würfe: 8';
    c.down(() => { if (ball || lock || left <= 0) return; left--; c.info = 'Würfe: ' + left; const dir = new THREE.Vector3(c.ptr.nx * .55, c.ptr.ny * .35 + .12, -1).normalize(); ball = c.sph(.25, 0xffffff, 0, 1.6, 4); v = dir.multiplyScalar(24); sfx('ok'); });
    c.up(dt => {
      if (!ball) return; v.y -= 9.8 * dt; ball.position.addScaledVector(v, dt);
      if (ball.position.z <= tz || ball.position.y < .2) { const d = Math.hypot(ball.position.x, ball.position.y - 2.2), hit = ball.position.z <= tz + 1; const pts = !hit ? 0 : d < .5 ? 100 : d < 1.2 ? 60 : d < 2.3 ? 35 : d < 3.6 ? 15 : d < 5 ? 5 : 0; c.score(pts); c.toast(pts ? '+' + pts : 'Daneben'); ball.position.z = Math.max(ball.position.z, tz); ball = null; lock = true; setTimeout(() => { lock = false; if (left === 0) c.end(); }, 800); }
    });
  } },
  9: { icon: '🦘', title: 'Hürdenlauf', kind: 'H', desc: 'Der Wichtel rennt von allein – springe mit Klick/Leertaste/↑ über die Hürden! Immer schneller. Wie weit kommst du?', run(c) {
    c.cam(0, 4, 8, 0, 1.5, -8); c.ground(24, 400, 0, -150); const me = c.box(.9, 1.4, .9, 0x2a9d8f, 0, .7, 0), hs = []; let vy = 0, y = 0, dist = 0, sp = 12, acc = 0;
    const jump = () => { if (y <= 0.01) { vy = 10; sfx('ok'); } }; c.down(jump); c.onKey(e => { if (e.key === 'ArrowUp') jump(); });
    for (let i = 0; i < 20; i++) c.tree((rnd(2) ? 1 : -1) * (6 + rnd(5)), -i * 12, 1.2);
    c.up(dt => {
      sp = 12 + c.t * .35; dist += sp * dt; c.info = Math.round(dist) + ' m'; vy -= 26 * dt; y += vy * dt; if (y < 0) { y = 0; vy = 0; } me.position.y = .7 + y; acc += sp * dt; if (acc > 14 + rnd(8)) { acc = 0; const h = c.box(5, 1, .5, 0xe63946, 0, .5, -60); hs.push(h); }
      for (let i = hs.length - 1; i >= 0; i--) { const h = hs[i]; h.position.z += sp * dt; if (Math.abs(h.position.z) < .75 && y < .95) { c.flash(); return c.end(Math.round(dist / 2)); } if (h.position.z > 12) { c.rm(h); hs.splice(i, 1); } }
      c.setScore(dist / 2);
    });
  } },
  10: { icon: '🌲', title: 'Wald-Labyrinth', kind: 'T', desc: 'Finde den Weg durch das Labyrinth zum goldenen Ziel! Steuerung: Maus/Finger folgt oder Pfeiltasten. Bestzeit zählt.', run(c) {
    const n = 8, cs = 2, off = n * cs / 2; c.ground(n * cs + 4, n * cs + 4); c.cam(0, 21, 9, 0, 0, 1.2);
    const Hw = [...Array(n + 1)].map(() => Array(n).fill(true)), Vw = [...Array(n)].map(() => Array(n + 1).fill(true)), seen = [...Array(n)].map(() => Array(n).fill(false));
    const dfs = (i, j) => { seen[j][i] = true; shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]]).forEach(([di, dj]) => { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= n || b >= n || seen[b][a]) return; if (di === 1) Vw[j][i + 1] = false; if (di === -1) Vw[j][i] = false; if (dj === 1) Hw[j + 1][i] = false; if (dj === -1) Hw[j][i] = false; dfs(a, b); }); }; dfs(0, 0);
    const rects = []; for (let j = 0; j <= n; j++) for (let i = 0; i < n; i++) if (Hw[j][i]) { const x = (i + .5) * cs - off, z = j * cs - off; c.box(cs + .2, 1.3, .25, 0x2a8a50, x, .65, z); rects.push([x - cs / 2 - .1, x + cs / 2 + .1, z - .125, z + .125]); }
    for (let j = 0; j < n; j++) for (let i = 0; i <= n; i++) if (Vw[j][i]) { const x = i * cs - off, z = (j + .5) * cs - off; c.box(.25, 1.3, cs + .2, 0x2a8a50, x, .65, z); rects.push([x - .125, x + .125, z - cs / 2 - .1, z + cs / 2 + .1]); }
    const me = c.sph(.4, 0xe63946, -off + 1, .4, -off + 1), gx = off - 1, gz = off - 1, goal = c.cyl(.5, 1.6, 0xffd166, gx, .8, gz); goal.material.emissive.set(0x886600);
    const hitW = (x, z) => rects.some(r => x + .38 > r[0] && x - .38 < r[1] && z + .38 > r[2] && z - .38 < r[3]);
    c.up(dt => { const p = me.position.clone(); c.steer(p, 6.5, dt, 99, 99); if (!hitW(p.x, me.position.z)) me.position.x = p.x; if (!hitW(me.position.x, p.z)) me.position.z = p.z; goal.rotation.y += dt * 3; if (Math.hypot(me.position.x - gx, me.position.z - gz) < .9) c.win(); });
  } },
  11: { icon: '🎅', title: 'Santa-Flug', kind: 'H', limit: 60, desc: 'Fliege Santa durch die goldenen Ringe! Die Maus/der Finger steuert Höhe und Seite. Aufeinanderfolgende Treffer geben Bonus. 60 Sekunden.', run(c) {
    c.cam(0, 4, 10, 0, 3, -10); const me = c.box(1.8, .8, 2.4, 0xe63946, 0, 3, 0); c.cone(.5, 1.2, 0xffffff, 0, 3.9, .3); const rings = []; let acc = 0, combo = 0, sp = 18;
    for (let i = 0; i < 30; i++) c.sph(.08, 0xffffff, rnd(40) - 20, 1 + rnd(14), -rnd(60));
    c.up(dt => {
      const tx = c.ptr.active ? c.ptr.nx * 7 : (c.keys.arrowleft ? -7 : c.keys.arrowright ? 7 : me.position.x), ty = c.ptr.active ? 3.2 + c.ptr.ny * 3.4 : (c.keys.arrowup ? 6 : c.keys.arrowdown ? 1 : me.position.y); me.position.x += (tx - me.position.x) * Math.min(1, dt * 6); me.position.y += (ty - me.position.y) * Math.min(1, dt * 6); me.rotation.z = (me.position.x - tx) * .08; sp = 18 + c.t * .15;
      acc += dt; if (acc > Math.max(.75, 1.4 - c.t * .01)) { acc = 0; const r = c.tor(1.5, .18, 0xffd166, rnd(10) - 5, 1.8 + rnd(40) / 10, -70); r.material.emissive.set(0x886600); rings.push(r); }
      for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.position.z += sp * dt; if (r.position.z > 0 && !r.userData.j) { r.userData.j = 1; if (Math.hypot(r.position.x - me.position.x, r.position.y - me.position.y) < 1.7) { combo++; c.score(10 + Math.min(combo, 6) * 3); r.material.color.set(0x2ee6a6); } else { combo = 0; c.flash(); } c.info = combo > 1 ? '🔥 x' + combo : ''; } if (r.position.z > 14) { c.rm(r); rings.splice(i, 1); } }
    });
  } },
  12: { icon: '🍪', title: 'Keks-Dreher', kind: 'H', limit: 30, desc: 'Klicke den riesigen Keks so oft du kannst – 30 Sekunden! Goldene Kekse 🌟 geben 25 Punkte.', run(c) {
    c.cam(0, 7, 7, 0, 0, 0); const ck = c.grp(); const base = c.cyl(2.2, .7, 0xd9a05b); ck.add(base); base.position.set(0, 0, 0); for (let i = 0; i < 9; i++) { const ch = c.sph(.22, 0x4a2c14, Math.cos(i * 2.1) * 1.2 * Math.random() + .1, .4, Math.sin(i * 2.1) * 1.2); ck.add(ch); ch.position.set(Math.cos(i * 2.1) * (.4 + Math.random() * 1.3), .38, Math.sin(i * 2.1) * (.4 + Math.random() * 1.3)); }
    let gold = null, gAt = 4, pulse = 0; c.ground(24, 24);
    c.down(() => { if (gold && c.pick([gold])) { c.score(25); c.rm(gold); gold = null; c.toast('+25'); return; } if (c.pick([ck])) { c.score(1); pulse = .18; } });
    c.up(dt => { ck.rotation.y += dt * 1.2; pulse = Math.max(0, pulse - dt); ck.scale.setScalar(1 + pulse * 1.2); if (!gold && c.t > gAt) { gold = c.sph(.6, 0xffd166, rnd(10) - 5, 1, rnd(6) - 5); gold.material.emissive.set(0xaa8800); gold.userData.born = c.t; } if (gold && c.t - gold.userData.born > 1.8) { c.rm(gold); gold = null; gAt = c.t + 2 + rnd(3); } if (!gold && c.t > gAt) gAt = c.t + 3; });
  } },
  13: { icon: '🧊', title: 'Eisblock-Memory', kind: 'T', desc: 'Finde alle 8 Farbpaare unter den Eisblöcken – so schnell wie möglich! Bestzeit zählt.', run(c) {
    c.cam(0, 11, 8, 0, 0, 0); c.ground(20, 20); const cols = shuffle([0xe63946, 0xffd166, 0x2a9d8f, 0x4361ee, 0xb565d9, 0xff8c00, 0x2ee6a6, 0xff69b4].flatMap(x => [x, x])), cubes = []; let open = [], found = 0;
    cols.forEach((col, i) => { const m = c.box(1.8, 1.2, 1.8, 0x7a8aa6, (i % 4 - 1.5) * 2.4, .6, (Math.floor(i / 4) - 1.5) * 2.4); m.userData = { col, i, up: false }; cubes.push(m); }); c.info = '0/8';
    c.down(() => { const m = c.pick(cubes); if (!m || m.userData.up || open.length === 2) return; m.userData.up = true; m.material.color.set(m.userData.col); m.position.y = .9; open.push(m); sfx('ok');
      if (open.length === 2) { const [a, b] = open; if (a.userData.col === b.userData.col) { found++; c.info = found + '/8'; open = []; sfx('combo'); if (found === 8) c.win(); } else { c.penalty(300); setTimeout(() => { [a, b].forEach(x => { x.userData.up = false; x.material.color.set(0x7a8aa6); x.position.y = .6; }); open = []; }, 650); } } });
  } },
  14: { icon: '🕯️', title: 'Kerzen-Löscher', kind: 'H', limit: 45, desc: 'Die Kerzen entzünden sich – klicke brennende Kerzen aus, bevor sie abbrennen! Verpasste kosten 5 Punkte. 45 Sekunden.', run(c) {
    c.cam(0, 6, 9, 0, 1.5, 0); c.box(16, .4, 7, 0x6b4423, 0, -.2, 0); const ca = []; for (let i = 0; i < 8; i++) { const g = c.grp((i % 4 - 1.5) * 3.4, (Math.floor(i / 4) - .5) * 3.2); c.sub(g, c.M(new THREE.CylinderGeometry(.4, .4, 2.2, 14), pick([0xffffff, 0xe63946, 0x2a9d8f, 0x4361ee])), 0, 1.1, 0); const fl = c.sub(g, c.M(new THREE.ConeGeometry(.28, .8, 10), 0xffd166), 0, 2.7, 0); fl.material.emissive.set(0xffaa00); fl.visible = false; g.userData = { fl, lit: false, at: 0 }; ca.push(g); }
    let acc = 0; c.down(() => { const g = c.pick(ca); if (g && g.userData.lit) { g.userData.lit = false; g.userData.fl.visible = false; c.score(10); sfx('combo'); } });
    c.up(dt => { acc += dt; if (acc > Math.max(.45, 1.1 - c.t * .014)) { acc = 0; const g = pick(ca); if (!g.userData.lit) { g.userData.lit = true; g.userData.at = c.t; g.userData.fl.visible = true; } }
      ca.forEach(g => { if (g.userData.lit) { g.userData.fl.scale.setScalar(1 + Math.sin(c.t * 20) * .15); if (c.t - g.userData.at > Math.max(1.1, 2.2 - c.t * .02)) { g.userData.lit = false; g.userData.fl.visible = false; c.score(-5); c.flash(); } } }); });
  } },
  15: { icon: '🧊', title: 'Eiszapfen-Ausweichen', kind: 'H', desc: 'Eiszapfen stürzen herab – rote Ringe zeigen, wo sie landen! Weiche mit der Maus/den Pfeiltasten aus. Je länger du überlebst, desto mehr Punkte.', run(c) {
    c.cam(0, 15, 9, 0, 0, 0); c.ground(24, 20); const me = c.cone(.55, 1.4, 0x2a9d8f, 0, .7, 0), ic = []; let acc = 0;
    c.up(dt => {
      c.steer(me.position, 8, dt, 10, 8); c.setScore(Math.floor(c.t * 10)); acc += dt; if (acc > Math.max(.28, 1 - c.t * .014)) { acc = 0; const x = rnd(200) / 10 - 10, z = rnd(150) / 10 - 7.5; const mk = c.tor(.9, .08, 0xe63946, x, .05, z); mk.rotation.x = Math.PI / 2; const ci = c.sph(.55, 0xff7a1a, x, 16, z); ci.rotation.x = Math.PI; ic.push({ ci, mk, x, z, t: 0 }); }
      for (let i = ic.length - 1; i >= 0; i--) { const q = ic[i]; q.t += dt; if (q.t > 1) { q.ci.position.y -= 34 * dt; if (q.ci.position.y < 1.1 && Math.hypot(q.x - me.position.x, q.z - me.position.z) < 1) { c.flash(); return c.end(c.points); } if (q.ci.position.y < -1) { c.rm(q.ci); c.rm(q.mk); ic.splice(i, 1); } } else q.mk.scale.setScalar(.6 + q.t * .4); }
    });
  } },
  16: { icon: '🔢', title: 'Zahlen-Jagd 3D', kind: 'T', desc: 'Klicke die Kugeln mit den Zahlen 1 bis 12 der Reihe nach an. Falsche Kugel = +1 Sekunde. Bestzeit zählt!', run(c) {
    c.cam(0, 13, 7, 0, 0, 0); c.ground(26, 18); const pos = []; while (pos.length < 12) { const p = [rnd(220) / 10 - 11, rnd(130) / 10 - 6.5]; if (pos.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > 2.6)) pos.push(p); }
    const ball = shuffle([...Array(12)].map((_, i) => i + 1)).map((n, i) => { const m = c.sph(1, [0xe63946, 0x2a9d8f, 0x4361ee, 0xffd166][n % 4], pos[i][0], 1, pos[i][1]); m.userData.n = n; const l = c.label(String(n), 1.8); l.position.set(0, 0, 0); m.add(l); return m; }); let nx = 1; c.info = 'Suche 1';
    c.down(() => { const m = c.pick(ball); if (!m) return; if (m.userData.n === nx) { c.rm(m); sfx('ok'); nx++; c.info = 'Suche ' + nx; if (nx > 12) c.win(); } else c.penalty(1000); });
  } },
  17: { icon: '💡', title: 'Lichterkette 3D', kind: 'T', desc: 'Schalte alle Lichter aus! Ein Klick schaltet die Kugel und ihre Nachbarn. 3 Rätsel hintereinander. Bestzeit zählt!', run(c) {
    c.cam(0, 9, 7, 0, 0, 0); c.ground(20, 16); const sizes = [3, 3, 4]; let lv = -1, bulbs = [], g = [], n = 3; c.info = 'Rätsel 1/3';
    const tog = i => { const x = i % n, y = Math.floor(i / n);[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const a = x + dx, b = y + dy; if (a >= 0 && a < n && b >= 0 && b < n) g[b * n + a] ^= 1; }); };
    const paint = () => bulbs.forEach((b, i) => { b.material.color.set(g[i] ? 0xffd166 : 0x2b3a55); b.material.emissive.set(g[i] ? 0xaa8800 : 0); });
    const next = () => { bulbs.forEach(b => c.rm(b)); lv++; if (lv >= 3) return c.win(); n = sizes[lv]; c.info = `Rätsel ${lv + 1}/3`; g = Array(n * n).fill(0); do { for (let k = 0; k < 4 + lv * 2; k++) tog(rnd(n * n)); } while (g.every(v => !v)); bulbs = g.map((_, i) => c.sph(.8, 0x2b3a55, (i % n - (n - 1) / 2) * 2.2, .9, (Math.floor(i / n) - (n - 1) / 2) * 2.2)); paint(); };
    c.down(() => { const b = c.pick(bulbs); if (!b) return; tog(bulbs.indexOf(b)); sfx('ok'); paint(); if (g.every(v => !v)) { sfx('combo'); next(); } }); next();
  } },
  18: { icon: '🚦', title: 'Reaktions-Ampel', kind: 'T', noClock: true, desc: '5 Runden: Klicke so schnell du kannst, sobald die Ampel GRÜN wird. Zu früh = +0,5 Sekunden Strafe. Deine Gesamtreaktionszeit zählt (weniger ist besser)!', run(c) {
    c.cam(0, 3.5, 11, 0, 3.5, 0); c.ground(20, 20); c.box(1.6, 5, 1.6, 0x222222, 0, 4.5, 0); c.box(.3, 4, .3, 0x444444, 0, 2, 0); const lamps = [0, 1, 2].map(i => c.sph(.55, 0x333333, 0, 5.8 - i * 1.4, .9));
    let round = 0, ready = false, tg = 0, tmo, sum = 0, waiting = false; c.info = 'Runde 1/5 – Summe 0 ms';
    const setL = k => lamps.forEach((l, i) => { const on = i === k; l.material.color.set(on ? [0xff3030, 0xffd166, 0x30ff60][i] : 0x333333); l.material.emissive.set(on ? [0xaa0000, 0xaa8800, 0x00aa30][i] : 0); });
    const start = () => { ready = false; waiting = true; setL(0); tmo = setTimeout(() => { if (c.over) return; setL(2); ready = true; waiting = false; tg = now(); }, 1200 + rnd(2600)); };
    c.down(() => {
      if (waiting) { clearTimeout(tmo); c.penalty(500); c.flash(); setL(1); waiting = false; setTimeout(() => { if (!c.over) start(); }, 700); return; }
      if (ready) { ready = false; const ms = now() - tg; sum += ms; c.toast(Math.round(ms) + ' ms'); sfx('combo'); round++; c.info = `Runde ${Math.min(5, round + 1)}/5 – Summe ${Math.round(sum + c.pen)} ms`; if (round >= 5) return c.winMs(sum + c.pen); setL(1); setTimeout(() => { if (!c.over) start(); }, 900); }
    });
    c.onStart(start);
  } },
  19: { icon: '🧺', title: 'Schneeflocken-Korb', kind: 'H', limit: 45, desc: 'Bewege den Korb (Maus/Finger folgt oder Pfeiltasten) und fange Flocken ❄️ (+5) und goldene Sterne (+20). Kohle ⚫ nicht fangen (−10)! 45 Sekunden.', run(c) {
    c.cam(0, 11, 8, 0, 0, 0); c.ground(24, 18); const me = c.box(2.2, .9, 2.2, 0x6b4423, 0, .45, 3), items = []; let acc = 0;
    c.up(dt => {
      c.steer(me.position, 11, dt, 10, 7); acc += dt; if (acc > Math.max(.22, .5 - c.t * .005)) { acc = 0; const k = Math.random() < .2 ? 'coal' : Math.random() < .12 ? 'star' : 'flake', m = c.sph(.4, k === 'coal' ? 0x222222 : k === 'star' ? 0xffd166 : 0xffffff, rnd(200) / 10 - 10, 12, rnd(130) / 10 - 6.5); if (k === 'star') m.material.emissive.set(0xaa8800); m.userData = { k, v: 5 + Math.random() * 3 + c.t * .06 }; items.push(m); }
      for (let i = items.length - 1; i >= 0; i--) { const m = items[i]; m.position.y -= m.userData.v * dt; if (m.position.y < 1.2 && Math.hypot(m.position.x - me.position.x, m.position.z - me.position.z) < 1.5) { m.userData.k === 'coal' ? (c.score(-10), c.flash()) : c.score(m.userData.k === 'star' ? 20 : 5); c.rm(m); items.splice(i, 1); } else if (m.position.y < -1) { c.rm(m); items.splice(i, 1); } }
    });
  } },
  20: { icon: '🥌', title: 'Eis-Curling', kind: 'H', desc: 'Zielen mit der Maus (links/rechts), Taste gedrückt halten lädt die Kraft auf, loslassen schiebt den Stein. 6 Steine – ins Zentrum des Hauses (max. 100)!', run(c) {
    c.cam(0, 5, 11, 0, 0, -10); c.ground(10, 60, 0, -12, 0xcfe8ff); const tz = -22; [[4, 0x4361ee], [2.7, 0xffffff], [1.4, 0xe63946], [.5, 0xffffff]].forEach(([r, col], i) => c.cyl(r, .05, col, 0, .03 + i * .01, tz));
    let left = 6, stone = null, v = 0, charging = false, power = 0, ch0 = 0, busy = false, aim = 0; const stones = []; c.info = 'Steine: 6';
    const mk = () => { stone = c.cyl(.7, .5, left % 2 ? 0xe63946 : 0xffd166, 0, .3, 6); stones.push(stone); v = 0; busy = false; };
    mk(); c.down(() => { if (busy || !stone) return; charging = true; ch0 = c.t; }); c.release(() => { if (!charging) return; charging = false; busy = true; v = 6 + power * 10.5; left--; c.info = 'Steine: ' + left; sfx('ok'); });
    c.up(dt => {
      if (!stone) return; if (!busy) { aim = clamp(c.ptr.nx * 2.5, -2.5, 2.5); stone.position.x += (aim - stone.position.x) * Math.min(1, dt * 10); if (charging) { power = (Math.sin((c.t - ch0) * 3 - Math.PI / 2) + 1) / 2; c.info = 'Kraft: ' + Math.round(power * 100) + '%'; } return; }
      stone.position.z -= v * dt; v = Math.max(0, v - 2.6 * dt); c.cam(0, 5, stone.position.z + 11, 0, 0, stone.position.z - 10);
      if (v <= 0 || stone.position.z < tz - 12) { const d = Math.hypot(stone.position.x, stone.position.z - tz); const pts = d < .6 ? 100 : d < 1.4 ? 60 : d < 2.7 ? 30 : d < 4 ? 10 : 0; c.score(pts); c.toast(pts ? '+' + pts : 'Daneben'); const s = stone; stone = null; setTimeout(() => { if (c.over) return; if (left === 0) return c.end(); c.cam(0, 5, 11, 0, 0, -10); mk(); c.info = 'Steine: ' + left; }, 1100); }
    });
  } },
  21: { icon: '🧝', title: 'Wichtel-Klopfen 3D', kind: 'H', limit: 40, desc: 'Wichtel poppen aus den Löchern – klicke sie an (+10)! Aber NICHT den Grinch (−10). 40 Sekunden.', run(c) {
    c.cam(0, 8, 8, 0, 0, 0); c.box(13, .5, 10, 0x6b4423, 0, -.25, 0); const holes = []; for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * 3.6, z = (Math.floor(i / 3) - 1) * 3; const h = c.cyl(1.1, .1, 0x111111, x, .03, z); const g = c.grp(x, z); g.userData = { up: 0, kind: 'elf', until: 0, h }; const head = c.sub(g, c.M(new THREE.SphereGeometry(.7, 14, 10), 0x8b5a2b), 0, 0, 0); const hat = c.sub(g, c.M(new THREE.ConeGeometry(.6, 1.1, 10), 0x5b3a1e), 0, .9, 0); g.userData.head = head; g.userData.hat = hat; g.position.y = -1.5; holes.push(g); }
    let acc = 0; c.down(() => { const g = c.pick(holes); if (!g || g.userData.up <= 0) return; if (g.userData.kind === 'elf') { c.score(10); sfx('combo'); } else { c.score(-10); c.flash(); } g.userData.up = 0; });
    c.up(dt => { acc += dt; if (acc > Math.max(.4, .9 - c.t * .012)) { acc = 0; const g = pick(holes); if (g.userData.up <= 0) { const grinch = Math.random() < .22; g.userData.kind = grinch ? 'grinch' : 'elf'; g.userData.head.material.color.set(grinch ? 0xc1121f : 0x8b5a2b); g.userData.hat.material.color.set(grinch ? 0x222222 : 0x5b3a1e); g.userData.up = Math.max(.7, 1.5 - c.t * .015); } }
      holes.forEach(g => { g.userData.up -= dt; const tgt = g.userData.up > 0 ? 1 : -1.5; g.position.y += (tgt - g.position.y) * Math.min(1, dt * 14); }); });
  } },
  22: { icon: '🦌', title: 'Rentier-Weitsprung', kind: 'H', desc: '3 Sprünge: Taste/Maus gedrückt halten lädt Kraft, die Mausposition (oben/unten) bestimmt den Winkel. Loslassen springt! Je weiter, desto mehr Punkte.', run(c) {
    c.ground(20, 400, 0, -150); for (let i = 1; i <= 8; i++) { c.box(8, .05, .15, 0xffd166, 0, .03, -i * 10); const l = c.label(i * 10 + 'm', 2); l.position.set(-5, 1.5, -i * 10); scene3(c, l); }
    const me = c.sph(.7, 0x8b5a2b, 0, .7, 0); c.cone(.2, .5, 0xe63946, 0, 1.5, 0); let left = 3, flying = false, charging = false, p0 = 0, power = 0, v = new THREE.Vector3(), total = 0; c.info = 'Sprung 1/3'; c.cam(0, 4, 9, 0, 1.5, -6);
    c.down(() => { if (flying) return; charging = true; p0 = c.t; }); c.release(() => { if (!charging) return; charging = false; const ang = (20 + clamp((c.ptr.ny + 1) / 2, 0, 1) * 50) * Math.PI / 180, sp = 9 + power * 13; v.set(0, Math.sin(ang) * sp, -Math.cos(ang) * sp); flying = true; sfx('ok'); });
    c.up(dt => {
      if (!flying) { if (charging) { power = (Math.sin((c.t - p0) * 3 - Math.PI / 2) + 1) / 2; c.info = `Kraft ${Math.round(power * 100)}% · Winkel ${Math.round(20 + clamp((c.ptr.ny + 1) / 2, 0, 1) * 50)}°`; } return; }
      v.y -= 9.8 * dt; me.position.addScaledVector(v, dt); c.cam(0, me.position.y + 4, me.position.z + 9, 0, 1.5, me.position.z - 6);
      if (me.position.y <= .7) { flying = false; const d = -me.position.z; total += Math.round(d * 3); c.score(Math.round(d * 3)); c.toast(d.toFixed(1) + ' m'); left--; setTimeout(() => { if (c.over) return; if (left === 0) return c.end(); me.position.set(0, .7, 0); v.set(0, 0, 0); c.cam(0, 4, 9, 0, 1.5, -6); c.info = `Sprung ${4 - left}/3`; }, 1400); }
    });
  } },
  23: { icon: '🎾', title: 'Schnee-Squash', kind: 'H', desc: 'Schlage den Schneeball mit dem Schläger gegen die Wand! Der Schläger folgt Maus/Finger. Jeder Treffer +10, der Ball wird schneller. 3 Bälle.', run(c) {
    c.cam(0, 3.5, 10, 0, 3, -6); const RW = 4.5, RH = 6, RZ = 16; c.box(RW * 2, .2, RZ, 0x56657f, 0, -.1, -RZ / 2 + 1); c.box(.2, RH, RZ, 0x33415c, -RW, RH / 2, -RZ / 2 + 1); c.box(.2, RH, RZ, 0x33415c, RW, RH / 2, -RZ / 2 + 1); c.box(RW * 2, .2, RZ, 0x33415c, 0, RH, -RZ / 2 + 1); const wall = c.box(RW * 2, RH, .2, 0x4361ee, 0, RH / 2, -RZ + 1);
    const pad = c.box(2.2, 2.2, .15, 0xffd166, 0, 3, 0); pad.material.transparent = true; pad.material.opacity = .65; const ball = c.sph(.4, 0xffffff, 0, 3, -6); let v = new THREE.Vector3((Math.random() - .5) * 4, (Math.random() - .5) * 3, -9), balls = 3, hits = 0; c.info = 'Bälle: 3';
    c.up(dt => {
      const tx = c.ptr.active ? c.ptr.nx * 3.6 : pad.position.x + ((c.keys.arrowright ? 1 : 0) - (c.keys.arrowleft ? 1 : 0)) * 3, ty = c.ptr.active ? 3 + c.ptr.ny * 2.6 : pad.position.y + ((c.keys.arrowup ? 1 : 0) - (c.keys.arrowdown ? 1 : 0)) * 3; pad.position.x += (clamp(tx, -RW + 1.1, RW - 1.1) - pad.position.x) * Math.min(1, dt * 14); pad.position.y += (clamp(ty, 1.1, RH - 1.1) - pad.position.y) * Math.min(1, dt * 14);
      ball.position.addScaledVector(v, dt); if (ball.position.x < -RW + .4 || ball.position.x > RW - .4) { v.x *= -1; ball.position.x = clamp(ball.position.x, -RW + .4, RW - .4); } if (ball.position.y < .4 || ball.position.y > RH - .4) { v.y *= -1; ball.position.y = clamp(ball.position.y, .4, RH - .4); }
      if (ball.position.z < -RZ + 1.4) { v.z = Math.abs(v.z); } if (ball.position.z > -.1 && v.z > 0) { if (Math.abs(ball.position.x - pad.position.x) < 1.5 && Math.abs(ball.position.y - pad.position.y) < 1.5) { v.z = -Math.abs(v.z) * 1.05; v.x += (ball.position.x - pad.position.x) * 3; v.y += (ball.position.y - pad.position.y) * 3; hits++; c.score(10); sfx('combo'); } else if (ball.position.z > 1.5) { balls--; c.flash(); c.info = 'Bälle: ' + balls; if (balls <= 0) return c.end(); ball.position.set(0, 3, -6); v.set((Math.random() - .5) * 4, (Math.random() - .5) * 3, -9 - hits * .1); } }
    });
  } },
  24: { icon: '🎅', title: 'FINALE: Geschenke-Sturm 3D', kind: 'H', limit: 90, desc: 'Heiligabend! Sammle Geschenke (+15), Sterne (+40), aber weiche den Eiszapfen aus (−25)! Doppelte Spannung, 90 Sekunden.', run(c) {
    c.cam(0, 15, 9, 0, 0, 0); c.ground(26, 22); const me = c.box(1.2, .6, 2, 0xe63946, 0, .3, 0); const gifts = [], ic = []; let acc = 0, ia = 0, inv = 0;
    c.up(dt => {
      c.steer(me.position, 10, dt, 11, 8); inv -= dt; acc += dt; if (acc > .7 && gifts.length < 8) { acc = 0; const star = Math.random() < .15, g = star ? c.sph(.55, 0xffd166, rnd(20) - 10, .6, rnd(15) - 7.5) : c.gift(rnd(20) - 10, rnd(15) - 7.5, pick([0xffd166, 0x4895ef, 0x2a9d8f, 0xb565d9])); if (star) g.material.emissive.set(0xaa8800); g.userData.star = star; gifts.push(g); }
      for (let i = gifts.length - 1; i >= 0; i--) if (Math.hypot(gifts[i].position.x - me.position.x, gifts[i].position.z - me.position.z) < 1.4) { c.score(gifts[i].userData.star ? 40 : 15); c.rm(gifts[i]); gifts.splice(i, 1); }
      ia += dt; if (ia > Math.max(.4, 1.1 - c.t * .01)) { ia = 0; const x = rnd(200) / 10 - 10, z = rnd(150) / 10 - 7.5, mk = c.tor(.9, .08, 0xe63946, x, .05, z); mk.rotation.x = Math.PI / 2; const ci = c.sph(.55, 0xff7a1a, x, 16, z); ci.rotation.x = Math.PI; ic.push({ ci, mk, x, z, t: 0 }); }
      for (let i = ic.length - 1; i >= 0; i--) { const q = ic[i]; q.t += dt; if (q.t > 1) { q.ci.position.y -= 34 * dt; if (q.ci.position.y < 1.1 && inv <= 0 && Math.hypot(q.x - me.position.x, q.z - me.position.z) < 1) { inv = 1; c.score(-25); c.flash(); } if (q.ci.position.y < -1) { c.rm(q.ci); c.rm(q.mk); ic.splice(i, 1); } } else q.mk.scale.setScalar(.6 + q.t * .4); }
    });
  } },
};

// Hilfsfunktionen (kleine Helfer, die oben nicht direkt im ctx liegen)
function scene3(c, obj) { c.scene.add(obj); }
function camera3(c, x, y, z, tx, ty, tz, dt) { const cam = c.camera.position; cam.x += (x - cam.x) * Math.min(1, dt * 3); cam.y += (y - cam.y) * Math.min(1, dt * 3); cam.z += (z - cam.z) * Math.min(1, dt * 3); c.camera.lookAt(tx, ty, tz); }

// ====== Neue Mechaniken ======
GAMES[14] = { run(c) {
  c.cam(0, 9, 12, 0, 0, -6); c.ground(26, 60, 0, -18, 0x1b2a45); const me = c.cone(.8, 2, 0x4895ef, 0, .8, 6); me.rotation.x = -Math.PI / 2; const bl = [], en = []; let fire = 0, acc = 0, lives = 3; c.info = '❤️❤️❤️';
  for (let i = 0; i < 40; i++) c.sph(.06, 0xffffff, rnd(40) - 20, rnd(6), -rnd(60));
  c.up(dt => {
    const tx = c.ptr.active ? c.ptr.nx * 9 : me.position.x + ((c.keys.arrowright ? 1 : 0) - (c.keys.arrowleft ? 1 : 0)) * 9 * dt * 3; me.position.x += (clamp(tx, -9, 9) - me.position.x) * Math.min(1, dt * 9);
    fire += dt; if (fire > .22) { fire = 0; const b = c.sph(.22, 0xffd166, me.position.x, .8, 5); b.material.emissive.set(0xaa8800); bl.push(b); }
    acc += dt; if (acc > Math.max(.4, 1.1 - c.t * .015)) { acc = 0; const e = c.box(1.4, 1, 1.4, pick([0xe63946, 0xb565d9, 0x2a9d8f]), rnd(18) - 9, .8, -34); e.userData = { ph: Math.random() * 6, sp: 6 + c.t * .1, x0: e.position.x }; en.push(e); }
    bl.forEach(b => b.position.z -= 30 * dt); for (let i = bl.length - 1; i >= 0; i--) if (bl[i].position.z < -40) { c.rm(bl[i]); bl.splice(i, 1); }
    for (let i = en.length - 1; i >= 0; i--) { const e = en[i]; e.position.z += e.userData.sp * dt; e.position.x = e.userData.x0 + Math.sin(c.t * 2 + e.userData.ph) * 2; e.rotation.y += dt * 2;
      const hit = bl.findIndex(b => Math.abs(b.position.x - e.position.x) < 1 && Math.abs(b.position.z - e.position.z) < 1); if (hit >= 0) { c.rm(bl[hit]); bl.splice(hit, 1); c.boom(e.position.x, e.position.y, e.position.z, 0xff9933, 2.4); c.rm(e); en.splice(i, 1); c.score(10); continue; }
      if (e.position.z > 5 && Math.abs(e.position.x - me.position.x) < 1.4) { c.rm(e); en.splice(i, 1); lives--; c.flash(); sfx('bad'); c.info = '❤️'.repeat(Math.max(0, lives)); if (lives <= 0) return c.end(); continue; } if (e.position.z > 9) { c.rm(e); en.splice(i, 1); } }
  });
} };
GAMES[19] = { run(c) {
  c.cam(0, 5, 14, 0, 5, 0); c.ground(60, 20, 0, 0, 0x2b4a3a); const me = c.sph(.5, 0xffd166, -2, 5, 0); me.material.emissive.set(0x886600); const pipes = []; let vy = 0, acc = 0, passed = 0, sp = 6;
  const flap = () => { vy = 7.5; sfx('ok'); }; c.down(flap);
  c.up(dt => {
    sp = 6 + passed * .15; vy -= 20 * dt; me.position.y += vy * dt; me.rotation.z = vy * .06; if (me.position.y < .5 || me.position.y > 11) { c.flash(); return c.end(passed * 10); }
    acc += dt * sp; if (acc > 9) { acc = 0; const gc = 3 + rnd(40) / 10, gh = 3.6 - Math.min(1, passed * .03), top = c.box(1.6, 14, 1.6, 0x2a9d8f, 16, gc + gh / 2 + 7, 0), bot = c.box(1.6, 14, 1.6, 0x2a9d8f, 16, gc - gh / 2 - 7, 0); pipes.push({ top, bot, gc, gh, j: false }); }
    for (let i = pipes.length - 1; i >= 0; i--) { const q = pipes[i]; q.top.position.x -= sp * dt; q.bot.position.x -= sp * dt; const px = q.top.position.x;
      if (Math.abs(px - me.position.x) < 1.1 && (me.position.y > q.gc + q.gh / 2 - .45 || me.position.y < q.gc - q.gh / 2 + .45)) { c.flash(); return c.end(passed * 10); }
      if (!q.j && px < me.position.x - 1.1) { q.j = true; passed++; c.score(10); c.info = passed + ' Röhren'; }
      if (px < -18) { c.rm(q.top); c.rm(q.bot); pipes.splice(i, 1); } }
  });
} };
// ====== Shooter ======
GAMES[2] = { kind: 'H', cross: true, run(c) {
  c.cam(0, 2.4, 9, 0, 1.6, -10); c.ground(70, 100, 0, -35, 0x26331f); for (let i = 0; i < 14; i++) c.tree((rnd(2) ? 1 : -1) * (9 + rnd(8)), -rnd(60), 1 + Math.random());
  const zs = []; let hp = 100, acc = 0; c.info = '❤️ 100';
  const spawn = () => { const z = c.humanoid(pick([0x4a6b3a, 0x6b3a3a, 0x3a4a6b]), 0x7fae6a); z.position.set(rnd(160) / 10 - 8, 0, -34); z.userData.hp = 2; z.userData.sp = 2.2 + c.t * .035 + Math.random() * .9; z.userData.ph = Math.random() * 6; zs.push(z); };
  c.down(() => { const mz = c.glow(0, 1.2, 7.5, 0xffe08a, 2.5); setTimeout(() => c.rm(mz), 60); sfx('ok'); const h = c.pickHit(zs); if (!h) return; const z = h.root, head = h.obj === z.userData.head; z.userData.hp -= head ? 2 : 1; c.burst(h.point.x, h.point.y, h.point.z, 0xb30000, 8, 4);
    if (z.userData.hp <= 0) { c.score(head ? 25 : 10); if (head) c.toast('HEADSHOT!'); c.boom(z.position.x, 1.4, z.position.z, 0x8b0000, 1.6); c.rm(z); zs.splice(zs.indexOf(z), 1); } });
  c.up(dt => { acc += dt; if (acc > Math.max(.45, 1.5 - c.t * .018)) { acc = 0; spawn(); }
    for (let i = zs.length - 1; i >= 0; i--) { const z = zs[i], u = z.userData; z.position.z += u.sp * dt; z.position.x += Math.sin(c.t * 1.5 + u.ph) * dt * .8; u.legs[0].rotation.x = Math.sin(c.t * 7 + u.ph) * .6; u.legs[1].rotation.x = -Math.sin(c.t * 7 + u.ph) * .6;
      if (z.position.z > 6) { c.rm(z); zs.splice(i, 1); hp -= 20; c.flash(); c.shake(.25); sfx('bad'); c.info = '❤️ ' + Math.max(0, hp); if (hp <= 0) return c.end(); } } });
} };
GAMES[8] = { kind: 'H', cross: true, limit: 45, run(c) {
  c.cam(0, 2, 12, 0, 2.2, -60); c.camera.fov = 24; c.camera.updateProjectionMatrix(); c.ground(140, 220, 0, -60, 0x39495f); for (let i = 0; i < 10; i++) c.tree((rnd(2) ? 1 : -1) * (8 + rnd(20)), -30 - rnd(60), 1.4);
  const ts = []; let ammo = 5, reload = 0; c.info = 'Munition 5';
  const spawn = () => { const t = c.humanoid(0x9c2b2b, 0xe0b090); const dir = rnd(2) ? 1 : -1; t.position.set(-dir * 26, 0, -40 - rnd(25)); t.userData.v = dir * (3 + Math.random() * 3 + c.t * .03); t.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; ts.push(t); };
  for (let i = 0; i < 3; i++) spawn();
  c.down(() => { if (reload > 0) return; ammo--; sfx('ok'); c.shake(.04); if (ammo <= 0) { reload = 1.1; c.info = 'Nachladen…'; } else c.info = 'Munition ' + ammo; const h = c.pickHit(ts); if (!h) return; const t = h.root, head = h.obj === t.userData.head; c.score(head ? 50 : 20); c.toast(head ? 'HEADSHOT +50' : '+20'); c.boom(h.point.x, h.point.y, h.point.z, 0xb30000, 1.2); c.rm(t); ts.splice(ts.indexOf(t), 1); spawn(); });
  c.up(dt => { if (reload > 0) { reload -= dt; if (reload <= 0) { ammo = 5; c.info = 'Munition 5'; } } ts.forEach(t => { t.position.x += t.userData.v * dt; t.userData.legs[0].rotation.x = Math.sin(c.t * 8) * .5; t.userData.legs[1].rotation.x = -Math.sin(c.t * 8) * .5; if (Math.abs(t.position.x) > 30) t.userData.v *= -1, t.rotation.y += Math.PI; }); });
} };
GAMES[11] = { kind: 'H', cross: true, limit: 45, run(c) {
  c.cam(0, 2.5, 9, 0, 6, -20); c.ground(100, 120, 0, -40, 0x34503a); for (let i = 0; i < 8; i++) c.tree((rnd(2) ? 1 : -1) * (6 + rnd(14)), -10 - rnd(40), 1.3);
  const ds = []; let ammo = 6, reload = 0; c.info = 'Munition 6';
  const spawn = () => { const g = c.grp(0, 0), body = c.sub(g, c.M(new THREE.SphereGeometry(.7, 14, 10), 0x2f3b52), 0, 0, 0); body.scale.y = .45; [-1, 1].forEach(x => { const r = c.sub(g, c.M(new THREE.CylinderGeometry(.55, .55, .06, 14), 0xaaccff), x * .9, .25, 0); }); const e = c.sub(g, c.M(new THREE.SphereGeometry(.18, 8, 8), 0xff3b3b), 0, 0, .55); e.material.emissive.set(0xff0000); const dir = rnd(2) ? 1 : -1; g.position.set(-dir * 22, 4 + rnd(80) / 10, -18 - rnd(25)); g.userData = { v: dir * (6 + Math.random() * 6 + c.t * .08), ph: Math.random() * 6, y0: g.position.y }; ds.push(g); };
  let acc = 0; c.down(() => { if (reload > 0) return; ammo--; sfx('ok'); c.shake(.04); if (ammo <= 0) { reload = 1; c.info = 'Nachladen…'; } else c.info = 'Munition ' + ammo; const h = c.pickHit(ds); if (!h) return; c.score(10 + Math.round(-h.root.position.z / 4)); c.boom(h.root.position.x, h.root.position.y, h.root.position.z, 0xffaa33, 2.2); c.rm(h.root); ds.splice(ds.indexOf(h.root), 1); });
  c.up(dt => { if (reload > 0) { reload -= dt; if (reload <= 0) { ammo = 6; c.info = 'Munition 6'; } } acc += dt; if (acc > Math.max(.5, 1.2 - c.t * .012)) { acc = 0; spawn(); }
    for (let i = ds.length - 1; i >= 0; i--) { const d = ds[i]; d.position.x += d.userData.v * dt; d.position.y = d.userData.y0 + Math.sin(c.t * 3 + d.userData.ph) * .8; d.rotation.z = Math.sin(c.t * 3 + d.userData.ph) * .15; if (Math.abs(d.position.x) > 26) { c.rm(d); ds.splice(i, 1); } } });
} };
GAMES[12] = { kind: 'H', run(c) {
  c.cam(0, 24, 9, 0, 0, 0); c.ground(34, 26, 0, 0, 0x3a4a3a); [[-16, 0, .6, 12], [16, 0, .6, 12]].forEach(([x, z, w, d]) => c.box(w, 2, 26, 0x555e70, x, 1, z)); c.box(34, 2, .6, 0x555e70, 0, 1, -13); c.box(34, 2, .6, 0x555e70, 0, 1, 13);
  const tank = (col) => { const g = c.grp(0, 0); c.sub(g, c.M(new THREE.BoxGeometry(1.8, .7, 2.6), col), 0, .55, 0); const tu = c.sub(g, c.M(new THREE.BoxGeometry(1.1, .5, 1.2), col), 0, 1.1, 0); const br = c.sub(tu, c.M(new THREE.CylinderGeometry(.14, .14, 1.8, 10), 0x222831), 0, 0, -1); br.rotation.x = Math.PI / 2; return { g, tu }; };
  const P = tank(0x4361ee), me = P.g, en = [], bl = []; let hp = 5, fire = 0, acc = 0; c.info = '❤️❤️❤️❤️❤️'; me.position.set(0, 0, 4); c.cross;
  const shoot = (from, dir, mine) => { const b = c.sph(.25, mine ? 0xffd166 : 0xff4d4d, from.x, 1.1, from.z); b.material.emissive.set(mine ? 0xaa8800 : 0xaa0000); b.userData = { v: dir.multiplyScalar(mine ? 26 : 12), mine, life: 2 }; bl.push(b); };
  c.up(dt => {
    const [dx, dz] = c.steer(me.position, 8, dt, 15, 11); if (dx || dz) me.rotation.y = Math.atan2(dx, dz) + Math.PI; fire += dt; acc += dt;
    let near = null, nd = 1e9; en.forEach(e => { const d = Math.hypot(e.g.position.x - me.position.x, e.g.position.z - me.position.z); if (d < nd) { nd = d; near = e; } });
    if (near) { const ang = Math.atan2(near.g.position.x - me.position.x, near.g.position.z - me.position.z); P.tu.rotation.y = ang + Math.PI - me.rotation.y; if (fire > .45) { fire = 0; shoot(me.position, new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)), true); sfx('ok'); } }
    if (acc > Math.max(1.2, 3.2 - c.t * .03) && en.length < 6) { acc = 0; const t = tank(0xe63946); const a = Math.random() * 6.28; t.g.position.set(Math.cos(a) * 15, 0, Math.sin(a) * 10); t.g.userData = { cd: 1 + Math.random() * 2, hp: 2 }; en.push(t); }
    en.forEach(e => { const vx = me.position.x - e.g.position.x, vz = me.position.z - e.g.position.z, d = Math.hypot(vx, vz) || 1; if (d > 7) { e.g.position.x += vx / d * 2.2 * dt; e.g.position.z += vz / d * 2.2 * dt; } e.g.rotation.y = Math.atan2(vx, vz) + Math.PI; e.g.userData.cd -= dt; if (e.g.userData.cd <= 0) { e.g.userData.cd = 2.2; shoot(e.g.position, new THREE.Vector3(vx / d, 0, vz / d), false); } });
    for (let i = bl.length - 1; i >= 0; i--) { const b = bl[i]; b.position.addScaledVector(b.userData.v, dt); b.userData.life -= dt; let kill = b.userData.life <= 0 || Math.abs(b.position.x) > 17 || Math.abs(b.position.z) > 13;
      if (!kill && b.userData.mine) { const j = en.findIndex(e => Math.hypot(e.g.position.x - b.position.x, e.g.position.z - b.position.z) < 1.4); if (j >= 0) { en[j].g.userData.hp--; kill = true; c.burst(b.position.x, 1, b.position.z, 0xffaa33, 6, 4); if (en[j].g.userData.hp <= 0) { c.boom(en[j].g.position.x, 1, en[j].g.position.z, 0xff7a1a, 3); c.rm(en[j].g); en.splice(j, 1); c.score(20); } } }
      else if (!kill && Math.hypot(me.position.x - b.position.x, me.position.z - b.position.z) < 1.2) { kill = true; hp--; c.flash(); c.boom(me.position.x, 1, me.position.z, 0xff4d4d, 2); c.info = '❤️'.repeat(Math.max(0, hp)); if (hp <= 0) return c.end(); }
      if (kill) { c.rm(b); bl.splice(i, 1); } }
  });
} };
GAMES[23] = { kind: 'H', limit: 90, run(c) {
  c.cam(0, 26, 3, 0, 0, 0); c.ground(40, 30, 0, 0, 0x1b2a45); const me = c.cone(.7, 1.8, 0x4895ef, 0, .8, 0); me.rotation.x = Math.PI / 2; const bl = [], ro = []; let fire = 0, lives = 3, inv = 0, acc = 0; c.info = '❤️❤️❤️';
  for (let i = 0; i < 60; i++) c.sph(.06, 0xffffff, rnd(50) - 25, -.05, rnd(40) - 20);
  const mk = (size, x, z, vx, vz) => { const r = c.add(new THREE.IcosahedronGeometry(size, 0), 0x8a7a68, x, 1, z); r.userData = { size, v: new THREE.Vector3(vx, 0, vz), spin: Math.random() * 2 - 1 }; ro.push(r); };
  for (let i = 0; i < 4; i++) mk(1.5, rnd(30) - 15, -12 - rnd(3), rnd(40) / 10 - 2, rnd(30) / 10);
  c.up(dt => {
    inv -= dt; c.steer(me.position, 10, dt, 17, 12); let ax = c.ptr.ground.x - me.position.x, az = c.ptr.ground.z - me.position.z; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al; me.rotation.y = Math.atan2(ax, az);
    fire += dt; if (fire > .18) { fire = 0; const b = c.sph(.2, 0xffd166, me.position.x, 1, me.position.z); b.material.emissive.set(0xaa8800); b.userData = { v: new THREE.Vector3(ax * 26, 0, az * 26), life: 1.2 }; bl.push(b); }
    acc += dt; if (acc > Math.max(.9, 3 - c.t * .03) && ro.length < 14) { acc = 0; const e = rnd(4), x = e < 2 ? (e ? 20 : -20) : rnd(30) - 15, z = e >= 2 ? (e === 2 ? -15 : 15) : rnd(20) - 10; mk(1.5, x, z, (me.position.x - x) * .08 + Math.random() - .5, (me.position.z - z) * .08 + Math.random() - .5); }
    for (let i = bl.length - 1; i >= 0; i--) { const b = bl[i]; b.position.addScaledVector(b.userData.v, dt); b.userData.life -= dt; if (b.userData.life <= 0) { c.rm(b); bl.splice(i, 1); } }
    for (let i = ro.length - 1; i >= 0; i--) { const r = ro[i], u = r.userData; r.position.addScaledVector(u.v, dt); r.rotation.x += u.spin * dt; r.rotation.y += u.spin * dt; if (r.position.x > 21) r.position.x = -21; if (r.position.x < -21) r.position.x = 21; if (r.position.z > 16) r.position.z = -16; if (r.position.z < -16) r.position.z = 16;
      const j = bl.findIndex(b => Math.hypot(b.position.x - r.position.x, b.position.z - r.position.z) < u.size + .2);
      if (j >= 0) { c.rm(bl[j]); bl.splice(j, 1); c.boom(r.position.x, 1, r.position.z, 0xc9a86a, u.size * 1.6); c.score(u.size > 1 ? 10 : u.size > .7 ? 20 : 30); if (u.size > .6) { mk(u.size * .6, r.position.x, r.position.z, u.v.x + Math.random() * 4 - 2, u.v.z + Math.random() * 4 - 2); mk(u.size * .6, r.position.x, r.position.z, -u.v.x + Math.random() * 4 - 2, -u.v.z + Math.random() * 4 - 2); } c.rm(r); ro.splice(i, 1); continue; }
      if (inv <= 0 && Math.hypot(me.position.x - r.position.x, me.position.z - r.position.z) < u.size + .7) { inv = 1.6; lives--; c.flash(); c.shake(.25); c.info = '❤️'.repeat(Math.max(0, lives)); if (lives <= 0) return c.end(); } }
    me.visible = inv <= 0 || Math.floor(c.t * 12) % 2 === 0;
  });
} };
GAMES[24] = { kind: 'H', run(c) {
  c.cam(0, 15, 14, 0, 0, -3); c.ground(34, 50, 0, -10, 0x1b2a45); for (let i = 0; i < 50; i++) c.sph(.07, 0xffffff, rnd(50) - 25, -.05, rnd(60) - 40);
  const me = c.cone(.8, 2, 0x4895ef, 0, .9, 9); me.rotation.x = -Math.PI / 2; const boss = c.grp(0, -14); const core = c.sub(boss, c.M(new THREE.IcosahedronGeometry(2.6, 1), 0xb02a3a), 0, 2.6, 0); core.material.emissive.set(0x550011); const ring = c.sub(boss, c.M(new THREE.TorusGeometry(3.8, .25, 8, 30), 0xffd166), 0, 2.6, 0); ring.rotation.x = Math.PI / 2; const eye = c.sub(boss, c.M(new THREE.SphereGeometry(.8, 14, 12), 0xffffff), 0, 2.6, 2.4); eye.material.emissive.set(0xff3030);
  let bhp = 300, lives = 3, fire = 0, shot = 0, ring2 = 0, inv = 0; const pb = [], eb = []; c.info = 'Boss 300 · ❤️❤️❤️';
  const upd = () => c.info = `Boss ${Math.max(0, bhp)} · ${'❤️'.repeat(Math.max(0, lives))}`;
  c.up(dt => {
    inv -= dt; const tx = c.ptr.active ? c.ptr.nx * 11 : me.position.x + ((c.keys.arrowright ? 1 : 0) - (c.keys.arrowleft ? 1 : 0)) * 30 * dt; me.position.x += (clamp(tx, -11, 11) - me.position.x) * Math.min(1, dt * 9); me.position.z = 9 + (c.ptr.active ? clamp(-c.ptr.ny, -1, 1) * 3 : 0);
    boss.position.x = Math.sin(c.t * .7) * 8; ring.rotation.z += dt * 2; core.rotation.y += dt;
    fire += dt; if (fire > .13) { fire = 0; const b = c.sph(.2, 0xffd166, me.position.x, 1, me.position.z - 1); b.material.emissive.set(0xaa8800); pb.push(b); }
    shot += dt; if (shot > Math.max(.55, 1.3 - c.t * .005)) { shot = 0; const dx = me.position.x - boss.position.x, dz = me.position.z - boss.position.z, d = Math.hypot(dx, dz); const b = c.sph(.4, 0xff4d4d, boss.position.x, 1.5, boss.position.z + 2.5); b.material.emissive.set(0xaa0000); b.userData = { v: new THREE.Vector3(dx / d * 13, 0, dz / d * 13) }; eb.push(b); }
    ring2 += dt; if (ring2 > 3) { ring2 = 0; for (let k = 0; k < 10; k++) { const a = k / 10 * 6.28 + c.t, b = c.sph(.32, 0xff9f1c, boss.position.x, 1.5, boss.position.z + 1); b.material.emissive.set(0xaa5500); b.userData = { v: new THREE.Vector3(Math.sin(a) * 8, 0, Math.abs(Math.cos(a)) * 8 + 2) }; eb.push(b); } }
    for (let i = pb.length - 1; i >= 0; i--) { const b = pb[i]; b.position.z -= 32 * dt; if (Math.hypot(b.position.x - boss.position.x, b.position.z - boss.position.z) < 3.1) { bhp -= 1; c.score(2); core.material.emissive.set(0xff3030); setTimeout(() => core.material.emissive.set(0x550011), 60); c.burst(b.position.x, 1.5, b.position.z, 0xffaa33, 3, 3); c.rm(b); pb.splice(i, 1); upd(); if (bhp <= 0) { c.boom(boss.position.x, 2.6, boss.position.z, 0xffaa33, 8); return c.end(Math.round(c.points + 300 + lives * 150 + Math.max(0, 90 - c.t) * 5)); } continue; } if (b.position.z < -30) { c.rm(b); pb.splice(i, 1); } }
    for (let i = eb.length - 1; i >= 0; i--) { const b = eb[i]; b.position.addScaledVector(b.userData.v, dt); if (inv <= 0 && Math.hypot(b.position.x - me.position.x, b.position.z - me.position.z) < 1.1) { inv = 1.2; lives--; c.flash(); c.boom(me.position.x, 1, me.position.z, 0xff4d4d, 2); upd(); c.rm(b); eb.splice(i, 1); if (lives <= 0) return c.end(c.points); continue; } if (b.position.z > 16 || Math.abs(b.position.x) > 20) { c.rm(b); eb.splice(i, 1); } }
    me.visible = inv <= 0 || Math.floor(c.t * 12) % 2 === 0;
  });
} };
// Titel, Symbole und Beschreibungen (keine Weihnachtsthemen)
const META = {
  1: ['💎', 'Edelstein-Sammler', 'Steuere das Auto (Maus/Finger folgt oder Pfeiltasten) und sammle in 60 Sekunden so viele Edelsteine wie möglich. Säulen bremsen dich!'],
  2: ['🧟', 'Zombie-Arena', 'Zombies kommen auf dich zu – schieß sie ab, bevor sie dich erreichen! Kopfschüsse geben 25 Punkte. Zielen mit der Maus, Klick schießt. 100 Leben, jeder Zombie nimmt 20.'],
  3: ['🏎️', 'Highway-Rennen', 'Wechsle die Spur (←/→ oder links/rechts tippen), weiche den Hindernissen aus und sammle Edelsteine. Wie weit kommst du?'],
  4: ['🔴', 'Zielkugeln', 'Klicke 15 leuchtende Kugeln so schnell wie möglich an. Daneben klicken kostet 0,5 Sekunden. Bestzeit zählt!'],
  5: ['🧱', 'Turmbau 3D', 'Klicke oder drücke Leertaste, um den Block fallen zu lassen. Was übersteht, wird abgeschnitten. Baue den höchsten Turm!'],
  6: ['🏁', 'Slalom-Rennen', 'Steuere durch alle 12 Tore (Maus/Finger oder ←/→). Verpasste Tore kosten 2 Sekunden. Bestzeit zählt!'],
  7: ['🎵', 'Klang-Simon 3D', 'Merke dir die Reihenfolge der leuchtenden Glocken und klicke sie nach. Jede Runde eine mehr! Ein Fehler beendet das Spiel.'],
  8: ['🔭', 'Scharfschütze', 'Zielfernrohr! Treffe die laufenden Ziele aus der Ferne – Kopfschuss 50, Körper 20. 5 Schuss, dann kurz nachladen. 45 Sekunden.'],
  9: ['🦘', 'Hürdenlauf', 'Der Läufer rennt von allein – springe mit Klick/Leertaste/↑ über die Hürden! Immer schneller. Wie weit kommst du?'],
  10: ['🧭', 'Labyrinth', 'Finde den Weg durch das Labyrinth zum goldenen Ziel! Maus/Finger folgt oder Pfeiltasten. Bestzeit zählt.'],
  11: ['🛸', 'Drohnen-Jagd', 'Schieß die fliegenden Drohnen ab! Je weiter weg, desto mehr Punkte. 6 Schuss, dann kurz nachladen. 45 Sekunden.'],
  12: ['🪖', 'Panzer-Arena', 'Steuere deinen Panzer (Maus/Finger folgt oder Pfeiltasten) – er schießt automatisch auf den nächsten Gegner. Weiche den roten Panzern aus! 5 Leben.'],
  13: ['🧠', 'Farb-Memory 3D', 'Finde alle 8 Farbpaare unter den Blöcken – so schnell wie möglich! Bestzeit zählt.'],
  14: ['👾', 'Weltraum-Shooter', 'Dein Schiff schießt automatisch – steuere mit Maus/Finger oder ←/→ und schieß die Aliens ab! 3 Leben, Aliens werden schneller.'],
  15: ['☄️', 'Meteoritenregen', 'Meteoriten stürzen herab – rote Ringe zeigen, wo sie landen! Weiche mit Maus/Pfeiltasten aus. Je länger du überlebst, desto mehr Punkte.'],
  16: ['🔢', 'Zahlen-Jagd 3D', 'Klicke die Kugeln mit den Zahlen 1 bis 12 der Reihe nach an. Falsche Kugel = +1 Sekunde. Bestzeit zählt!'],
  17: ['💡', 'Lights-Out 3D', 'Schalte alle Lichter aus! Ein Klick schaltet die Kugel und ihre Nachbarn um. 3 Rätsel hintereinander. Bestzeit zählt!'],
  18: ['🚦', 'Reaktions-Ampel', '5 Runden: Klicke so schnell du kannst, sobald die Ampel GRÜN wird. Zu früh = +0,5 Sekunden. Deine Gesamtreaktionszeit zählt (weniger ist besser)!'],
  19: ['🐤', 'Flappy 3D', 'Klicke oder drücke Leertaste, um zu flattern – fliege durch die Lücken der Röhren! Jede Röhre gibt 10 Punkte. Eine Berührung beendet das Spiel.'],
  20: ['🥌', 'Curling', 'Zielen mit der Maus (links/rechts), Taste gedrückt halten lädt die Kraft auf, loslassen schiebt den Stein. 6 Steine – ins Zentrum des Hauses (max. 100)!'],
  21: ['🔨', 'Maulwurf-Klopfen 3D', 'Maulwürfe poppen aus den Löchern – klicke sie an (+10)! Aber NICHT die Bomben (−10). 40 Sekunden.'],
  22: ['🏃', 'Weitsprung', '3 Sprünge: Taste/Maus gedrückt halten lädt Kraft, die Mausposition (oben/unten) bestimmt den Winkel. Loslassen springt! Je weiter, desto mehr Punkte.'],
  23: ['☄️', 'Asteroiden', 'Fliege im All, ziele mit der Maus – dein Schiff schießt automatisch. Asteroiden zerbrechen in kleinere Stücke! 3 Leben, 90 Sekunden.'],
  24: ['👹', 'FINALE: Boss-Kampf', 'Das große Finale! Besiege den riesigen Boss (300 Treffer), bevor er dich besiegt. Maus bewegt dein Schiff, es schießt automatisch. 3 Leben – Bonus für Tempo und übrige Leben!'],
};
for (const [k, [icon, title, desc]] of Object.entries(META)) Object.assign(GAMES[k], { icon, title, desc });
GAMES[14].kind = 'H'; GAMES[14].limit = 90; GAMES[19].kind = 'H';
GAMES[14].cross = false;

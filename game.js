'use strict';
/* =========================================================
   ГРА: стан, режими, керування, меню, головний цикл
   ========================================================= */
const $ = s => document.querySelector(s);
let S = { eng: 'v8m', trans: 'manual', units: 'kmh', traffic: 1, vol: 0.85, vPop: 0.4, vTur: 0.8, day: true, opp: 'v8fp', dist: 402, best: {}, odo: 0 };
try { Object.assign(S, JSON.parse(localStorage.getItem('motor.s') || '{}')); } catch (e) {}
if (S.trans !== 'auto') S.trans = 'manual'; // основна коробка – механіка з H-кулісою
let saveT = 0;
const save = () => { try { localStorage.setItem('motor.s', JSON.stringify(S)); } catch (e) {} };
let DPR = 1;

const VER = '1.3'; // показується внизу меню: так видно, чи телефон уже підтягнув оновлення
const Game = {
  mode: 'road', E: null, P: null, D: { st: 'stage', t: 0, tree: 0, opp: null, foul: false, mp: {}, mo: {}, ai: {} },
  CL: { rpm: 0, spd: 0, sweep: 0, cel: 0 }, inp: { throttle: 0, brake: 0, clutch: 1 },
  T100: { armed: true, run: false, t: 0, last: 0 }, dayT: 0.74, acl: 0, autoD: true, started: false
};
const IN = { gas: 0, brake: 0, clutch: 0 };
const KEY = { gas: 0, brake: 0, clutch: 0, gasT: 0, brakeT: 0, clutchT: 0 };

/* ---------------- повідомлення ---------------- */
let toastT = null;
function toast(msg, cls) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show ' + (cls || '');
  clearTimeout(toastT); toastT = setTimeout(() => t.className = '', 1900);
}

/* ---------------- двигун / режим / коробка ---------------- */
function setEngine(id, keepRunning = true) {
  const E = ENG(id); S.eng = E.id; save();
  const old = Game.P, wasOn = old ? old.on : false;
  const P = new Vehicle(E);
  if (old) { P.x = old.x; P.v = old.v; P.ww = P.v / E.r; P.lane = old.lane; P.laneFrom = old.laneFrom; P.laneT = 1; P.temp = old.temp; P.oilT = old.oilT; P.fuel = old.fuel; }
  Game.E = E; Game.P = P; Game.carCol = null;
  $('#engName').textContent = E.name;
  $('#engSub').textContent = `${E.disp} · ${E.cyl}`;
  AU.cfg(0, E);
  dialCache.clear();
  if (Game.started && (wasOn || keepRunning)) { P.start(); Game.CL.sweep = 1.6; }
  if (Game.mode === 'drag') dragReset();
  refreshSheet();
}
function setMode(m) {
  const prev = Game.mode; Game.mode = m;
  document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  $('#dragUI').style.display = m === 'drag' ? 'block' : 'none';
  $('#laneBtn').style.display = m === 'road' ? '' : 'none';
  if (m === 'drag') dragReset();
  else {
    World.reset(false);
    const P = Game.P; P.x = 0; P.setV(0); P.gear = 0; P.shiftT = 0; P.lane = 0; P.laneFrom = 0; P.laneT = 1; CAM.h = World.h(0);
    if (m === 'road') spawnInitial();
  }
  AU.params(1, { rpm: 0, load: 0, on: 0, cut: 0, boost: 0, st: 0, vol: 0 });
  refreshSheet();
}
function spawnInitial() {
  const dens = S.traffic === 'off' ? 0 : [2, 4, 7][S.traffic];
  for (const lane of [0, 1]) {
    let x = Game.P.x + rnd(70, 130);
    for (let i = 0; i < dens; i++) { const c = mkCar(x, lane); c.v = c.v0 * 0.6; World.cars.push(c); x += rnd(60, 140); }
  }
}
function setTrans(t) {
  S.trans = t; save();
  const c = $('#controls'); c.className = 'm-' + t;
  if (t === 'seq') { $('#seqUp').textContent = '+'; $('#seqDn').textContent = '−'; }
  if (t === 'auto') { $('#seqUp').textContent = 'D'; $('#seqDn').textContent = 'N'; Game.autoD = true; }
  setTimeout(resize, 30);
  refreshSheet();
}

/* ---------------- коробка передач ---------------- */
function canEngage(g) {
  const P = Game.P;
  if (S.trans !== 'manual' || g === 0) return true;
  const pedal = Math.max(IN.clutch, KEY.clutch);
  if (pedal > 0.55) return true;
  if (!P.on) return Math.abs(P.v) < 0.3;
  return Math.abs(P.rpm - P.roadRpm(g)) < 260;
}
function manualGear(g) {
  const P = Game.P;
  if (g === P.gear) return;
  if (g === 0 || canEngage(g)) { P.gear = g; if (g) { AU.clunk(); if (navigator.vibrate) navigator.vibrate(12); } if (!SH.drag) [SH.kx, SH.ky] = gearPos(g); }
  else { AU.grind(); SH.shake = 0.25; toast('Вичави зчеплення!', 'bad'); }
}
function seqShift(d) {
  const P = Game.P; const g = P.gear + d;
  if (g < 0 || g > 6) return;
  if (d < 0 && g > 0 && P.roadRpm(g) > P.E.lim + 100) { toast('Забагато обертів для пониження'); AU.beep(); return; }
  P.gear = g; P.shiftT = g ? 0.12 : 0; AU.clunk();
  if (navigator.vibrate) navigator.vibrate(10);
}
function autoBox(inp) {
  const P = Game.P, E = P.E;
  if (!Game.autoD) { P.gear = 0; return; }
  if (P.gear === 0) P.gear = 1;
  if (!P.on || P.shiftT > 0) return;
  const dr = P.roadRpm(P.gear), thr = inp.throttle;
  Game.lastUp = (Game.lastUp || 0) + 1 / 60;
  const up = lerp(E.idle + (E.red - E.idle) * 0.32, E.red * 0.97, thr);
  if (P.gear < 6 && (dr > up || (P.cut && dr > E.red * 0.85))) { P.gear++; P.shiftT = 0.22; Game.lastUp = 0; return; }
  if (P.gear > 1 && Game.lastUp > 1.2) {
    const dn = lerp(E.idle * 1.35, E.idle + (E.red - E.idle) * 0.45, thr);
    if (dr < dn && P.roadRpm(P.gear - 1) < E.red * 0.9) { P.gear--; P.shiftT = 0.18; }
  }
}

/* ---------------- Дрег ---------------- */
function dragReset() {
  const D = Game.D, P = Game.P;
  World.reset(true);
  P.x = 0; P.setV(0); P.lane = 0; P.laneFrom = 0; P.laneT = 1; CAM.h = 0; P.gear = 0; P.shiftT = 0;
  D.st = 'stage'; D.t = 0; D.tree = 0; D.foul = false; D.mp = {}; D.mo = {};
  D.opp = new Vehicle(ENG(S.opp)); D.opp.lane = 1; D.opp.wheelRot = 0;
  D.ai = { t: 0, react: rnd(0.17, 0.4) };
  if (Game.started) D.opp.start();
  AU.cfg(1, D.opp.E);
  $('#dragSetup').style.display = ''; $('#dragRes').style.display = 'none';
  $('#oppName').textContent = D.opp.E.name;
  document.querySelectorAll('#distSeg button').forEach(b => b.classList.toggle('on', +b.dataset.v === S.dist));
}
function dragGo() {
  const D = Game.D, P = Game.P;
  if (!Game.started) startGame();
  P.x = 0; P.setV(0);
  D.st = 'tree'; D.tree = 0; D.t = 0;
  $('#dragSetup').style.display = 'none';
  if (!P.on) P.start();
  if (S.trans === 'manual' && P.gear === 0) toast('Вичави зчеплення, включи 1-шу, підгазуй');
  else if (S.trans !== 'manual') toast('Лаунч-контроль: тримай газ, відпустиш – на зеленому');
}
function aiInput(V, dt) {
  const D = Game.D, E = V.E, rpm = V.rpm, ai = D.ai;
  if (!V.on && V.st <= 0) V.start();
  const hold = { throttle: rpm < E.launch ? 0.75 : 0, brake: 0, clutch: 0 };
  if (D.st === 'stage' || D.st === 'tree') { V.gear = 1; return hold; }
  ai.t += dt;
  if (ai.t < ai.react) return hold;
  if (V.x > S.dist + 2) return { throttle: 0, brake: 0.5, clutch: 0 };
  if (V.shiftT > 0) { V.shiftT -= dt; return { throttle: 0, brake: 0, clutch: 0 }; }
  const dr = V.driveRpm(), rd = V.roadRpm(V.gear);
  if (V.gear < 6 && (rd > E.shiftAI || (V.cut && rd > E.red * 0.85))) { V.gear++; V.shiftT = 0.17; return { throttle: 0, brake: 0, clutch: 0 }; }
  let cl = 1, thr = V.slip ? 0.7 : 1;
  if (V.gear === 1 && dr < rpm * 0.95) cl = clamp((ai.t - ai.react) / 0.55, 0.25, 1);
  return { throttle: thr, brake: 0, clutch: cl };
}
function track(V, m) {
  const D = Game.D;
  if (m.react == null && V.x > 0.05) m.react = D.t;
  if (m.t18 == null && V.x >= 18.3) m.t18 = D.t;
  if (m.t100 == null && V.v >= 27.78) m.t100 = D.t - (m.react || 0);
  if (m.t201 == null && V.x >= 201) { m.t201 = D.t; m.v201 = V.v; }
  if (m.fin == null && V.x >= S.dist) { m.fin = D.t; m.vfin = V.v; }
}
function dragUpdate(dt, inp) {
  const D = Game.D, P = Game.P, O = D.opp;
  if (D.st === 'tree') { D.tree += dt; if (D.tree >= 2.0) { D.st = 'run'; D.t = 0; } }
  else if (D.st === 'run' || D.st === 'done') D.t += dt;
  if (S.trans !== 'manual' && (D.st === 'stage' || D.st === 'tree')) inp.clutch = 0;
  P.step(dt, inp, 0);
  if (D.st === 'tree' && P.x > 0.3) { D.foul = true; finishDrag(); }
  O.step(dt, aiInput(O, dt), 0);
  O.wheelRot += O.ww * dt;
  if (D.st === 'run') {
    track(P, D.mp); track(O, D.mo);
    const mp = D.mp, mo = D.mo;
    if ((mp.fin != null && mo.fin != null) || (mp.fin != null && D.t > mp.fin + 5) || (mo.fin != null && D.t > mo.fin + 15)) finishDrag();
  }
  // звук суперника
  const dx = O.x - P.x;
  AU.params(1, { rpm: O.rpm, load: O.thrEff, on: O.on ? 1 : 0, cut: O.cut ? 1 : 0, boost: O.boost, st: O.st > 0 ? 1 : 0, vol: 0.55 / (1 + Math.abs(dx) / 18), pan: clamp(dx / 30, -1, 1) * 0.6 });
  if (O.bovEvt) { AU.bovFx(1, O.bovEvt * 0.5); O.bovEvt = 0; }
}
function fmtT(t) { return t == null ? '—' : t.toFixed(3) + ' с'; }
function finishDrag() {
  const D = Game.D, E = Game.E;
  if (D.st === 'done') return;
  D.st = 'done';
  const mp = D.mp, mo = D.mo, k = S.units === 'mph' ? 2.23694 : 3.6, u = S.units === 'mph' ? 'mph' : 'км/год';
  const et = m => m.fin != null ? m.fin - (m.react || 0) : null;
  let head, cls;
  if (D.foul) { head = 'ФАЛЬСТАРТ'; cls = 'bad'; }
  else if (mp.fin != null && (mo.fin == null || mp.fin < mo.fin)) { head = 'ПЕРЕМОГА!'; cls = 'good'; }
  else { head = 'ПОРАЗКА'; cls = 'bad'; }
  let rec = '';
  const key = E.id + '_' + S.dist, myEt = et(mp);
  if (!D.foul && myEt != null) {
    if (!S.best[key] || myEt < S.best[key]) { S.best[key] = myEt; rec = `<div class="rec">Новий рекорд: ${myEt.toFixed(3)} с</div>`; save(); }
    else rec = `<div class="rec dim">Рекорд ${E.name}: ${S.best[key].toFixed(3)} с</div>`;
  }
  const row = (l, a, b) => `<tr><td>${l}</td><td>${a}</td><td>${b}</td></tr>`;
  const sp = v => v == null ? '—' : (v * k).toFixed(0) + ' ' + u;
  $('#dragRes').innerHTML = `<h3 class="${cls}">${head}</h3>
    <table><tr><th></th><th>Ти</th><th>${D.opp.E.name}</th></tr>
    ${row('Реакція', fmtT(mp.react), fmtT(mo.react))}
    ${row('18 м (60 ft)', fmtT(mp.t18 != null ? mp.t18 - (mp.react || 0) : null), fmtT(mo.t18 != null ? mo.t18 - (mo.react || 0) : null))}
    ${row('0–100 км/год', fmtT(mp.t100), fmtT(mo.t100))}
    ${S.dist > 201 ? row('201 м', fmtT(mp.t201 != null ? mp.t201 - (mp.react || 0) : null), fmtT(mo.t201 != null ? mo.t201 - (mo.react || 0) : null)) : ''}
    ${row(S.dist + ' м (ET)', fmtT(myEt), fmtT(et(mo)))}
    ${row('Швидкість', sp(mp.vfin), sp(mo.vfin))}</table>${rec}
    <button class="big" id="dragAgain">ЩЕ РАЗ</button>`;
  $('#dragRes').style.display = '';
  $('#dragAgain').onclick = dragReset;
}

/* ---------------- Дорога ---------------- */
function roadUpdate(dt, inp) {
  const P = Game.P, prevX = P.x, traffic = Game.mode === 'road';
  P.step(dt, inp, World.grade(P.x - P.len / 2));
  const dx = Math.abs(P.x - prevX); World.trip += dx; S.odo += dx / 1000;
  if (P.laneT < 1) P.laneT = Math.min(1, P.laneT + dt / 0.9);
  if (!traffic) { World.cars.length = 0; World.onc.length = 0; World.lights.length = 0; return; }
  while (World.lastLight < P.x + 700) { World.lastLight += rnd(260, 620); World.lights.push(mkLight(World.lastLight)); }
  World.lights = World.lights.filter(l => l.x > P.x - 160);
  for (const l of World.lights) if (prevX < l.x && P.x >= l.x && lightState(l) === 'r') { World.reds++; toast('Проїзд на червоне!', 'bad'); }
  updTraffic(dt, P);
}
function changeLane() {
  const P = Game.P;
  if (Game.mode !== 'road' || P.laneT < 1) return;
  const tl = 1 - P.lane, pr = P.x - P.len;
  if (World.cars.some(c => c.lane === tl && c.x > pr - 3 && c.x - c.len < P.x + 3)) { toast('Смуга зайнята'); AU.beep(); return; }
  P.laneFrom = P.lane; P.lane = tl; P.laneT = 0;
}

/* ---------------- головне оновлення ---------------- */
function update(dt) {
  const P = Game.P, E = Game.E, inp = Game.inp;
  World.t += dt;
  if (S.day) Game.dayT = (Game.dayT + dt / 480) % 1;
  updPal(Game.dayT);
  KEY.gas = toward(KEY.gas, KEY.gasT, dt * 5); KEY.brake = toward(KEY.brake, KEY.brakeT, dt * 6); KEY.clutch = toward(KEY.clutch, KEY.clutchT, dt * 5);
  inp.throttle = Math.max(IN.gas, KEY.gas); inp.brake = Math.max(IN.brake, KEY.brake);
  if (S.trans === 'manual') inp.clutch = 1 - sstep(0.38, 0.72, Math.max(IN.clutch, KEY.clutch));
  else {
    if (S.trans === 'auto') autoBox(inp);
    Game.acl = toward(Game.acl, autoClutch(P, inp.throttle), dt * 5);
    inp.clutch = Game.acl;
    if (P.shiftT > 0) { P.shiftT -= dt; inp.throttle = 0; inp.clutch = 0; Game.acl = Math.min(Game.acl, 0.3); }
    if (P.slipAmt > 0.1) inp.throttle *= 0.55; // антибукс для авто/секвентальної
  }
  const pin = { throttle: inp.throttle, brake: inp.brake, clutch: inp.clutch };
  if (Game.mode === 'drag') dragUpdate(dt, pin); else roadUpdate(dt, pin);
  P.wheelRot = (P.wheelRot || 0) + P.ww * dt;
  // події
  if (P.stallEvt) { P.stallEvt = false; Game.CL.cel = 4; toast('Двигун заглух! Натисни START', 'bad'); if (navigator.vibrate) navigator.vibrate([60, 40, 60]); }
  if (P.bovEvt) { AU.bovFx(0, P.bovEvt); P.bovEvt = 0; }
  if (P.startEvt) { P.startEvt = false; if (Game.CL.sweep <= 0 && P.temp < 40) Game.CL.sweep = 1.6; }
  World.shake = Math.max(0, World.shake - dt);
  // дим
  if (P.slipAmt > 0.15 && Math.random() < P.slipAmt * 1.5) {
    const off = lerp(LANE_OFF[P.laneFrom], LANE_OFF[P.lane], P.laneT);
    World.smoke.push({ x: P.x - P.len + PROF[E.body].wh[0], off, y: 0.25, r: 0.35, vx: -rnd(1, 3) + P.v * 0.6, life: 1 });
  }
  for (const s of World.smoke) { s.x += s.vx * dt; s.y += 0.7 * dt; s.r += 0.9 * dt; s.life -= dt * 0.7; }
  World.smoke = World.smoke.filter(s => s.life > 0);
  // прилади
  const CL = Game.CL;
  CL.rpm += (P.rpm - CL.rpm) * Math.min(1, dt * 18);
  CL.spd += (Math.abs(P.v) * (S.units === 'mph' ? 2.23694 : 3.6) - CL.spd) * Math.min(1, dt * 8);
  CL.sweep = Math.max(0, CL.sweep - dt); CL.cel = Math.max(0, CL.cel - dt);
  // 0–100
  const T = Game.T100;
  if (T.run) {
    T.t += dt;
    if (P.v >= 27.78) { T.last = T.t; T.run = false; const k = E.id + '_100'; if (!S.best[k] || T.t < S.best[k]) S.best[k] = T.t; }
    else if (T.t > 60 || P.v < 0.1) T.run = false;
  }
  if (P.v < 0.15) T.armed = true;
  else if (T.armed && P.v > 0.3) { T.armed = false; T.run = true; T.t = 0; }
  // звук
  AU.params(0, { rpm: P.rpm, load: P.thrEff, on: P.on ? 1 : 0, cut: P.cut ? 1 : 0, boost: P.boost, st: P.st > 0 ? 1 : 0, vol: Game.started ? 1 : 0, pan: 0 });
  AU.setLoops(Math.abs(P.v), P.slipAmt);
  // кнопка запалювання
  const ign = $('#ign'); const on = P.on || P.st > 0;
  if (ign._on !== on) { ign._on = on; ign.classList.toggle('on', on); }
  saveT += dt; if (saveT > 5) { saveT = 0; save(); }
}

/* ---------------- малювання ---------------- */
const cv = $('#view'), X = cv.getContext('2d');
let VW = 0, VH = 0;
function resize() {
  const r = cv.getBoundingClientRect();
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  VW = r.width; VH = r.height;
  cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
  dialCache.clear();
  resizeShifter();
}
function render(dt) {
  X.setTransform(DPR, 0, 0, DPR, 0, 0);
  const P = Game.P;
  if (Game.mode === 'gauges') { drawGauges(X, VW, VH); }
  else {
    const ch = clamp(VW * 0.47, 150, VH * 0.5), sh = VH - ch;
    updCam(dt, VW, P);
    X.save(); X.beginPath(); X.rect(0, 0, VW, sh); X.clip();
    drawScene(X, VW, sh, P, Game.mode === 'drag' ? Game.D.opp : null);
    drawHud(X, VW, sh);
    X.restore();
    drawCluster(X, 0, sh, VW, ch);
  }
  drawShifter();
  updPedals();
  const ign = $('#ign'), pos = Game.mode === 'gauges' && Game.ignPos ? `left:${Game.ignPos[0] - 28}px;top:${Game.ignPos[1] - 28}px;right:auto;width:56px;height:56px` : '';
  if (ign._pos !== pos) { ign._pos = pos; ign.style.cssText = pos; }
}
function drawHud(X, W, H) {
  X.textAlign = 'left'; X.textBaseline = 'top'; X.font = '600 12px system-ui';
  X.fillStyle = 'rgba(0,0,0,.35)'; rr(X, 8, 8, 150, Game.mode === 'drag' ? 26 : 40, 8); X.fill();
  X.fillStyle = '#e9edf2';
  if (Game.mode === 'drag') {
    const D = Game.D, t = D.st === 'run' || D.st === 'done' ? D.t : 0;
    X.fillText(`${Math.min(Game.P.x, S.dist).toFixed(0)} / ${S.dist} м  ·  ${t.toFixed(2)} с`, 16, 15);
    if (D.st === 'tree' || (D.st === 'run' && D.t < 0.8)) {
      const go = D.st === 'run';
      X.textAlign = 'center'; X.font = `900 ${W * 0.12}px system-ui`; X.fillStyle = go ? '#2ee06a' : '#ffc21a';
      X.fillText(go ? 'GO!' : ['3', '2', '1', '1'][Math.min(3, D.tree / 0.5 | 0)], W / 2, H * 0.12);
    }
  } else {
    const km = World.trip / 1000;
    X.fillText(`Поїздка ${(S.units === 'mph' ? km * 0.621 : km).toFixed(2)} ${S.units === 'mph' ? 'mi' : 'км'}`, 16, 14);
    X.fillStyle = '#aab3bf'; X.font = '500 11px system-ui';
    X.fillText(`Червоні: ${World.reds}  ·  ДТП: ${World.crashes}`, 16, 30);
  }
}
function updPedals() {
  const set = (el, v) => { if (el._v !== v) { el._v = v; el.firstElementChild.style.height = (v * 100).toFixed(1) + '%'; } };
  set(PED.clutch, Math.max(IN.clutch, KEY.clutch)); set(PED.brake, Math.max(IN.brake, KEY.brake)); set(PED.gas, Math.max(IN.gas, KEY.gas));
  const sg = $('#seqGear'), P = Game.P;
  const t = S.trans === 'auto' ? (P.gear ? 'D' + P.gear : 'N') : (P.gear || 'N');
  if (sg._t !== t) { sg._t = t; sg.textContent = t; }
}

/* ---------------- педалі ---------------- */
const PED = { clutch: $('#clutch'), brake: $('#brake'), gas: $('#gas') };
function bindPedal(el, key) {
  let id = null;
  const upd = e => { const r = el.getBoundingClientRect(); IN[key] = clamp((r.bottom - e.clientY) / r.height * 1.2 - 0.06, 0, 1); }; // знизу вгору
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (!Game.started) startGame(); id = e.pointerId; try { el.setPointerCapture(id); } catch (_) {} upd(e); el.classList.add('press'); });
  el.addEventListener('pointermove', e => { if (e.pointerId === id) upd(e); });
  const end = e => { if (e.pointerId !== id) return; id = null; IN[key] = 0; el.classList.remove('press'); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
}
bindPedal(PED.clutch, 'clutch'); bindPedal(PED.brake, 'brake'); bindPedal(PED.gas, 'gas');

/* ---------------- H-подібна куліса ---------------- */
const shCv = $('#shifter'), shX = shCv.getContext('2d');
let shW = 0, shH = 0;
const COLS = [0.22, 0.5, 0.78], TOPY = 0.2, BOTY = 0.8, MID = 0.5;
const SH = { kx: 0.5, ky: 0.5, drag: false, id: null, shake: 0 };
function gearPos(g) { if (!g) return [0.5, 0.5]; const c = (g - 1) >> 1; return [COLS[c], g % 2 ? TOPY : BOTY]; }
function resizeShifter() {
  const r = shCv.getBoundingClientRect(); shW = r.width; shH = r.height;
  shCv.width = Math.max(1, Math.round(shW * DPR)); shCv.height = Math.max(1, Math.round(shH * DPR));
}
function shMove(tx, ty) {
  const P = Game.P;
  let x = SH.kx, y = SH.ky;
  if (Math.abs(y - MID) < 0.05) {
    let ci = 0, best = 9; COLS.forEach((c, i) => { const d = Math.abs(tx - c); if (d < best) { best = d; ci = i; } });
    if (Math.abs(ty - MID) > 0.07 && Math.abs(x - COLS[ci]) < 0.1) { x = COLS[ci]; y = clamp(ty, TOPY, BOTY); }
    else { x = clamp(tx, COLS[0], COLS[2]); y = MID; }
  } else {
    y = clamp(ty, TOPY, BOTY);
    if (Math.abs(y - MID) < 0.05) y = MID;
  }
  const col = COLS.indexOf(x);
  let want = 0;
  if (col >= 0) { if (y <= TOPY + 0.12) want = col * 2 + 1; else if (y >= BOTY - 0.12) want = col * 2 + 2; }
  if (want !== P.gear) {
    if (want === 0) P.gear = 0;
    else if (canEngage(want)) { P.gear = want; AU.clunk(); if (navigator.vibrate) navigator.vibrate(12); }
    else { AU.grind(); SH.shake = 0.25; y = want % 2 ? TOPY + 0.15 : BOTY - 0.15; }
  }
  SH.kx = x; SH.ky = y;
}
const shPt = e => { const r = shCv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
shCv.addEventListener('pointerdown', e => {
  e.preventDefault(); if (!Game.started) startGame();
  SH.drag = true; SH.id = e.pointerId; try { shCv.setPointerCapture(e.pointerId); } catch (_) {}
  const [x, y] = shPt(e); SH.gx = x - SH.kx; SH.gy = y - SH.ky;
  if (Math.hypot(SH.gx, SH.gy * shH / shW) > 0.25) { SH.gx = 0; SH.gy = 0; }
});
shCv.addEventListener('pointermove', e => { if (!SH.drag || e.pointerId !== SH.id) return; const [x, y] = shPt(e); shMove(x - SH.gx, y - SH.gy); });
const shEnd = e => { if (e.pointerId !== SH.id) return; SH.drag = false; SH.id = null; if (Game.P.gear) [SH.kx, SH.ky] = gearPos(Game.P.gear); };
shCv.addEventListener('pointerup', shEnd); shCv.addEventListener('pointercancel', shEnd);
function drawShifter() {
  if (S.trans !== 'manual' || !shW) return;
  const W = shW, H = shH, Xs = shX, P = Game.P;
  if (!SH.drag) {
    if (P.gear) [SH.kx, SH.ky] = gearPos(P.gear);
    else { if (Math.abs(SH.ky - MID) > 0.002) SH.ky += (MID - SH.ky) * 0.35; else { SH.ky = MID; SH.kx += (0.5 - SH.kx) * 0.3; } }
  }
  Xs.setTransform(DPR, 0, 0, DPR, 0, 0); Xs.clearRect(0, 0, W, H);
  const lw = Math.min(W * 0.085, 13);
  Xs.lineCap = 'round';
  const slots = () => { Xs.beginPath(); Xs.moveTo(COLS[0] * W, MID * H); Xs.lineTo(COLS[2] * W, MID * H); COLS.forEach(c => { Xs.moveTo(c * W, TOPY * H); Xs.lineTo(c * W, BOTY * H); }); Xs.stroke(); };
  Xs.strokeStyle = '#2c313a'; Xs.lineWidth = lw + 3; slots();
  Xs.strokeStyle = '#06070a'; Xs.lineWidth = lw; slots();
  Xs.fillStyle = '#9aa3ad'; Xs.font = `700 ${Math.min(16, W * 0.1)}px system-ui`; Xs.textAlign = 'center'; Xs.textBaseline = 'middle';
  COLS.forEach((c, i) => { Xs.fillText(i * 2 + 1, c * W, TOPY * H - 18); Xs.fillText(i * 2 + 2, c * W, BOTY * H + 18); });
  let kx = SH.kx * W, ky = SH.ky * H;
  if (SH.shake > 0) { SH.shake -= 1 / 60; kx += (Math.random() - 0.5) * 6; ky += (Math.random() - 0.5) * 6; }
  const kr = Math.min(W, H) * 0.12;
  const kg = Xs.createRadialGradient(kx - kr * .3, ky - kr * .35, kr * .1, kx, ky, kr);
  kg.addColorStop(0, '#5a606a'); kg.addColorStop(1, '#16181c');
  Xs.shadowColor = 'rgba(0,0,0,.6)'; Xs.shadowBlur = 8; Xs.shadowOffsetY = 3;
  Xs.fillStyle = kg; Xs.beginPath(); Xs.arc(kx, ky, kr, 0, TAU); Xs.fill();
  Xs.shadowBlur = 0; Xs.shadowOffsetY = 0;
  Xs.fillStyle = '#f2f4f7'; Xs.font = `800 ${kr * 0.9}px system-ui`; Xs.fillText(P.gear || 'N', kx, ky + 1);
}

/* ---------------- кнопки ---------------- */
$('#seqUp').addEventListener('pointerdown', e => { e.preventDefault(); if (!Game.started) startGame(); if (S.trans === 'auto') { Game.autoD = true; AU.clunk(); } else seqShift(1); });
$('#seqDn').addEventListener('pointerdown', e => { e.preventDefault(); if (!Game.started) startGame(); if (S.trans === 'auto') { Game.autoD = false; Game.P.gear = 0; AU.clunk(); } else seqShift(-1); });
$('#ign').addEventListener('click', () => {
  if (!Game.started) { startGame(); return; }
  const P = Game.P; if (P.on || P.st > 0) P.kill(); else P.start();
});
$('#laneBtn').addEventListener('click', changeLane);
cv.addEventListener('pointerdown', e => {
  if (Game.mode !== 'road') return;
  const r = cv.getBoundingClientRect(), y = e.clientY - r.top;
  if (y < VH - clamp(VW * 0.47, 150, VH * 0.5)) { if (!Game.started) startGame(); else changeLane(); }
});
document.querySelectorAll('#modes button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
$('#menuBtn').addEventListener('click', () => { refreshSheet(); $('#sheet').classList.add('open'); });
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') $('#sheet').classList.remove('open'); });
$('#dragGo').addEventListener('click', dragGo);
document.querySelectorAll('#distSeg button').forEach(b => b.addEventListener('click', () => { S.dist = +b.dataset.v; save(); dragReset(); }));
const cycleOpp = d => { const i = ENGINES.findIndex(e => e.id === S.opp); S.opp = ENGINES[(i + d + ENGINES.length) % ENGINES.length].id; save(); dragReset(); };
$('#oppPrev').addEventListener('click', () => cycleOpp(-1));
$('#oppNext').addEventListener('click', () => cycleOpp(1));

/* ---------------- клавіатура ---------------- */
addEventListener('keydown', e => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (!Game.started && k !== 'escape') startGame();
  if (k === 'arrowup' || k === 'w') KEY.gasT = 1;
  else if (k === 'arrowdown' || k === 's') KEY.brakeT = 1;
  else if (k === 'shift' || k === 'c' || k === ' ') { KEY.clutchT = 1; e.preventDefault(); }
  else if (k >= '1' && k <= '6') { if (S.trans === 'manual') manualGear(+k); }
  else if (k === '0' || k === 'n') { if (S.trans === 'manual') manualGear(0); else if (S.trans === 'auto') { Game.autoD = false; Game.P.gear = 0; } else Game.P.gear = 0; }
  else if (k === 'e' || k === 'arrowright') { if (S.trans === 'seq') seqShift(1); else if (S.trans === 'auto') Game.autoD = true; }
  else if (k === 'q' || k === 'arrowleft') { if (S.trans === 'seq') seqShift(-1); }
  else if (k === 'l') changeLane();
  else if (k === 'i') $('#ign').click();
  else if (k === 'enter' && Game.mode === 'drag') { if (Game.D.st === 'stage') dragGo(); else if (Game.D.st === 'done') dragReset(); }
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowup' || k === 'w') KEY.gasT = 0;
  else if (k === 'arrowdown' || k === 's') KEY.brakeT = 0;
  else if (k === 'shift' || k === 'c' || k === ' ') KEY.clutchT = 0;
});

/* ---------------- меню ---------------- */
const MODE_ICON = {
  road: `<svg viewBox="0 0 44 28"><path d="M3 25L41 9" stroke="#5f6877" stroke-width="5" stroke-linecap="round"/><rect x="8" y="13" width="11" height="6" rx="2" fill="#e9edf2" transform="rotate(-22 13 16)"/><rect x="22" y="7" width="9" height="5" rx="2" fill="#3fa7ff" transform="rotate(-22 26 9)"/><circle cx="38" cy="5" r="3" fill="#ff3b3b"/></svg>`,
  drag: `<svg viewBox="0 0 44 28"><rect x="1" y="3" width="42" height="22" rx="5" fill="#2a3140"/><rect x="6" y="7" width="15" height="5" rx="2.5" fill="#3fa7ff"/><rect x="10" y="16" width="15" height="5" rx="2.5" fill="#ff4d3b"/><path d="M33 3h4v4h-4zM37 7h4v4h-4zM33 11h4v4h-4zM37 15h4v4h-4zM33 19h4v4h-4z" fill="#fff"/></svg>`,
  gauges: `<svg viewBox="0 0 44 28"><path d="M5 24a13 13 0 1 1 26 0" fill="none" stroke="#c9ced6" stroke-width="3" stroke-linecap="round"/><path d="M18 24L26 12" stroke="#ff7a1a" stroke-width="3" stroke-linecap="round"/><circle cx="18" cy="24" r="3" fill="#e9edf2"/><rect x="35" y="3" width="7" height="22" rx="3.5" fill="#1b1f26"/><circle cx="38.5" cy="8" r="2.2" fill="#ffc21a"/><circle cx="38.5" cy="14" r="2.2" fill="#ffc21a"/><circle cx="38.5" cy="20" r="2.2" fill="#2ee06a"/></svg>`
};
const MODE_NAME = { road: 'Дорога', drag: 'Дрег-рейсинг', gauges: 'Прилади' };
document.querySelectorAll('#modes button').forEach(b => b.innerHTML = MODE_ICON[b.dataset.mode]);
function seg(key, opts) { return `<div class="seg" data-k="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(S[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`; }
function refreshSheet() {
  const el = $('#sheetIn'); if (!el || !Game.E) return;
  const E = Game.E;
  el.innerHTML = `
  <div class="sh-h"><h2>${E.name}</h2><button class="round" id="shClose" aria-label="Закрити"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></button></div>
  <div class="estat">${E.disp} · ${E.cyl} цил. · ${(E.Pmax / 745.7).toFixed(0)} к.с. · ${E.Tmax.toFixed(0)} Н·м · ${E.red} об/хв${E.turbo ? ' · турбо' : E.sc ? ' · компресор' : ''}${E.diesel ? ' · дизель' : ''}</div>
  <div class="modes3">${['road', 'drag', 'gauges'].map(m => `<button class="mcard ${Game.mode === m ? 'on' : ''}" data-m="${m}">${MODE_ICON[m]}<span>${MODE_NAME[m]}</span></button>`).join('')}</div>
  <div class="sec">Двигуни</div>
  <div class="eng-wrap">${GROUPS.map((g, gi) => `<div class="gl">${g}</div><div class="egrid">${ENGINES.filter(e => e.grp === gi).map(e => `<button class="eng ${e.id === E.id ? 'on' : ''}" data-e="${e.id}"><b>${e.name}</b><small>${e.disp} · ${e.cyl}</small></button>`).join('')}</div>`).join('')}</div>
  <div class="sec">Перемикання передач</div>
  ${seg('trans', [['manual', 'Механіка + зчеплення (H)'], ['auto', 'Автомат']])}
  <div class="sec">Трафік</div>
  ${seg('traffic', [['off', 'Вимк.'], [0, 'Мало'], [1, 'Середньо'], [2, 'Багато']])}
  <div class="sec">Одиниці</div>
  ${seg('units', [['kmh', 'км/год'], ['mph', 'mph']])}
  <div class="sec">Час доби</div>
  <div class="seg" id="todSeg"><button data-t="0.45">День</button><button data-t="0.745">Захід</button><button data-t="0.95">Ніч</button><button data-t="cyc" class="${S.day ? 'on' : ''}">Цикл ${S.day ? 'увімк.' : 'вимк.'}</button></div>
  <div class="sec">Гучність</div>
  <label class="vrow"><span>Загальна</span><input type="range" id="volR" min="0" max="1" step="0.01" value="${S.vol}"></label>
  <label class="vrow"><span>Постріли вихлопу</span><input type="range" id="popR" min="0" max="1" step="0.01" value="${S.vPop}"></label>
  <label class="vrow"><span>Турбіна і блоу-офф</span><input type="range" id="turR" min="0" max="1" step="0.01" value="${S.vTur}"></label>
  <div class="sec">Як грати</div>
  <div class="help">
    <p><b>Старт:</b> кнопка START/STOP. Двигун глухне, якщо різко кинути зчеплення.</p>
    <p><b>Педалі:</b> натискання росте знизу вгору: чим вище палець – тим сильніше натиснута. Зелена смужка на зчепленні – точка схоплення.</p>
    <p><b>Куліса:</b> тягни ручку по пазах. Без вичавленого зчеплення передача не ввімкнеться (хіба що оберти збігаються).</p>
    <p><b>Дорога:</b> тапни по дорозі або «⇅ Смуга», щоб перестроїтись. Зупиняйся на червоне, на підйомі тримай гальмо.</p>
    <p><b>Клавіатура:</b> ↑/W газ, ↓/S гальмо, Shift/Пробіл зчеплення, 1–6/N передачі, L смуга, I запалювання.</p>
    <p><b>На головний екран:</b> Safari → Поділитися → «На початковий екран».</p>
  </div>
  <div class="ver">Версія ${VER}</div>`;
  $('#shClose').onclick = () => $('#sheet').classList.remove('open');
  el.querySelectorAll('.mcard').forEach(b => b.onclick = () => { setMode(b.dataset.m); $('#sheet').classList.remove('open'); });
  el.querySelectorAll('.eng').forEach(b => b.onclick = () => { if (!Game.started) startGame(); setEngine(b.dataset.e); });
  el.querySelectorAll('.seg[data-k]').forEach(sg => sg.querySelectorAll('button').forEach(b => b.onclick = () => {
    const k = sg.dataset.k, v = b.dataset.v;
    if (k === 'trans') setTrans(v);
    else { S[k] = k === 'traffic' ? (v === 'off' ? 'off' : +v) : v; save(); dialCache.clear(); refreshSheet(); }
  }));
  el.querySelectorAll('#todSeg button').forEach(b => b.onclick = () => {
    if (b.dataset.t === 'cyc') S.day = !S.day; else { Game.dayT = +b.dataset.t; S.day = false; }
    save(); refreshSheet();
  });
  $('#volR').oninput = e => { S.vol = +e.target.value; AU.setVol(S.vol); save(); };
  $('#popR').oninput = e => { S.vPop = +e.target.value; AU.setMix(); save(); };
  $('#turR').oninput = e => { S.vTur = +e.target.value; AU.setMix(); save(); };
}

/* ---------------- запуск ---------------- */
function startGame() {
  if (Game.started) return;
  Game.started = true;
  $('#splash').classList.add('hide');
  AU.init().then(() => {
    AU.cfg(0, Game.E);
    if (Game.mode === 'drag' && Game.D.opp) { AU.cfg(1, Game.D.opp.E); Game.D.opp.start(); }
  });
  Game.P.start(); Game.CL.sweep = 1.6;
}
$('#splash').addEventListener('click', startGame);
document.addEventListener('visibilitychange', () => {
  if (!AU.ctx) return;
  if (document.hidden) AU.ctx.suspend(); else AU.ctx.resume();
});
document.addEventListener('gesturestart', e => e.preventDefault());
addEventListener('resize', () => setTimeout(resize, 50));

setEngine(S.eng, false);
setTrans(S.trans);
setMode('road');
resize();
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000)); lastT = now;
  requestAnimationFrame(frame);
  try { update(dt); render(dt); } catch (err) { console.error(err); for (let i = 0; i < 4; i++) X.restore(); X.setTransform(1, 0, 0, 1, 0, 0); }
}
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    // перевіряти оновлення щоразу, коли застосунок знову відкривають з головного екрана
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    setInterval(check, 5 * 60 * 1000);
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return; reloaded = true;
    if (!Game.started) location.reload(); // ще на заставці – одразу нова версія
    else toast('Є оновлення гри – перезапусти застосунок');
  });
}

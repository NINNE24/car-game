'use strict';
/* =========================================================
   СВІТ: дорога, що генерується попереду (пагорби, світлофори,
   трафік у дві смуги + зустрічна), та її малювання
   ========================================================= */
let SEED = Math.random() * 1000;
function hash(i) { const x = Math.sin(i * 127.1 + SEED * 311.7) * 43758.5453; return x - Math.floor(x); }
function hashS(i) { const x = Math.sin(i * 91.7 + 17.3) * 24634.6345; return x - Math.floor(x); }
function vn(x) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i) * 2 - 1, hash(i + 1) * 2 - 1, u); }

const LANE_OFF = [0, 1.15, 2.3], LANE_SC = [1, 0.9, 0.8];
const TT = ['hatch', 'sedan', 'sedan', 'suv', 'van', 'pickup', 'coupe', 'hatch', 'bus', 'truck', 'sedan', 'suv'];
const TCOL = ['#d9dde3', '#2b2f36', '#9aa3ad', '#c0392b', '#2e5fa8', '#f1c40f', '#ecf0f1', '#1abc9c', '#7f8c8d', '#5d4037', '#e67e22', '#34495e'];

const World = {
  flat: false, lights: [], cars: [], onc: [], smoke: [], lastLight: 160,
  t: 0, trip: 0, reds: 0, crashes: 0, shake: 0, crashCd: 0, honkCd: 0, stopT: 0,
  reset(flat) {
    SEED = Math.random() * 1000;
    this.flat = flat; this.lights = []; this.cars = []; this.onc = []; this.smoke = [];
    this.lastLight = 160; this.trip = 0; this.stopT = 0;
  },
  h(x) { if (this.flat) return 0; const k = sstep(40, 220, x); return k * (17 * vn(x / 360) + 2.2 * vn(x / 80 + 31)); },
  grade(x) { return (this.h(x + 0.75) - this.h(x - 0.75)) / 1.5; }
};
function mkLight(x) { const g = rnd(9, 16), r = rnd(8, 14); return { x, g, r, cyc: g + 3 + r, off: rnd(0, 30) }; }
function lightState(l) { const u = (World.t + l.off) % l.cyc; return u < l.g ? 'g' : u < l.g + 3 ? 'y' : 'r'; }
function mkCar(x, lane) {
  const type = pick(TT), big = type === 'bus' || type === 'truck';
  return { x, lane, type, col: pick(TCOL), len: PROF[type].L, v: 0, v0: big ? rnd(12, 17) : rnd(14, 23), a: big ? 0.9 : rnd(1.2, 2.0), br: false, rot: 0 };
}
function playerLanes(P) { return P.laneT < 1 ? [P.laneFrom, P.lane] : [P.lane]; }

function updTraffic(dt, P) {
  const dens = S.traffic === 'off' ? 0 : [2, 4, 7][S.traffic];
  if (!dens) { World.cars.length = 0; World.onc.length = 0; World.stopT = 0; return; }
  const pl = playerLanes(P);
  for (const lane of [0, 1]) {
    const list = World.cars.filter(c => c.lane === lane).sort((a, b) => b.x - a.x);
    const pIn = pl.includes(lane);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      let gap = 1e9, lv = 0;
      if (i > 0) { const L = list[i - 1]; gap = L.x - L.len - c.x; lv = L.v; }
      if (pIn) { const pr = P.x - P.len; if (pr > c.x - 0.5 && pr - c.x < gap) { gap = pr - c.x; lv = Math.max(0, P.v); } }
      for (const l of World.lights) {
        const d = l.x - 1.2 - c.x;
        if (d < -0.5) continue;
        if (d < gap) { const st = lightState(l); if (st === 'r' || (st === 'y' && d > c.v * c.v / 7 * 0.7)) { gap = d; lv = 0; } }
        break;
      }
      const s = Math.max(gap, 0.05), dv = c.v - lv;
      const ss = 2 + c.v * 1.3 + c.v * dv / (2 * Math.sqrt(c.a * 3));
      let acc = c.a * (1 - Math.pow(c.v / c.v0, 4) - Math.pow(Math.max(0, ss) / s, 2));
      acc = Math.max(acc, -9);
      c.v = Math.max(0, c.v + acc * dt); c.x += c.v * dt; c.br = acc < -0.6 || c.v < 0.3; c.rot += c.v * dt / PROF[c.type].r;
    }
    // поява нових
    if (list.length < dens && Math.random() < dt * 1.2) {
      const ahead = Math.random() < 0.75;
      const x = ahead ? P.x + rnd(330, 560) : P.x - rnd(170, 230);
      if (list.every(c => Math.abs(c.x - x) > 32) && !(pIn && Math.abs(x - P.x) < 40)) {
        const c = mkCar(x, lane); c.v = ahead ? c.v0 * 0.85 : Math.min(c.v0, Math.max(P.v, 8));
        World.cars.push(c);
      }
    }
  }
  World.cars = World.cars.filter(c => c.x > P.x - 260 && c.x < P.x + 900);
  // зустрічні
  if (World.onc.length < dens && Math.random() < dt * 0.5) World.onc.push(Object.assign(mkCar(P.x + rnd(260, 420), 2), { v: rnd(13, 22) }));
  for (const c of World.onc) { c.x -= c.v * dt; c.rot += c.v * dt / PROF[c.type].r; }
  World.onc = World.onc.filter(c => c.x > P.x - 220);
  // зіткнення
  World.crashCd -= dt;
  for (const c of World.cars) {
    if (!pl.includes(c.lane)) continue;
    const cr = c.x - c.len, pr = P.x - P.len;
    if (P.x > cr && pr < c.x) {
      const rel = Math.abs(P.v - c.v), m = P.E.mass, mc = c.type === 'bus' || c.type === 'truck' ? 9000 : 1500;
      const vm = (P.v * m + c.v * mc) / (m + mc);
      if (c.x - c.len / 2 > P.x - P.len / 2) { P.x = cr - 0.02; P.setV(Math.min(P.v, vm)); c.v = Math.max(c.v, vm); }
      else { c.x = pr - 0.02; c.v = Math.min(c.v, vm); P.setV(Math.max(P.v, vm)); }
      if (rel > 1.5 && World.crashCd <= 0) {
        World.crashes++; World.crashCd = 1; World.shake = 0.5; AU.crash(); toast('ДТП! Обережніше', 'bad');
        if (navigator.vibrate) navigator.vibrate(120);
      }
    }
  }
  // сигнал ззаду, якщо стоїш на зеленому
  World.honkCd -= dt;
  const behind = World.cars.find(c => pl.includes(c.lane) && c.x < P.x - P.len && P.x - P.len - c.x < 12 && c.v < 0.5);
  const nl = World.lights.find(l => l.x > P.x - 1);
  const waitingRed = nl && nl.x - P.x < 30 && lightState(nl) !== 'g';
  if (P.v < 0.4 && behind && !waitingRed) World.stopT += dt; else World.stopT = 0;
  if (World.stopT > 4 && World.honkCd <= 0) { AU.horn(); World.honkCd = 5; }
}

/* ------------------- камера та малювання ------------------- */
const CAM = { x: 0, h: 0, ppm: 20 };
function updCam(dt, W, P) {
  const base = Math.max(W, 320) / 390 * 15;
  const tgt = base * lerp(1, 0.6, clamp(Math.abs(P.v) / 50, 0, 1));
  CAM.ppm += (tgt - CAM.ppm) * Math.min(1, dt * 1.5);
  CAM.x = P.x;
  CAM.h += (World.h(P.x - P.len / 2) - CAM.h) * Math.min(1, dt * 5);
}
function mountains(X, W, base, H, col, par, amp, freq, so) {
  const off = CAM.x * par * 20;
  X.fillStyle = col; X.beginPath(); X.moveTo(0, H);
  for (let sx = 0; sx <= W + 8; sx += 8) {
    const u = (sx + off) * freq;
    const n = hashNoise(u + so) + 0.5 * hashNoise(u * 2.7 + so * 3);
    X.lineTo(sx, base - base * amp * (0.55 + 0.4 * n));
  }
  X.lineTo(W, H); X.closePath(); X.fill();
}
function hashNoise(x) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hashS(i) * 2 - 1, hashS(i + 1) * 2 - 1, u); }

function drawScene(X, W, H, P, opp) {
  const ppm = CAM.ppm, px0 = W * 0.3, baseY = H * 0.8;
  let shx = 0, shy = 0;
  if (World.shake > 0) { shx = (Math.random() - 0.5) * 14 * World.shake; shy = (Math.random() - 0.5) * 10 * World.shake; }
  X.save(); X.translate(shx, shy);
  const SX = x => (x - CAM.x) * ppm + px0;
  const SY = (x, off) => baseY - (World.h(x) - CAM.h) * ppm - off * ppm * 0.85;
  const xL = CAM.x - px0 / ppm - 8, xR = CAM.x + (W - px0) / ppm + 8;
  const night = PAL.night, amb = PAL.amb;
  // небо
  const sg = X.createLinearGradient(0, 0, 0, baseY); sg.addColorStop(0, PAL.top); sg.addColorStop(1, PAL.bot);
  X.fillStyle = sg; X.fillRect(-20, -20, W + 40, H + 40);
  if (amb < 0.5) { X.fillStyle = `rgba(255,255,255,${(0.5 - amb) * 1.6})`; for (const s of STARS) X.fillRect(s[0] * W, s[1] * baseY * 0.7, s[2], s[2]); }
  // сонце / місяць
  const dt_ = Game.dayT;
  if (dt_ > 0.21 && dt_ < 0.81) {
    const u = (dt_ - 0.21) / 0.6, sx = W * (0.08 + 0.84 * u), sy = baseY * 0.95 - Math.sin(u * Math.PI) * baseY * 0.85;
    const low = 1 - Math.sin(u * Math.PI), sr = W * (0.07 + 0.05 * low);
    const glow = X.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 3.2);
    glow.addColorStop(0, `rgba(255,${200 - low * 60 | 0},120,0.35)`); glow.addColorStop(1, 'rgba(255,180,120,0)');
    X.fillStyle = glow; X.fillRect(sx - sr * 3.2, sy - sr * 3.2, sr * 6.4, sr * 6.4);
    X.fillStyle = mix('#fff6d8', '#ffc85a', low); X.beginPath(); X.arc(sx, sy, sr, 0, TAU); X.fill();
  } else {
    const u = ((dt_ + 0.19) % 1) / 0.4, mx = W * (0.15 + 0.7 * clamp(u, 0, 1)), my = baseY * 0.9 - Math.sin(clamp(u, 0, 1) * Math.PI) * baseY * 0.7;
    X.fillStyle = '#e8ecf2'; X.beginPath(); X.arc(mx, my, W * 0.035, 0, TAU); X.fill();
    X.fillStyle = PAL.top; X.beginPath(); X.arc(mx + W * 0.014, my - W * 0.008, W * 0.03, 0, TAU); X.fill();
  }
  mountains(X, W, baseY, H, PAL.far, 0.035, 0.55, 0.0045, 11);
  mountains(X, W, baseY, H, PAL.near, 0.1, 0.34, 0.009, 57);

  const step = Math.max(1.5, 7 / ppm), xs = [];
  for (let x = xL; x <= xR + step; x += step) xs.push(x);
  const band = (o1, o2, col) => {
    X.fillStyle = col; X.beginPath();
    xs.forEach((x, i) => i ? X.lineTo(SX(x), SY(x, o1)) : X.moveTo(SX(x), SY(x, o1)));
    for (let i = xs.length - 1; i >= 0; i--) X.lineTo(SX(xs[i]), SY(xs[i], o2));
    X.closePath(); X.fill();
  };
  // далеке узбіччя
  band(4.2, 2.95, PAL.grass);
  // декор (дерева, будинки, ліхтарі)
  const c0 = Math.floor(xL / 9) - 1, c1 = Math.ceil(xR / 9) + 1;
  const lamps = [];
  for (let i = c0; i <= c1; i++) {
    const x = i * 9 + hashS(i) * 4, t = hashS(i * 7.3 + 1), y = SY(x, 3.4), s = ppm * 0.8;
    if (World.flat && i % 3 === 0) { // огорожа траси
      X.fillStyle = mix('#222', '#8a8f96', amb); X.fillRect(SX(i * 9), y - 1.1 * s, 0.15 * s, 1.1 * s);
      continue;
    }
    if (i % 6 === 0) {
      X.strokeStyle = mix('#111', '#6b7079', amb); X.lineWidth = Math.max(1, 0.15 * s);
      X.beginPath(); X.moveTo(SX(x), y); X.lineTo(SX(x), y - 6 * s); X.lineTo(SX(x) + 1.2 * s, y - 6.2 * s); X.stroke();
      lamps.push([SX(x) + 1.2 * s, y - 6 * s, s]);
    } else if (t < 0.32) {
      X.fillStyle = PAL.trunk; X.fillRect(SX(x) - 0.12 * s, y - 2 * s, 0.24 * s, 2 * s);
      const rr_ = (1.2 + hashS(i + 3) * 1.1) * s;
      X.fillStyle = PAL.tree; X.beginPath(); X.arc(SX(x), y - 2 * s - rr_ * 0.6, rr_, 0, TAU); X.arc(SX(x) - rr_ * 0.6, y - 2 * s - rr_ * 0.2, rr_ * 0.7, 0, TAU); X.fill();
    } else if (t < 0.42) {
      const hh = (3 + hashS(i + 5) * 3) * s;
      X.fillStyle = PAL.tree; X.beginPath(); X.moveTo(SX(x), y - hh); X.lineTo(SX(x) + hh * 0.3, y); X.lineTo(SX(x) - hh * 0.3, y); X.closePath(); X.fill();
    } else if (t < 0.5) {
      const hw = 6 * s, hh = 3.4 * s, hx = SX(x) - hw / 2;
      X.fillStyle = PAL.house; X.fillRect(hx, y - hh, hw, hh);
      X.fillStyle = PAL.roof; X.beginPath(); X.moveTo(hx - 0.4 * s, y - hh); X.lineTo(hx + hw / 2, y - hh - 2 * s); X.lineTo(hx + hw + 0.4 * s, y - hh); X.closePath(); X.fill();
      X.fillStyle = night && hashS(i + 9) > 0.3 ? '#ffd27a' : mix('#101318', '#4a5a6a', amb);
      X.fillRect(hx + hw * 0.15, y - hh * 0.75, hw * 0.22, hh * 0.3); X.fillRect(hx + hw * 0.6, y - hh * 0.75, hw * 0.22, hh * 0.3);
    }
  }
  // асфальт
  band(3.0, -0.5, PAL.asph);
  // земля спереду
  X.fillStyle = PAL.ground; X.beginPath();
  xs.forEach((x, i) => i ? X.lineTo(SX(x), SY(x, -0.5)) : X.moveTo(SX(x), SY(x, -0.5)));
  X.lineTo(W + 20, H + 20); X.lineTo(-20, H + 20); X.closePath(); X.fill();
  // розмітка
  const lineAt = (off, col, wdt, dash) => {
    X.strokeStyle = col; X.lineWidth = Math.max(1, wdt * ppm);
    if (!dash) { X.beginPath(); xs.forEach((x, i) => i ? X.lineTo(SX(x), SY(x, off)) : X.moveTo(SX(x), SY(x, off))); X.stroke(); return; }
    X.beginPath();
    for (let x = Math.floor(xL / 9) * 9; x < xR; x += 9) { X.moveTo(SX(x), SY(x, off)); X.lineTo(SX(x + 3), SY(x + 3, off)); }
    X.stroke();
  };
  lineAt(-0.32, PAL.line, 0.1); lineAt(0.62, PAL.line, 0.1, true);
  lineAt(1.72, PAL.yel, 0.07); lineAt(1.82, PAL.yel, 0.07); lineAt(2.85, PAL.line, 0.08);
  // світлофори: стоп-лінія + стовп
  for (const l of World.lights) {
    if (l.x < xL - 5 || l.x > xR + 5) continue;
    X.fillStyle = PAL.line;
    X.beginPath(); X.moveTo(SX(l.x), SY(l.x, -0.4)); X.lineTo(SX(l.x + 0.5), SY(l.x + 0.5, -0.4)); X.lineTo(SX(l.x + 0.5), SY(l.x + 0.5, 1.7)); X.lineTo(SX(l.x), SY(l.x, 1.7)); X.closePath(); X.fill();
    drawLight(X, SX(l.x + 1), SY(l.x + 1, 3.1), ppm * 0.85, lightState(l));
  }
  // драг-трас: дерево, щити, фініш
  if (World.flat) drawDragDecor(X, SX, SY, xL, xR, ppm);
  // ліхтарі вночі
  if (night) {
    for (const [lx, ly, s] of lamps) {
      const gl = X.createRadialGradient(lx, ly, 1, lx, ly, 7 * s);
      gl.addColorStop(0, 'rgba(255,214,140,.55)'); gl.addColorStop(1, 'rgba(255,214,140,0)');
      X.fillStyle = gl; X.fillRect(lx - 7 * s, ly - 7 * s, 14 * s, 14 * s);
      X.fillStyle = '#ffe2a8'; X.beginPath(); X.arc(lx, ly, 0.22 * s, 0, TAU); X.fill();
    }
  }
  // машини
  const drawV = (type, col, x, len, lane, o) => {
    const xr = o.flip ? x + len : x - len;
    const ang = Math.atan(World.grade(o.flip ? x + len / 2 : x - len / 2));
    const off = typeof lane === 'number' ? LANE_OFF[lane] : lane.off, sc = typeof lane === 'number' ? LANE_SC[lane] : lane.sc;
    const sx = SX(xr), sy = SY(xr, off);
    if (night && !o.flip) {
      const fx = SX(x), fy = SY(x, off) - PROF[type].hl * ppm * sc;
      const L = 22 * ppm * sc;
      const g = X.createLinearGradient(fx, 0, fx + L, 0); g.addColorStop(0, 'rgba(255,246,200,.35)'); g.addColorStop(1, 'rgba(255,246,200,0)');
      X.fillStyle = g; X.beginPath(); X.moveTo(fx, fy - 2); X.lineTo(fx + L, fy - L * 0.12); X.lineTo(fx + L, fy + L * 0.16); X.lineTo(fx, fy + 3); X.closePath(); X.fill();
    }
    drawCar(X, type, col, sx, sy, ang, ppm * sc, Object.assign({ night, lights: night }, o));
  };
  for (const c of World.onc) if (c.x > xL - 12 && c.x < xR + 2) drawV(c.type, c.col, c.x, c.len, 2, { flip: true, rot: -c.rot });
  const pOff = { off: lerp(LANE_OFF[P.laneFrom], LANE_OFF[P.lane], P.laneT < 1 ? sstep(0, 1, P.laneT) : 1), sc: 0 };
  pOff.sc = lerp(1, 0.9, pOff.off / LANE_OFF[1]);
  const pBody = P.E.body, pCol = Game.carCol || P.E.col;
  const drawPlayer = () => drawV(pBody, pCol, P.x, P.len, pOff, { brake: Game.inp.brake > 0.05, rot: P.wheelRot || 0 });
  const drawOpp = () => { if (opp) drawV(opp.E.body, opp.E.col, opp.x, opp.len, 1, { brake: false, rot: opp.wheelRot || 0 }); };
  for (const c of World.cars) if (c.lane === 1 && c.x > xL - 2 && c.x - c.len < xR) drawV(c.type, c.col, c.x, c.len, 1, { brake: c.br, rot: c.rot });
  drawOpp();
  if (pOff.off > 0.57) drawPlayer();
  for (const c of World.cars) if (c.lane === 0 && c.x > xL - 2 && c.x - c.len < xR) drawV(c.type, c.col, c.x, c.len, 0, { brake: c.br, rot: c.rot });
  if (pOff.off <= 0.57) drawPlayer();
  // дим від пробуксовки
  for (const s of World.smoke) {
    const a = clamp(s.life, 0, 1) * 0.35;
    X.fillStyle = `rgba(210,212,218,${a})`;
    X.beginPath(); X.arc(SX(s.x), SY(s.x, s.off) - s.y * ppm, s.r * ppm, 0, TAU); X.fill();
  }
  // відстань до авто попереду
  if (!World.flat && P.laneT >= 1) {
    let lead = null;
    for (const c of World.cars) if (c.lane === P.lane && c.x - c.len > P.x - 0.5 && (!lead || c.x < lead.x)) lead = c;
    if (lead) {
      const gap = lead.x - lead.len - P.x;
      if (gap < 30) {
        const off = LANE_OFF[P.lane], y = SY(P.x, off) - 1.2 * ppm, x1 = SX(P.x) + 3, x2 = SX(lead.x - lead.len) - 3;
        X.strokeStyle = gap < 3 ? '#ff6b5a' : '#ffd98a'; X.lineWidth = 2;
        X.beginPath(); X.moveTo(x1, y); X.lineTo(x2, y); X.moveTo(x2, y - 6); X.lineTo(x2, y + 6); X.stroke();
        X.fillStyle = X.strokeStyle; X.font = `700 ${clamp(ppm * 0.75, 12, 17)}px system-ui`; X.textAlign = 'center'; X.textBaseline = 'bottom';
        X.fillText(gap.toFixed(1) + ' m', (x1 + x2) / 2, y - 4);
      }
    }
  }
  X.restore();
}
function drawLight(X, x, y, s, st) {
  X.strokeStyle = '#3d4148'; X.lineWidth = Math.max(2, 0.14 * s);
  X.beginPath(); X.moveTo(x, y); X.lineTo(x, y - 3.4 * s); X.stroke();
  const w = 0.62 * s, h = 1.6 * s, hx = x - w / 2, hy = y - 3.4 * s - h;
  rr(X, hx, hy, w, h, 0.15 * s); X.fillStyle = '#16181c'; X.fill();
  const cols = [['r', '#ff2b2b'], ['y', '#ffc21a'], ['g', '#2ee06a']];
  cols.forEach(([k, c], i) => {
    const cy = hy + h * (0.2 + 0.3 * i), on = st === k;
    if (on) { X.shadowColor = c; X.shadowBlur = 0.9 * s; }
    X.fillStyle = on ? c : '#2a2d33'; X.beginPath(); X.arc(x, cy, 0.2 * s, 0, TAU); X.fill(); X.shadowBlur = 0;
  });
}
function drawDragDecor(X, SX, SY, xL, xR, ppm) {
  const D = Game.D;
  // дерево старту
  const tx = -3;
  if (tx > xL - 5 && tx < xR) {
    const x = SX(tx), y = SY(tx, 3.1), s = ppm * 0.85;
    X.strokeStyle = '#3d4148'; X.lineWidth = Math.max(2, 0.16 * s); X.beginPath(); X.moveTo(x, y); X.lineTo(x, y - 2.2 * s); X.stroke();
    rr(X, x - 0.4 * s, y - 6.2 * s, 0.8 * s, 4.1 * s, 0.15 * s); X.fillStyle = '#121418'; X.fill();
    const t = D.tree, st = D.st;
    const lamps = [
      ['#ffc21a', st === 'tree' && t >= 0.5 || st === 'run'], ['#ffc21a', st === 'tree' && t >= 1.0 || st === 'run'], ['#ffc21a', st === 'tree' && t >= 1.5 || st === 'run'],
      ['#2ee06a', (st === 'run' || st === 'done') && !D.foul], ['#ff2b2b', D.foul]
    ];
    lamps.forEach(([c, on], i) => {
      const cy = y - 5.7 * s + i * 0.78 * s;
      if (on) { X.shadowColor = c; X.shadowBlur = s; }
      X.fillStyle = on ? c : '#2a2d33'; X.beginPath(); X.arc(x, cy, 0.25 * s, 0, TAU); X.fill(); X.shadowBlur = 0;
    });
  }
  // старт і фініш
  for (const lx of [0, S.dist]) {
    if (lx < xL - 2 || lx > xR + 2) continue;
    const n = 8;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      X.fillStyle = (i + j) % 2 ? '#111' : '#f2f2f2';
      if (lx === 0 && j === 1) continue;
      const o1 = -0.45 + i * 2.15 / n, o2 = o1 + 2.15 / n, x1 = lx + j * 0.5, x2 = x1 + 0.5;
      X.beginPath(); X.moveTo(SX(x1), SY(x1, o1)); X.lineTo(SX(x2), SY(x2, o1)); X.lineTo(SX(x2), SY(x2, o2)); X.lineTo(SX(x1), SY(x1, o2)); X.closePath(); X.fill();
    }
    if (lx > 0) {
      const x = SX(lx), y = SY(lx, 3.2), s = ppm * 0.85;
      X.fillStyle = '#3d4148'; X.fillRect(x - 0.1 * s, y - 5 * s, 0.2 * s, 5 * s);
      X.fillStyle = '#fff'; X.fillRect(x - 0.1 * s, y - 5.6 * s, 3 * s, 0.9 * s);
      X.fillStyle = '#111'; for (let k = 0; k < 6; k++) X.fillRect(x - 0.1 * s + k * 0.5 * s, y - 5.6 * s + (k % 2) * 0.45 * s, 0.5 * s, 0.45 * s);
    }
  }
  // щити з відстанню
  for (let d = 50; d < S.dist; d += 50) {
    if (d < xL || d > xR) continue;
    const x = SX(d), y = SY(d, 3.3), s = ppm * 0.85;
    X.fillStyle = '#3d4148'; X.fillRect(x - 0.06 * s, y - 2 * s, 0.12 * s, 2 * s);
    X.fillStyle = '#f2c230'; X.fillRect(x - 0.8 * s, y - 2.8 * s, 1.6 * s, 0.9 * s);
    X.fillStyle = '#111'; X.font = `800 ${0.6 * s}px system-ui`; X.textAlign = 'center'; X.textBaseline = 'middle'; X.fillText(d, x, y - 2.35 * s);
  }
}

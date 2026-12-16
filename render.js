'use strict';
/* =========================================================
   МАЛЮВАННЯ: сцена, авто, приладова панель, діно-графік
   ========================================================= */
function rr(X, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  X.beginPath(); X.moveTo(x + r, y); X.arcTo(x + w, y, x + w, y + h, r); X.arcTo(x + w, y + h, x, y + h, r);
  X.arcTo(x, y + h, x, y, r); X.arcTo(x, y, x + w, y, r); X.closePath();
}
function poly(X, pts) { X.beginPath(); X.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) X.lineTo(pts[i][0], pts[i][1]); X.closePath(); }

/* ---------- кольори ---------- */
const _hexC = {};
function hex(h) { if (_hexC[h]) return _hexC[h]; const n = parseInt(h.slice(1), 16); return (_hexC[h] = [n >> 16 & 255, n >> 8 & 255, n & 255]); }
function mix(a, b, t) { const A = hex(a), B = hex(b); return `rgb(${A[0] + (B[0] - A[0]) * t | 0},${A[1] + (B[1] - A[1]) * t | 0},${A[2] + (B[2] - A[2]) * t | 0})`; }
function shade(col, k) { const A = hex(col); return `rgb(${A[0] * k | 0},${A[1] * k | 0},${A[2] * k | 0})`; }

// час доби: t, небо верх, небо низ, далекі гори, ближні гори, земля, освітленість
const SKY = [
  [0.00, '#03050c', '#10162c', '#0c1020', '#080b14', '#07080c', 0.12],
  [0.20, '#0b1030', '#2a2450', '#1a1830', '#110f1e', '#0b0b10', 0.22],
  [0.26, '#41508f', '#f0a070', '#5a4870', '#3a2e4c', '#16141a', 0.6],
  [0.33, '#3d7fd8', '#b6dcf5', '#7d97b4', '#4b6a58', '#1f2a20', 1],
  [0.68, '#3a78cf', '#a8d0ef', '#7d97b4', '#4b6a58', '#1f2a20', 1],
  [0.75, '#3a2150', '#e98a5e', '#6a3a5e', '#4a2742', '#1a1218', 0.62],
  [0.82, '#1a1638', '#5a3555', '#2a1f3a', '#1a1426', '#0e0b10', 0.32],
  [1.00, '#03050c', '#10162c', '#0c1020', '#080b14', '#07080c', 0.12]
];
const PAL = {};
function updPal(t) {
  let i = 0; while (i < SKY.length - 2 && SKY[i + 1][0] <= t) i++;
  const a = SKY[i], b = SKY[i + 1], k = sstep(a[0], b[0], t);
  PAL.top = mix(a[1], b[1], k); PAL.bot = mix(a[2], b[2], k); PAL.far = mix(a[3], b[3], k);
  PAL.near = mix(a[4], b[4], k); PAL.ground = mix(a[5], b[5], k); PAL.amb = lerp(a[6], b[6], k);
  const am = PAL.amb;
  PAL.asph = mix('#101216', '#3a3d44', am); PAL.grass = mix('#080c09', '#2c4a2a', am);
  PAL.tree = mix('#070b08', '#2f6b3a', am); PAL.trunk = mix('#0a0807', '#4a3426', am);
  PAL.house = mix('#0c0c10', '#b9a58c', am); PAL.roof = mix('#0b0909', '#7a3b2e', am);
  PAL.line = mix('#5c6068', '#e8e8e8', am); PAL.yel = mix('#6b5a1c', '#f2c230', am);
  PAL.night = am < 0.45;
}
const STARS = Array.from({ length: 90 }, () => [Math.random(), Math.random(), Math.random() < 0.15 ? 2 : 1]);

/* ---------- авто ---------- */
function wheel(X, x, r, rot) {
  X.fillStyle = '#0d0e10'; X.beginPath(); X.arc(x, r, r, 0, TAU); X.fill();
  X.fillStyle = '#8d939c'; X.beginPath(); X.arc(x, r, r * 0.62, 0, TAU); X.fill();
  X.strokeStyle = '#3a3e45'; X.lineWidth = r * 0.12;
  for (let i = 0; i < 5; i++) { const a = -rot + i * TAU / 5; X.beginPath(); X.moveTo(x, r); X.lineTo(x + Math.cos(a) * r * 0.58, r + Math.sin(a) * r * 0.58); X.stroke(); }
  X.fillStyle = '#2a2d33'; X.beginPath(); X.arc(x, r, r * 0.16, 0, TAU); X.fill();
}
function drawBike(X, col, o, P) {
  const r = P.r;
  wheel(X, .35, r, o.rot || 0); wheel(X, 1.75, r, o.rot || 0);
  X.strokeStyle = '#2b2e33'; X.lineWidth = 0.07; X.lineCap = 'round';
  X.beginPath(); X.moveTo(.35, r); X.lineTo(.95, .75); X.lineTo(1.5, 1.0); X.lineTo(1.75, r); X.stroke();
  X.fillStyle = col; poly(X, [[.55, .62], [.8, .95], [1.25, 1.05], [1.6, 1.15], [1.85, .9], [1.6, .6], [1.0, .55]]); X.fill();
  X.fillStyle = '#16181b'; poly(X, [[.45, .9], [.95, .95], [1.0, 1.0], [.5, 1.0]]); X.fill();
  // вершник
  X.strokeStyle = '#1b1d22'; X.lineWidth = 0.17;
  X.beginPath(); X.moveTo(.75, 1.0); X.lineTo(1.15, 1.35); X.stroke();
  X.lineWidth = 0.11; X.beginPath(); X.moveTo(1.15, 1.32); X.lineTo(1.5, 1.12); X.stroke();
  X.beginPath(); X.moveTo(.78, .98); X.lineTo(1.05, .72); X.lineTo(.95, .48); X.stroke();
  X.fillStyle = col; X.beginPath(); X.arc(1.27, 1.5, 0.15, 0, TAU); X.fill();
  X.fillStyle = '#0c0f14'; X.beginPath(); X.arc(1.33, 1.51, 0.08, -0.6, 0.9); X.fill();
  X.fillStyle = o.brake ? '#ff2a2a' : '#8a1414'; X.fillRect(.32, .88, .1, .07);
}
function drawCar(X, type, col, sx, sy, ang, s, o = {}) {
  const P = PROF[type];
  X.save(); X.translate(sx, sy); X.rotate(-ang);
  if (o.flip) X.scale(-s, -s); else X.scale(s, -s);
  X.fillStyle = 'rgba(0,0,0,.35)'; X.beginPath(); X.ellipse(P.L / 2, 0.02, P.L * 0.5, 0.1, 0, 0, TAU); X.fill();
  if (P.bike) { drawBike(X, col, o, P); X.restore(); return; }
  poly(X, P.b); X.fillStyle = col; X.fill();
  const top = P.b.reduce((m, p) => Math.max(m, p[1]), 0);
  const gr = X.createLinearGradient(0, 0, 0, top);
  gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(.4, 'rgba(0,0,0,0)'); gr.addColorStop(.75, 'rgba(255,255,255,.13)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  X.fillStyle = gr; X.fill();
  if (P.stripe) { X.fillStyle = 'rgba(255,255,255,.85)'; X.fillRect(0.2, .68, P.L - 0.3, .06); X.fillRect(0.2, .58, P.L - 0.3, .04); }
  if (P.w) {
    poly(X, P.w); X.fillStyle = o.night ? '#090c12' : '#1b2633'; X.fill();
    X.fillStyle = 'rgba(170,210,255,.13)'; const w = P.w; X.beginPath(); X.moveTo(w[1][0], w[1][1]); X.lineTo(lerp(w[1][0], w[2][0], .35), w[2][1]); X.lineTo(lerp(w[0][0], w[w.length - 1][0], .2), w[0][1]); X.closePath(); X.fill();
  }
  if (P.formula) {
    X.fillStyle = '#16181c'; X.fillRect(0, .55, .35, .4); X.fillStyle = col; X.fillRect(-.02, .88, .45, .1);
    X.fillStyle = '#16181c'; X.fillRect(P.L - .5, .08, .55, .07);
    X.fillStyle = '#ffd400'; X.beginPath(); X.arc(2.35, .98, .14, 0, TAU); X.fill();
  }
  if (P.wing) { X.fillStyle = shade(col, .55); X.fillRect(.05, P.tl + .25, .5, .06); X.fillRect(.2, P.tl, .06, .27); }
  if (P.duck) { X.fillStyle = shade(col, .7); poly(X, [[0, .72], [.05, .82], [.5, .86], [.35, .76]]); X.fill(); }
  if (P.radial) {
    X.fillStyle = '#4a4d52'; X.beginPath(); X.arc(P.L - .05, .95, .42, 0, TAU); X.fill();
    X.fillStyle = '#2a2c30'; for (let i = 0; i < 9; i++) { const a = i * TAU / 9; X.beginPath(); X.arc(P.L - .05 + Math.cos(a) * .32, .95 + Math.sin(a) * .32, .09, 0, TAU); X.fill(); }
  }
  X.fillStyle = o.brake ? '#ff2a2a' : '#7d1313'; X.fillRect(-0.03, P.tl - 0.08, 0.1, 0.16);
  X.fillStyle = o.lights ? '#fffbe0' : '#cfd2c8'; X.fillRect(P.L - 0.08, P.hl - 0.06, 0.1, 0.12);
  for (const wx of P.wh) wheel(X, wx, P.r, o.rot || 0);
  X.restore();
}

/* ---------- приладові шкали ---------- */
const dialCache = new Map();
const A0 = 0.75 * Math.PI, A1 = 2.25 * Math.PI;
function dialAng(v, o) { return A0 + clamp((v - o.min) / (o.max - o.min), 0, 1.02) * (A1 - A0); }
function dialFace(o) {
  const key = o.key + '|' + Math.round(o.R) + '|' + DPR;
  let c = dialCache.get(key);
  if (c) return c;
  if (dialCache.size > 60) dialCache.clear();
  const R = o.R, pad = R * 1.18, sz = Math.ceil(pad * 2 * DPR);
  c = document.createElement('canvas'); c.width = c.height = sz;
  const X = c.getContext('2d'); X.scale(DPR, DPR);
  const cx = pad, cy = pad;
  // хромований обідок
  const bz = X.createLinearGradient(0, cy - R * 1.1, 0, cy + R * 1.1);
  bz.addColorStop(0, '#eef1f5'); bz.addColorStop(.35, '#6d727a'); bz.addColorStop(.6, '#2a2d33'); bz.addColorStop(1, '#aeb4bc');
  X.fillStyle = bz; X.beginPath(); X.arc(cx, cy, R * 1.1, 0, TAU); X.fill();
  X.fillStyle = '#050607'; X.beginPath(); X.arc(cx, cy, R * 1.02, 0, TAU); X.fill();
  const fc = X.createRadialGradient(cx, cy - R * .3, R * .1, cx, cy, R);
  fc.addColorStop(0, '#262a31'); fc.addColorStop(1, '#0a0b0e');
  X.fillStyle = fc; X.beginPath(); X.arc(cx, cy, R, 0, TAU); X.fill();
  // червона зона
  if (o.red != null) {
    X.strokeStyle = '#d4202c'; X.lineWidth = R * 0.075;
    X.beginPath(); X.arc(cx, cy, R * 0.865, dialAng(o.red, o), A1); X.stroke();
  }
  if (o.blue != null) {
    X.strokeStyle = '#2f7de1'; X.lineWidth = R * 0.075;
    X.beginPath(); X.arc(cx, cy, R * 0.865, A0, dialAng(o.blue, o)); X.stroke();
  }
  // поділки
  const span = o.max - o.min, nMaj = Math.round(span / o.step), sub = o.minor || 5;
  X.lineCap = 'butt';
  for (let i = 0; i <= nMaj * sub; i++) {
    const v = o.min + i * o.step / sub; if (v > o.max + 1e-6) break;
    const a = dialAng(v, o), maj = i % sub === 0, half = sub % 2 === 0 && i % (sub / 2) === 0;
    const r0 = maj ? R * 0.74 : half ? R * 0.8 : R * 0.84;
    X.strokeStyle = (o.red != null && v >= o.red) ? '#ff5a5a' : '#eef1f4';
    X.lineWidth = maj ? Math.max(2, R * 0.03) : Math.max(1, R * 0.012);
    X.beginPath(); X.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); X.lineTo(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92); X.stroke();
    if (maj) {
      X.fillStyle = (o.red != null && v >= o.red) ? '#ff5a5a' : '#f3f5f7';
      X.font = `600 ${Math.max(8, R * (o.small ? 0.2 : 0.17))}px system-ui,-apple-system,sans-serif`;
      X.textAlign = 'center'; X.textBaseline = 'middle';
      X.fillText(o.fmt ? o.fmt(v) : String(v), cx + Math.cos(a) * R * 0.58, cy + Math.sin(a) * R * 0.58);
    }
  }
  X.fillStyle = '#8f98a3'; X.font = `500 ${Math.max(7, R * 0.095)}px system-ui,sans-serif`; X.textAlign = 'center';
  if (o.sub) X.fillText(o.sub, cx, cy - R * 0.3);
  if (o.title) { X.fillStyle = '#c9cfd6'; X.font = `700 ${Math.max(7, R * 0.15)}px system-ui,sans-serif`; X.fillText(o.title, cx, cy + R * 0.8); }
  c._pad = pad;
  dialCache.set(key, c);
  return c;
}
function needle(X, cx, cy, R, a, col = '#ff4a1c', thin) {
  X.save(); X.translate(cx, cy); X.rotate(a);
  X.shadowColor = col; X.shadowBlur = R * 0.1; X.fillStyle = col;
  const w = thin ? 0.02 : 0.03;
  X.beginPath(); X.moveTo(-R * 0.18, -R * w); X.lineTo(R * 0.88, -R * 0.007); X.lineTo(R * 0.88, R * 0.007); X.lineTo(-R * 0.18, R * w); X.closePath(); X.fill();
  X.restore();
  const cg = X.createRadialGradient(cx - R * .03, cy - R * .03, 1, cx, cy, R * 0.11);
  cg.addColorStop(0, '#6b717a'); cg.addColorStop(1, '#141619');
  X.fillStyle = cg; X.beginPath(); X.arc(cx, cy, R * 0.1, 0, TAU); X.fill();
}
function drawDial(X, cx, cy, o, val) {
  const f = dialFace(o);
  X.drawImage(f, cx - f._pad, cy - f._pad, f.width / DPR, f.height / DPR);
  needle(X, cx, cy, o.R, dialAng(val, o), o.ncol, o.small);
}
function miniGauge(X, cx, cy, r, frac, l0, l1, warnHi) {
  X.strokeStyle = '#3b4048'; X.lineWidth = Math.max(2, r * 0.09);
  X.beginPath(); X.arc(cx, cy, r, 1.2 * Math.PI, 1.8 * Math.PI); X.stroke();
  if (warnHi) { X.strokeStyle = '#d4202c'; X.beginPath(); X.arc(cx, cy, r, 1.68 * Math.PI, 1.8 * Math.PI); X.stroke(); }
  X.fillStyle = '#9aa3ad'; X.font = `600 ${Math.max(7, r * 0.32)}px system-ui,sans-serif`; X.textAlign = 'center'; X.textBaseline = 'middle';
  X.fillText(l0, cx + Math.cos(1.2 * Math.PI) * r * 1.28, cy + Math.sin(1.2 * Math.PI) * r * 1.05);
  X.fillText(l1, cx + Math.cos(1.8 * Math.PI) * r * 1.28, cy + Math.sin(1.8 * Math.PI) * r * 1.05);
  const a = (1.2 + 0.6 * clamp(frac, 0, 1)) * Math.PI;
  X.strokeStyle = '#ff5a1f'; X.lineWidth = Math.max(1.5, r * 0.07);
  X.beginPath(); X.moveTo(cx, cy); X.lineTo(cx + Math.cos(a) * r * 1.05, cy + Math.sin(a) * r * 1.05); X.stroke();
}

/* ---------- контрольні лампи ---------- */
function lamp(X, kind, x, y, s, on, col) {
  X.save(); X.translate(x, y);
  const c = on ? col : '#1e2228';
  X.strokeStyle = c; X.fillStyle = c; X.lineWidth = Math.max(1.2, s * 0.1); X.lineJoin = 'round';
  if (on) { X.shadowColor = col; X.shadowBlur = s * 0.6; }
  const h = s / 2;
  if (kind === 'bat') { X.strokeRect(-h, -h * .55, s, s * .62); X.fillRect(-h * .7, -h * .8, s * .18, s * .12); X.fillRect(h * .35, -h * .8, s * .18, s * .12); X.fillRect(-h * .6, -h * .1, s * .2, s * .07); X.fillRect(h * .25, -h * .1, s * .22, s * .07); X.fillRect(h * .32, -h * .27, s * .07, s * .22); }
  else if (kind === 'oil') { X.beginPath(); X.moveTo(-h, -h * .1); X.lineTo(-h * .2, -h * .1); X.lineTo(h * .2, -h * .45); X.lineTo(h, -h * .45); X.lineTo(h * .4, h * .35); X.lineTo(-h * .6, h * .35); X.closePath(); X.stroke(); X.beginPath(); X.arc(h * .9, h * .1, s * .07, 0, TAU); X.fill(); }
  else if (kind === 'eng') { X.beginPath(); X.moveTo(-h * .8, -h * .3); X.lineTo(-h * .3, -h * .3); X.lineTo(-h * .3, -h * .55); X.lineTo(h * .3, -h * .55); X.lineTo(h * .3, -h * .3); X.lineTo(h * .6, -h * .3); X.lineTo(h * .6, -h * .05); X.lineTo(h, -h * .05); X.lineTo(h, h * .4); X.lineTo(-h * .8, h * .4); X.closePath(); X.stroke(); }
  else if (kind === 'brk') { X.beginPath(); X.arc(0, 0, h * .62, 0, TAU); X.stroke(); X.beginPath(); X.arc(0, 0, h * .95, -0.7, 0.7); X.stroke(); X.beginPath(); X.arc(0, 0, h * .95, Math.PI - 0.7, Math.PI + 0.7); X.stroke(); X.fillRect(-s * .05, -h * .4, s * .1, h * .5); X.fillRect(-s * .05, h * .22, s * .1, s * .09); }
  else if (kind === 'tcs') { X.strokeRect(-h * .6, -h * .6, s * .6, s * .45); X.beginPath(); X.moveTo(-h * .7, h * .3); X.quadraticCurveTo(-h * .4, h * .1, -h * .2, h * .5); X.moveTo(h * .1, h * .3); X.quadraticCurveTo(h * .4, h * .1, h * .6, h * .5); X.stroke(); }
  else if (kind === 'beam') { X.beginPath(); X.moveTo(-h * .1, -h * .5); X.quadraticCurveTo(-h * .9, 0, -h * .1, h * .5); X.closePath(); X.stroke(); for (let i = -1; i <= 1; i++) { X.beginPath(); X.moveTo(h * .15, i * h * .35); X.lineTo(h * .9, i * h * .35); X.stroke(); } }
  X.restore();
}

/* ---------- шкали поточного двигуна ---------- */
function tachOpts(R) {
  const E = Game.E;
  let max = Math.ceil((E.lim + (E.lim < 4000 ? 200 : 400)) / 1000) * 1000, step, sub, fmt, lab;
  if (max <= 4000) { max = Math.ceil((E.lim + 150) / 500) * 500; step = 500; sub = 5; fmt = v => v / 100; lab = '×100 r/min'; }
  else if (max <= 10000) { step = 1000; sub = 4; fmt = v => v / 1000; lab = '×1000 r/min'; }
  else { max = Math.ceil(max / 2000) * 2000; step = 2000; sub = 4; fmt = v => v / 1000; lab = '×1000 r/min'; }
  return { key: 'tach' + E.id, R, min: 0, max, step, minor: sub, red: E.red, fmt, sub: lab };
}
function speedOpts(R) {
  const E = Game.E, k = S.units === 'mph' ? 2.23694 : 3.6;
  const vm = E.vmax / 3.6 * k * 1.1;
  const lim = R < 110 ? 8 : 12;
  let step = [10, 20, 40, 50, 60, 80, 100].find(s => vm / s <= lim) || 100;
  const max = Math.ceil(vm / step) * step;
  return { key: 'spd' + E.id + S.units + lim, R, min: 0, max, step, minor: step === 50 ? 5 : 4, sub: S.units === 'mph' ? 'mph' : 'km/h' };
}

/* ---------- компактна панель (Дорога / Дрег) ---------- */
function drawCluster(X, x0, y0, W, H) {
  const P = Game.P, E = Game.E, CL = Game.CL;
  const bg = X.createLinearGradient(0, y0, 0, y0 + H);
  bg.addColorStop(0, '#0d0f13'); bg.addColorStop(1, '#040506');
  X.fillStyle = bg; X.fillRect(x0, y0, W, H);
  // козирок панелі
  X.fillStyle = '#16191f'; X.beginPath(); X.moveTo(0, y0); X.lineTo(W, y0); X.lineTo(W, y0 + 6); X.quadraticCurveTo(W / 2, y0 + 16, 0, y0 + 6); X.closePath(); X.fill();
  const cw = Math.max(W * 0.2, 70);
  const R = Math.min(H * 0.42, (W - cw - 24) / 4.35);
  const cy = y0 + H * 0.52;
  const lx = W / 2 - cw / 2 - R * 1.12, rx = W / 2 + cw / 2 + R * 1.12;
  const to = tachOpts(R), so = speedOpts(R);
  const sweep = CL.sweep > 0 ? Math.sin(clamp(1 - CL.sweep / 1.6, 0, 1) * Math.PI) : 0;
  const tv = sweep ? sweep * to.max : CL.rpm, sv = sweep ? sweep * so.max : CL.spd;
  drawDial(X, lx, cy, to, tv);
  drawDial(X, rx, cy, so, sv);
  // цифрова швидкість
  X.textAlign = 'center'; X.textBaseline = 'middle';
  X.fillStyle = '#f2f4f7'; X.font = `700 ${R * 0.24}px system-ui,sans-serif`;
  X.fillText(Math.round(Math.abs(P.v) * (S.units === 'mph' ? 2.23694 : 3.6)), rx, cy + R * 0.38);
  // наддув / тиск
  if (E.turbo || E.sc) {
    const b = P.boost * E.boostBar;
    X.fillStyle = '#9aa3ad'; X.font = `600 ${R * 0.1}px system-ui,sans-serif`; X.fillText('BOOST', lx, cy + R * 0.3);
    X.fillStyle = '#f2f4f7'; X.font = `700 ${R * 0.15}px system-ui,sans-serif`; X.fillText(b.toFixed(1) + ' bar', lx, cy + R * 0.45);
  }
  miniGauge(X, lx, cy + R * 0.98, R * 0.3, (P.temp - 40) / 90, 'C', 'H', true);
  miniGauge(X, rx, cy + R * 0.98, R * 0.3, P.fuel, 'E', 'F');
  // центральний блок
  const cx = W / 2;
  // вогні перемикання
  const n = 8, ls = Math.min(cw / (n + 1), 10), ly = y0 + H * 0.12;
  const sStart = E.red - (E.red - E.idle) * 0.22, rpm = P.rpm;
  const flash = rpm >= E.red && (performance.now() / 70 | 0) % 2;
  for (let i = 0; i < n; i++) {
    const th = sStart + (E.red - sStart) * i / (n - 1);
    const col = i < 3 ? '#2ee06a' : i < 6 ? '#ffc21a' : '#ff2b2b';
    const lit = P.on && rpm >= th && !(rpm >= E.red && !flash);
    X.fillStyle = lit ? (rpm >= E.red ? '#4aa3ff' : col) : '#1a1d22';
    if (lit) { X.shadowColor = X.fillStyle; X.shadowBlur = 6; }
    X.beginPath(); X.arc(cx - (n - 1) / 2 * ls + i * ls, ly, ls * 0.36, 0, TAU); X.fill();
    X.shadowBlur = 0;
  }
  // передача
  const gw = cw * 0.66, gh = Math.min(H * 0.34, gw * 1.05), gy = y0 + H * 0.2;
  rr(X, cx - gw / 2, gy, gw, gh, 8); X.fillStyle = '#07090b'; X.fill(); X.strokeStyle = '#262a31'; X.lineWidth = 1.5; X.stroke();
  let gtxt = P.gear ? String(P.gear) : 'N';
  if (S.trans === 'auto') gtxt = P.gear ? 'D' + P.gear : 'N';
  X.fillStyle = '#ffb547'; X.shadowColor = '#ff9a1a'; X.shadowBlur = 10;
  X.font = `800 ${gh * (gtxt.length > 1 ? 0.5 : 0.72)}px system-ui,sans-serif`;
  X.fillText(gtxt, cx, gy + gh * 0.54); X.shadowBlur = 0;
  if (P.on && P.gear > 0 && P.gear < 6 && rpm > E.red * 0.9) { X.fillStyle = '#ffb547'; X.font = `800 ${gh * 0.26}px system-ui`; X.fillText('▲', cx + gw * 0.36, gy + gh * 0.2); }
  // одометр
  X.fillStyle = '#7f8894'; X.font = `600 ${Math.max(8, cw * 0.1)}px ui-monospace,Menlo,monospace`;
  const odo = S.units === 'mph' ? S.odo * 0.621 : S.odo;
  X.fillText(String(Math.floor(odo)).padStart(6, '0') + (S.units === 'mph' ? ' mi' : ' km'), cx, gy + gh + H * 0.08);
  // лампи
  const s = Math.min(cw / 4.2, 15), ly2 = y0 + H * 0.78;
  const blink = (performance.now() / 300 | 0) % 2;
  const L = [
    ['bat', !P.on, '#ff3b30'], ['oil', !P.on, '#ff3b30'], ['eng', !P.on || CL.cel > 0, '#ffb020'],
    ['brk', Game.inp.brake > 0.05 && !P.on, '#ff3b30'], ['tcs', P.slipAmt > 0.2 && blink, '#ffb020'], ['beam', PAL.night, '#3ddc84']
  ];
  for (let i = 0; i < 6; i++) {
    const col = i % 3, row = i / 3 | 0;
    lamp(X, L[i][0], cx + (col - 1) * s * 1.35, ly2 + row * s * 1.3 - s * 0.4, s, L[i][1], L[i][2]);
  }
}

/* ---------- великий режим «Прилади» ---------- */
function drawGauges(X, W, H) {
  const P = Game.P, E = Game.E, CL = Game.CL;
  const bg = X.createRadialGradient(W / 2, H * 0.3, 10, W / 2, H * 0.4, Math.max(W, H));
  bg.addColorStop(0, '#15181d'); bg.addColorStop(1, '#030405');
  X.fillStyle = bg; X.fillRect(0, 0, W, H);
  // карбон
  X.globalAlpha = 0.05; X.fillStyle = '#fff';
  for (let y = 0; y < H; y += 6) for (let x = (y / 6 % 2) * 3; x < W; x += 6) X.fillRect(x, y, 3, 3);
  X.globalAlpha = 1;
  const R = Math.min(W * 0.215, H * 0.21);
  const y1 = R * 1.22 + 4;
  Game.ignPos = [W / 2, y1 + R * 0.92];
  const sweep = CL.sweep > 0 ? Math.sin(clamp(1 - CL.sweep / 1.6, 0, 1) * Math.PI) : 0;
  const to = tachOpts(R), so = speedOpts(R);
  drawDial(X, W * 0.265, y1, to, sweep ? sweep * to.max : CL.rpm);
  drawDial(X, W * 0.735, y1, so, sweep ? sweep * so.max : CL.spd);
  X.textAlign = 'center'; X.textBaseline = 'middle';
  X.fillStyle = '#f2f4f7'; X.font = `700 ${R * 0.24}px system-ui,sans-serif`;
  X.fillText(Math.round(Math.abs(P.v) * (S.units === 'mph' ? 2.23694 : 3.6)), W * 0.735, y1 + R * 0.38);
  let gtxt = P.gear ? String(P.gear) : 'N'; if (S.trans === 'auto') gtxt = P.gear ? 'D' + P.gear : 'N';
  X.fillStyle = '#ffb547'; X.shadowColor = '#ff9a1a'; X.shadowBlur = 10; X.font = `800 ${R * 0.34}px system-ui`;
  X.fillText(gtxt, W * 0.265, y1 + R * 0.4); X.shadowBlur = 0;
  // малі шкали
  const r2 = Math.min(W * 0.1, H * 0.085);
  const y2 = y1 + R * 1.18 + r2 * 1.2;
  const mapv = (E.turbo || E.sc) ? P.boost * E.boostBar - (1 - P.thrEff) * 0.7 * (1 - P.boost) : -(1 - P.thrEff) * 0.75;
  const small = [
    [{ key: 'bst' + E.boostBar, R: r2, min: -1, max: E.boostBar > 1.5 ? 3 : 2, step: 1, minor: 4, fmt: v => v, title: 'BOOST', small: 1, ncol: '#ff4a1c' }, P.on ? mapv : 0],
    [{ key: 'wtr', R: r2, min: 40, max: 130, step: 30, minor: 3, red: 115, title: '°C ВОДА', small: 1, blue: 60 }, P.temp],
    [{ key: 'oilt', R: r2, min: 50, max: 150, step: 25, minor: 5, red: 130, title: '°C МАСЛО', small: 1 }, P.oilT],
    [{ key: 'oilp', R: r2, min: 0, max: 8, step: 2, minor: 4, title: 'BAR МАСЛО', small: 1 }, P.on ? 1.2 + 4.6 * P.rpm / E.red : 0]
  ];
  small.forEach((s, i) => drawDial(X, W * (0.125 + 0.25 * i), y2, s[0], sweep ? s[0].min + sweep * (s[0].max - s[0].min) : s[1]));
  // діно-графік
  const gy = y2 + r2 * 1.35 + 6, gh = H - gy - 6;
  if (gh > 70) drawDyno(X, 10, gy, W - 20, gh);
}
function drawDyno(X, x, y, w, h) {
  const P = Game.P, E = Game.E;
  rr(X, x, y, w, h, 12); X.fillStyle = 'rgba(10,12,15,.85)'; X.fill(); X.strokeStyle = '#242830'; X.lineWidth = 1; X.stroke();
  const pl = x + 34, pr = x + w - 34, pt = y + 30, pb = y + h - 18;
  const r0 = E.curve[0][0], r1 = E.curve[E.curve.length - 1][0];
  const tMax = E.Tmax * 1.15, pMax = E.Pmax * 1.15;
  const px = r => pl + (r - r0) / (r1 - r0) * (pr - pl);
  X.strokeStyle = '#1d2128'; X.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const yy = pb - (pb - pt) * i / 4; X.beginPath(); X.moveTo(pl, yy); X.lineTo(pr, yy); X.stroke(); }
  X.fillStyle = '#5c6470'; X.font = '600 9px system-ui'; X.textAlign = 'center'; X.textBaseline = 'top';
  const stepR = E.lim > 10000 ? 4000 : E.lim > 5000 ? 2000 : 1000;
  for (let r = Math.ceil(r0 / stepR) * stepR; r <= r1; r += stepR) X.fillText((r / 1000) + 'k', px(r), pb + 4);
  if (E.red < r1) { X.fillStyle = 'rgba(212,32,44,.12)'; X.fillRect(px(E.red), pt, pr - px(E.red), pb - pt); }
  const curve = (idx, max, col) => {
    X.strokeStyle = col; X.lineWidth = 2; X.beginPath();
    E.curve.forEach((c, i) => { const yy = pb - c[idx] / max * (pb - pt); i ? X.lineTo(px(c[0]), yy) : X.moveTo(px(c[0]), yy); });
    X.stroke();
  };
  curve(1, tMax, '#ff8a2a'); curve(2, pMax, '#46a6ff');
  const rpm = clamp(P.rpm, r0, r1);
  X.strokeStyle = 'rgba(255,255,255,.35)'; X.setLineDash([3, 3]); X.beginPath(); X.moveTo(px(rpm), pt); X.lineTo(px(rpm), pb); X.stroke(); X.setLineDash([]);
  const Tnow = P.Te, Pnow = P.Te * P.rpm * TAU / 60;
  X.fillStyle = '#ff8a2a'; X.beginPath(); X.arc(px(rpm), pb - clamp(Tnow / tMax, 0, 1) * (pb - pt), 4, 0, TAU); X.fill();
  X.fillStyle = '#46a6ff'; X.beginPath(); X.arc(px(rpm), pb - clamp(Pnow / pMax, 0, 1) * (pb - pt), 4, 0, TAU); X.fill();
  X.textBaseline = 'middle'; X.textAlign = 'left';
  const hp = Pnow / 745.7;
  X.font = '700 13px system-ui'; X.fillStyle = '#46a6ff'; X.fillText(`${Math.max(0, hp).toFixed(0)} к.с.`, x + 10, y + 14);
  X.fillStyle = '#ff8a2a'; X.fillText(`${Math.max(0, Tnow).toFixed(0)} Н·м`, x + 82, y + 14);
  X.textAlign = 'right'; X.font = '600 10px system-ui'; X.fillStyle = '#9aa3ad';
  const best = S.best[E.id + '_100'];
  const T100 = Game.T100;
  X.fillText(`макс ${(E.Pmax / 745.7).toFixed(0)} к.с. @${(E.Prpm / 1000).toFixed(1)}k · ${E.Tmax.toFixed(0)} Н·м`, x + w - 10, y + 10);
  X.fillText(`0–100: ${T100.run ? T100.t.toFixed(2) : T100.last ? T100.last.toFixed(2) : '—'} с` + (best ? ` (рекорд ${best.toFixed(2)})` : ''), x + w - 10, y + 23);
}

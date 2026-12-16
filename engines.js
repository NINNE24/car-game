'use strict';
/* =========================================================
   ДВИГУНИ, КУЗОВИ, ЗВУКОВІ ПРЕСЕТИ
   ========================================================= */
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const toward = (x, t, d) => x < t ? Math.min(x + d, t) : Math.max(x - d, t);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];

/* Профілі кузовів: L – довжина (м), r – радіус колеса, wh – осі,
   b – силует (x від заду, y від землі), w – скло, tl/hl – висота фар */
const PROF = {
  hatch:  {L:4.0,r:.31,wh:[.75,3.3],tl:.85,hl:.78,b:[[0,.32],[0,.95],[.15,1.05],[.5,1.42],[2.4,1.46],[3.0,1.05],[3.85,.92],[4.0,.7],[4.0,.32]],w:[[.62,1.05],[.78,1.36],[2.35,1.38],[2.85,1.05]]},
  sedan:  {L:4.7,r:.33,wh:[1.0,3.85],tl:.8,hl:.78,b:[[0,.33],[0,.85],[.3,.98],[1.05,1.02],[1.6,1.44],[3.0,1.46],[3.55,1.02],[4.55,.92],[4.7,.7],[4.7,.33]],w:[[1.2,1.04],[1.66,1.38],[2.95,1.4],[3.4,1.04]]},
  coupe:  {L:4.5,r:.33,wh:[.95,3.65],tl:.75,hl:.66,b:[[0,.3],[0,.85],[.3,.95],[1.0,1.0],[1.7,1.3],[2.75,1.32],[3.4,.95],[4.4,.78],[4.5,.55],[4.5,.3]],w:[[1.3,1.0],[1.78,1.25],[2.7,1.27],[3.2,.97]]},
  rear:   {L:4.5,r:.33,wh:[.9,3.55],tl:.72,hl:.68,b:[[0,.32],[0,.72],[.2,.9],[.9,1.15],[1.7,1.3],[2.6,1.28],[3.3,.95],[4.3,.75],[4.5,.55],[4.5,.32]],w:[[1.1,1.1],[1.75,1.24],[2.55,1.23],[3.1,.97]],duck:1},
  muscle: {L:4.8,r:.35,wh:[1.0,3.9],tl:.85,hl:.8,b:[[0,.35],[0,.95],[.9,1.0],[1.5,1.36],[2.9,1.38],[3.5,1.02],[4.75,.98],[4.8,.6],[4.8,.35]],w:[[1.62,1.02],[1.75,1.31],[2.85,1.33],[3.3,1.02]],stripe:1},
  hyper:  {L:4.6,r:.35,wh:[.95,3.75],tl:.75,hl:.55,b:[[0,.3],[0,.75],[.2,.95],[1.1,1.05],[1.8,1.2],[2.6,1.2],[3.4,.85],[4.5,.6],[4.6,.42],[4.6,.3]],w:[[1.55,1.03],[1.85,1.16],[2.6,1.16],[3.2,.86]],wing:1},
  suv:    {L:4.8,r:.38,wh:[1.0,3.9],tl:1.1,hl:.95,b:[[0,.45],[0,1.55],[.2,1.75],[3.1,1.8],[3.7,1.2],[4.7,1.1],[4.8,.8],[4.8,.45]],w:[[.35,1.2],[.4,1.68],[3.0,1.7],[3.5,1.2]]},
  pickup: {L:5.6,r:.42,wh:[1.1,4.5],tl:1.0,hl:1.0,b:[[0,.5],[0,1.2],[2.3,1.2],[2.35,1.9],[3.7,1.92],[4.2,1.3],[5.5,1.2],[5.6,.9],[5.6,.5]],w:[[2.5,1.3],[2.55,1.8],[3.65,1.82],[4.05,1.3]]},
  van:    {L:5.2,r:.36,wh:[1.0,4.2],tl:.9,hl:.9,b:[[0,.4],[0,2.1],[.2,2.2],[4.0,2.2],[4.9,1.3],[5.2,1.1],[5.2,.4]],w:[[4.0,1.35],[4.05,2.0],[4.75,1.35]]},
  bus:    {L:11,r:.5,wh:[2.2,8.6],tl:1.0,hl:.9,b:[[0,.4],[0,2.9],[.2,3.0],[10.8,3.0],[11,2.8],[11,.4]],w:[[1,1.6],[1,2.6],[10.7,2.6],[10.7,1.6]]},
  truck:  {L:8,r:.48,wh:[1.2,2.4,6.9],tl:1.0,hl:1.0,b:[[0,.6],[0,3.2],[6,3.2],[6,2.6],[7.3,2.6],[7.9,1.8],[8,1.2],[8,.6]],w:[[6.45,1.8],[6.5,2.45],[7.25,2.45],[7.75,1.8]]},
  formula:{L:5,r:.34,wh:[.55,4.0],tl:.6,hl:.3,b:[[.2,.2],[.2,.55],[.6,.6],[1.6,.55],[2.0,.85],[2.5,.9],[2.9,.6],[4.4,.35],[4.9,.25],[4.9,.18]],w:null,formula:1},
  proto:  {L:4.7,r:.34,wh:[.95,3.8],tl:.7,hl:.5,b:[[0,.3],[0,.9],[.3,.95],[1.4,1.05],[2.0,1.15],[2.8,1.1],[3.6,.7],[4.7,.45],[4.7,.3]],w:[[1.7,1.05],[2.05,1.12],[2.8,1.08],[3.3,.78]],wing:1},
  hotrod: {L:4.2,r:.42,wh:[.7,3.6],tl:.9,hl:1.0,b:[[0,.45],[0,1.0],[.3,1.05],[.5,1.6],[1.9,1.62],[2.1,1.1],[4.1,1.05],[4.2,.6],[4.2,.45]],w:[[.7,1.12],[.75,1.5],[1.75,1.52],[1.95,1.12]],radial:1},
  bike:   {L:2.1,r:.31,wh:[.35,1.75],tl:.8,hl:.95,bike:1}
};

/* Звукові пресети: form – резонанси вихлопу [частота, Q, гучність] */
const SND_BASE = {det:1.08,lp:2600,drive:1.9,noise:.22,width:.45,sub:.12,mech:.03,intake:.06,pop:.03,jit:.1,dry:.35,gain:1,knock:0,inF:1100};
const SND = {
  i3:    {form:[[150,1.2,1],[470,2,.5],[1350,3,.22]],lp:2200,sub:.25,width:.5},
  i4:    {form:[[175,1.2,1],[540,2,.5],[1550,3,.25]],lp:2600},
  i4hr:  {form:[[190,1.3,1],[620,2.2,.55],[1900,3,.3]],lp:3800,width:.4,intake:.14,drive:2.1,inF:1400},
  i5:    {form:[[150,1.3,1],[430,2,.6],[1250,3,.3]],lp:2600,drive:2.1,sub:.18,pop:.05},
  i6:    {form:[[170,1.3,1],[560,2.2,.55],[1750,3,.3]],lp:3300,drive:1.7},
  diesel:{form:[[105,1,1],[320,1.8,.5],[900,2.5,.3]],lp:1300,drive:1.5,noise:.32,knock:.5,mech:.06,width:.38,pop:0},
  v4:    {form:[[200,1.4,1],[650,2.2,.6],[2000,3,.35]],lp:5500,drive:2.4,width:.35,intake:.2,det:1.1,inF:1600},
  vtwin: {form:[[78,1,1],[240,1.6,.6],[650,2.4,.3]],lp:1200,drive:2.5,width:.3,sub:.45,noise:.3,pop:.06},
  v6:    {form:[[150,1.2,1],[450,2,.55],[1400,3,.3]],lp:2800,drive:1.9},
  v8x:   {form:[[95,1.1,1],[270,1.6,.55],[740,2.5,.22]],lp:1600,drive:2.3,noise:.26,width:.55,sub:.22,pop:.07,det:1.13},
  v8f:   {form:[[180,1.3,1],[600,2.2,.6],[1900,3,.35]],lp:4200,drive:2.1,width:.42,pop:.05},
  v10:   {form:[[210,1.4,1],[700,2.4,.6],[2200,3,.35]],lp:5000,drive:2.2,width:.4},
  f1:    {form:[[320,1.5,1],[1000,2.5,.6],[3000,3,.4]],lp:8000,drive:2.6,width:.35,intake:.16,noise:.15,inF:2200},
  v12:   {form:[[230,1.4,1],[760,2.5,.6],[2400,3,.35]],lp:5200,drive:1.7,width:.4},
  v16:   {form:[[150,1.3,1],[500,2.2,.6],[1600,3,.3]],lp:3000,drive:1.6,width:.45,sub:.15},
  boxer: {form:[[120,1.2,1],[380,1.8,.6],[1050,2.6,.25]],lp:2000,drive:2.3,sub:.3,noise:.26,width:.5,det:1.15},
  flat6: {form:[[200,1.3,1],[650,2.3,.6],[2000,3,.35]],lp:4300,drive:1.9,width:.4,intake:.12,inF:1500},
  flat6t:{form:[[170,1.3,1],[540,2.2,.6],[1700,3,.3]],lp:3200,drive:1.8,width:.42},
  rotary:{form:[[230,1.2,1],[720,2,.7],[2100,3,.4]],lp:4500,drive:3.0,width:.7,noise:.38,pop:.14},
  s2:    {form:[[620,4,1],[1500,5,.6],[3300,4,.3]],lp:6000,drive:3.0,noise:.5,width:.5,gain:.8,sub:0},
  radial:{form:[[70,1,1],[210,1.6,.6],[600,2.4,.3]],lp:900,drive:2.1,noise:.36,width:.5,sub:.3}
};

function evenFire(n, cycle = 720, banks = null, amps = null) {
  const a = [];
  for (let i = 0; i < n; i++) a.push([i * cycle / n, banks ? +banks[i % banks.length] : 0, amps ? amps[i % amps.length] : 1]);
  return a;
}
const CROSS = evenFire(8, 720, '01101001', [1, .88, .95, .84, 1, .86, .97, .9]);

const GEARSETS = {
  car:   [3.6, 2.19, 1.54, 1.21, 1.0, 0.84],
  sport: [3.15, 2.15, 1.62, 1.3, 1.08, 0.92],
  truck: [4.4, 2.6, 1.65, 1.25, 1.0, 0.8],
  bike:  [2.7, 1.95, 1.56, 1.33, 1.18, 1.07]
};

const GROUPS = ['Рядні', 'V-подібні', 'W / V16', 'Опозитні (боксер)', 'Роторні', 'Інші'];

const ENGINES = [
  {id:'i3t', name:'I3 TURBO', disp:'1.0 L', cyl:'3', grp:0, body:'hatch', col:'#3fa7ff', T:200, tp:2800, idle:850, red:6200, lim:6400, I:.09, mass:1150, vmax:195, gs:'car', turbo:{tf:.45,r0:1500,r1:2600,lag:.7}, snd:'i3', fire:evenFire(3,720,null,[1,.9,.95])},
  {id:'i4t', name:'I4 TURBO', disp:'2.0 L', cyl:'4', grp:0, body:'hatch', col:'#e8e8ea', T:370, tp:3500, idle:800, red:6800, lim:7000, I:.12, mass:1420, vmax:250, gs:'car', turbo:{tf:.48,r0:2000,r1:3300,lag:.85}, snd:'i4', fire:evenFire(4)},
  {id:'i4hr', name:'I4 HIGH-REV', disp:'2.0 L', cyl:'4', grp:0, body:'coupe', col:'#ffd23f', T:220, tp:7500, idle:950, red:9000, lim:9200, I:.08, mass:1250, vmax:245, gs:'sport', cam:5800, snd:'i4hr', fire:evenFire(4)},
  {id:'i5t', name:'I5 TURBO', disp:'2.5 L', cyl:'5', grp:0, body:'sedan', col:'#9aa4b2', T:480, tp:3500, idle:800, red:7000, lim:7100, I:.14, mass:1500, vmax:275, gs:'car', turbo:{tf:.5,r0:2200,r1:3600,lag:.9}, snd:'i5', fire:evenFire(5,720,null,[1,.84,.95,.8,.9])},
  {id:'i6t', name:'I6 TWIN-TURBO', disp:'3.0 L', cyl:'6', grp:0, body:'coupe', col:'#c0392b', T:550, tp:4000, idle:750, red:7200, lim:7300, I:.16, mass:1550, vmax:290, gs:'sport', turbo:{tf:.5,r0:2500,r1:4000,lag:1.0}, snd:'i6', fire:evenFire(6)},
  {id:'i6d', name:'DIESEL I6', disp:'3.0 L', cyl:'6', grp:0, body:'suv', col:'#2d3e50', T:650, tp:1800, idle:700, red:4600, lim:4800, I:.3, mass:2100, vmax:235, gs:'truck', turbo:{tf:.55,r0:1100,r1:1900,lag:.9}, diesel:1, snd:'diesel', fire:evenFire(6), boostBar:2.0},

  {id:'v4', name:'V4 SUPERBIKE', disp:'1.1 L', cyl:'4', grp:1, body:'bike', col:'#d0021b', T:125, tp:11500, idle:1300, red:14500, lim:14800, I:.022, mass:290, vmax:299, gs:'bike', snd:'v4', fire:[[0,0,1],[90,1,1],[360,0,.95],[450,1,.95]]},
  {id:'vtwin', name:'V-TWIN 45°', disp:'1.9 L', cyl:'2', grp:1, body:'bike', col:'#2b2b2b', T:160, tp:3000, idle:900, red:5800, lim:6000, I:.09, mass:400, vmax:190, gs:'bike', snd:'vtwin', fire:[[0,0,1],[405,0,.95]]},
  {id:'v6', name:'V6', disp:'3.0 L', cyl:'6', grp:1, body:'sedan', col:'#7a2e8f', T:320, tp:5000, idle:800, red:7400, lim:7500, I:.12, mass:1400, vmax:250, gs:'car', snd:'v6', fire:evenFire(6,720,'01')},
  {id:'v6tt', name:'V6 TWIN-TURBO', disp:'3.8 L', cyl:'6', grp:1, body:'coupe', col:'#8a9299', T:650, tp:3800, idle:750, red:7100, lim:7200, I:.17, mass:1750, vmax:315, gs:'sport', turbo:{tf:.52,r0:2400,r1:3800,lag:1.0}, snd:'v6', fire:evenFire(6,720,'01')},
  {id:'v8m', name:'V8 MUSCLE', disp:'6.2 L', cyl:'8', grp:1, body:'muscle', col:'#e23b2e', T:640, tp:4500, idle:700, red:6500, lim:6600, I:.32, mass:1750, vmax:290, gs:'car', snd:'v8x', fire:CROSS},
  {id:'v8fp', name:'V8 FLAT-PLANE', disp:'5.2 L', cyl:'8', grp:1, body:'coupe', col:'#1f6feb', T:625, tp:4750, idle:850, red:8250, lim:8400, I:.18, mass:1650, vmax:310, gs:'sport', snd:'v8f', fire:evenFire(8,720,'01')},
  {id:'v8sc', name:'V8 SUPERCHARGED', disp:'6.2 L', cyl:'8', grp:1, body:'muscle', col:'#16181c', T:880, tp:4000, idle:750, red:6500, lim:6600, I:.33, mass:1900, vmax:320, gs:'car', sc:{tf:.4}, snd:'v8x', fire:CROSS, boostBar:0.9},
  {id:'v8td', name:'V8 TURBO DIESEL', disp:'6.7 L', cyl:'8', grp:1, body:'pickup', col:'#5b6b3a', T:1400, tp:1800, idle:650, red:3600, lim:3800, I:.55, mass:3200, vmax:180, gs:'truck', turbo:{tf:.55,r0:1000,r1:1700,lag:1.1}, diesel:1, snd:'diesel', fire:CROSS, boostBar:2.2},
  {id:'v10', name:'V10', disp:'5.2 L', cyl:'10', grp:1, body:'hyper', col:'#2ecc71', T:560, tp:6500, idle:900, red:8500, lim:8700, I:.17, mass:1550, vmax:325, gs:'sport', snd:'v10', fire:evenFire(10,720,'01')},
  {id:'v10r', name:'RACE V10 18K', disp:'3.0 L', cyl:'10', grp:1, body:'formula', col:'#e10600', T:350, tp:15000, idle:4000, red:18500, lim:19000, I:.035, mass:620, vmax:360, gs:'sport', snd:'f1', fire:evenFire(10,720,'01')},
  {id:'v12', name:'V12', disp:'6.5 L', cyl:'12', grp:1, body:'hyper', col:'#f39c12', T:720, tp:6750, idle:900, red:8700, lim:8900, I:.2, mass:1650, vmax:350, gs:'sport', snd:'v12', fire:evenFire(12,720,'01')},

  {id:'v16', name:'V16', disp:'13.6 L', cyl:'16', grp:2, body:'hyper', col:'#8e44ad', T:1100, tp:4500, idle:650, red:7000, lim:7100, I:.42, mass:2200, vmax:340, gs:'car', snd:'v16', fire:evenFire(16,720,'01')},
  {id:'w16', name:'W16 QUAD-TURBO', disp:'8.0 L', cyl:'16', grp:2, body:'hyper', col:'#1a3d7c', T:1600, tp:3000, idle:700, red:6800, lim:6900, I:.36, mass:1990, vmax:420, gs:'sport', turbo:{tf:.6,r0:2000,r1:3600,lag:1.1}, snd:'v16', fire:evenFire(16,720,'01'), boostBar:1.5},

  {id:'b4t', name:'BOXER 4 TURBO', disp:'2.5 L', cyl:'4', grp:3, body:'sedan', col:'#1e4fa8', T:410, tp:4000, idle:800, red:6800, lim:7000, I:.13, mass:1500, vmax:255, gs:'car', turbo:{tf:.5,r0:2200,r1:3500,lag:.9}, snd:'boxer', fire:[[0,0,1],[208,1,.8],[360,0,1],[568,1,.8]]},
  {id:'f6', name:'FLAT-6 9K', disp:'4.0 L', cyl:'6', grp:3, body:'rear', col:'#c4cad1', T:470, tp:6250, idle:850, red:9000, lim:9100, I:.12, mass:1450, vmax:318, gs:'sport', snd:'flat6', fire:evenFire(6,720,'01')},
  {id:'f6t', name:'FLAT-6 TURBO', disp:'3.8 L', cyl:'6', grp:3, body:'rear', col:'#2c3e50', T:800, tp:3000, idle:800, red:7200, lim:7300, I:.16, mass:1650, vmax:330, gs:'sport', turbo:{tf:.55,r0:2000,r1:3400,lag:.9}, snd:'flat6t', fire:evenFire(6,720,'01')},

  {id:'r2', name:'ROTARY', disp:'1.3 L', cyl:'2 ротори', grp:4, body:'coupe', col:'#f1c40f', T:220, tp:5500, idle:900, red:9000, lim:9200, I:.07, mass:1300, vmax:240, gs:'sport', snd:'rotary', cycle:360, fire:[[0,0,1],[180,0,1]]},
  {id:'r4', name:'4-ROTOR', disp:'2.6 L', cyl:'4 ротори', grp:4, body:'proto', col:'#16a085', T:450, tp:7500, idle:1100, red:10000, lim:10200, I:.1, mass:1000, vmax:310, gs:'sport', snd:'rotary', cycle:360, fire:[[0,0,1],[90,1,1],[180,0,1],[270,1,1]]},

  {id:'rad9', name:'RADIAL 9', disp:'30 L', cyl:'9', grp:5, body:'hotrod', col:'#7b4b2a', T:2000, tp:2200, idle:500, red:2700, lim:2800, I:1.6, mass:2100, vmax:230, gs:'truck', snd:'radial', fire:evenFire(9,720,null,[1,.85,.95,.9,.8,1,.9,.85,.95])},
  {id:'s2', name:'2-STROKE', disp:'0.25 L', cyl:'1', grp:5, body:'bike', col:'#ff7a00', T:32, tp:9500, idle:1700, red:11500, lim:12000, I:.008, mass:190, vmax:150, gs:'bike', snd:'s2', cycle:360, fire:[[0,0,1]]}
];

/* ---------- фізичні параметри ---------- */
function shapeT(E, rpm) {
  const lo = E.diesel ? 0.62 : 0.5;
  let s;
  if (rpm < E.tp) s = lo + (1 - lo) * Math.sin(Math.PI / 2 * clamp((rpm - E.idle * 0.4) / (E.tp - E.idle * 0.4), 0, 1));
  else s = 1 - 0.28 * Math.pow(clamp((rpm - E.tp) / (E.lim - E.tp), 0, 1.3), 2);
  if (E.cam) s *= lerp(0.86, 1.02, sstep(E.cam - 150, E.cam + 150, rpm));
  return Math.max(0, s);
}
function boostAvail(E, rpm) {
  if (E.turbo) return sstep(E.turbo.r0, E.turbo.r1, rpm);
  if (E.sc) return clamp(rpm / (E.red * 0.55), 0, 1);
  return 0;
}
function torqueFull(E, rpm) { return shapeT(E, rpm) * (E.Tna + E.T * E.tf * boostAvail(E, rpm)); }

function prepEngine(E) {
  if (E._ok) return E;
  E._ok = true;
  E.cycle = E.cycle || 720;
  E.tf = E.turbo ? E.turbo.tf : E.sc ? E.sc.tf : 0;
  E.Tna = E.T * (1 - E.tf);
  const P = PROF[E.body];
  E.r = P.r; E.len = P.L;
  E.gears = GEARSETS[E.gs];
  E.Iw = E.body === 'bike' ? 0.6 : E.mass > 2500 ? 4 : 2.2;
  E.mu = E.body === 'bike' ? 1.15 : (E.body === 'formula' || E.body === 'proto') ? 1.7 : E.body === 'hyper' ? 1.4 : 1.25;
  E.wd = E.body === 'bike' ? 0.62 : E.body === 'hyper' ? 0.8 : 0.55; // гіперкари – повний привід
  const vg = E.vmax / 3.6 * 1.07;
  E.fd = (E.lim * TAU / 60) * E.r / (E.gears[5] * vg);
  let pm = 0, pr = 0, tm = 0, tr = 0;
  E.curve = [];
  const r0 = Math.max(300, E.idle * 0.6);
  for (let i = 0; i <= 60; i++) {
    const rpm = r0 + (E.lim - r0) * i / 60;
    const t = torqueFull(E, rpm), p = t * rpm * TAU / 60;
    E.curve.push([rpm, t, p]);
    if (p > pm) { pm = p; pr = rpm; }
    if (t > tm) { tm = t; tr = rpm; }
  }
  E.Pmax = pm; E.Prpm = pr; E.Tmax = tm; E.Trpm = tr;
  const v = E.vmax / 3.6;
  E.CdA = Math.max(0.15, (pm * 0.9 - 0.012 * E.mass * 9.81 * v) / (0.6 * v * v * v));
  E.clutchCap = E.T * 1.7;
  E.launch = clamp(E.tp * 0.8, E.idle * 2.2, E.red * 0.7);
  E.shiftAI = E.red * 0.985;
  E.boostBar = E.boostBar || 1.2;
  E.sound = Object.assign({}, SND_BASE, SND[E.snd], {
    fire: E.fire, cycle: E.cycle, red: E.red, idle: E.idle,
    turbo: E.turbo ? 1 : 0, sc: E.sc ? 42 : 0
  });
  return E;
}
ENGINES.forEach(prepEngine);
const ENG = id => ENGINES.find(e => e.id === id) || ENGINES.find(e => e.id === 'v8m');

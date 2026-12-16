'use strict';
/* =========================================================
   ФІЗИКА: двигун ↔ зчеплення ↔ колесо ↔ шина ↔ авто
   Зчеплення і шина – тертя з обмеженою силою (неявний розв'язок),
   тому працюють пробуксовка зчеплення, глухнення, пробуксовка коліс.
   ========================================================= */
class Vehicle {
  constructor(E) { this.E = E; this.temp = 24; this.oilT = 22; this.fuel = 0.85; this.reset(); }
  reset() {
    this.we = 0; this.ww = 0; this.v = 0; this.x = 0; this.gear = 0;
    this.on = false; this.st = 0; this.boost = 0; this.cut = false; this.iI = 0;
    this.slip = false; this.slipAmt = 0; this.thrEff = 0; this.lastThr = 0; this.shiftT = 0;
    this.Te = 0; this.Jc = 0; this.bovEvt = 0; this.stallEvt = false; this.startEvt = false;
    this.lane = 0; this.laneFrom = 0; this.laneF = 0; this.laneT = 1;
  }
  get rpm() { return this.we * 60 / TAU; }
  get len() { return this.E.len; }
  G(g = this.gear) { return g > 0 ? this.E.gears[g - 1] * this.E.fd : 0; }
  driveRpm(g = this.gear) { return Math.abs(this.ww * this.G(g) * 60 / TAU); }
  roadRpm(g) { return Math.abs(this.v / this.E.r * this.G(g) * 60 / TAU); }
  start() { if (!this.on && this.st <= 0) { this.st = 0.75; this.startEvt = true; } }
  kill() { this.on = false; this.st = 0; }
  setV(v) { this.v = v; if (!this.slip) this.ww = v / this.E.r; }
  step(dt, inp, grade) {
    const n = 4, h = dt / n;
    for (let k = 0; k < n; k++) this.sub(h, inp, grade);
    const E = this.E;
    if (this.on) {
      this.temp = toward(this.temp, 90 + 6 * this.thrEff, dt * (0.35 + 1.4 * this.rpm / E.red));
      this.fuel = Math.max(0.05, this.fuel - dt * this.thrEff * 0.00004 * (E.T / 400));
    } else this.temp = toward(this.temp, 24, dt * 0.04);
    this.oilT = toward(this.oilT, this.temp + (this.on ? 8 * this.rpm / E.red : 0), dt * 0.25);
    const sl = this.slip ? clamp(Math.abs(this.ww * E.r - this.v) / 6, 0, 1) : 0;
    this.slipAmt += (sl - this.slipAmt) * Math.min(1, dt * 10);
    this.lastThr = inp.throttle;
  }
  sub(h, inp, grade) {
    const E = this.E;
    let rpm = this.we * 60 / TAU;
    // стартер
    if (this.st > 0) {
      this.st -= h;
      this.we = toward(this.we, 240 * TAU / 60, 2200 * h);
      if (this.st <= 0) { this.on = true; this.iI = 0.2; this.grace = 0.8; this.we = Math.max(this.we, E.idle * 0.55 * TAU / 60); }
    }
    // відсічка
    if (rpm > E.lim) this.cut = true;
    else if (rpm < E.lim - (E.lim - E.red) * 0.5 - 120) this.cut = false;
    // дросель + регулятор холостого ходу
    let thr = clamp(inp.throttle, 0, 1);
    if (this.on) {
      const idleT = E.idle * (1 + 0.3 * clamp((60 - this.temp) / 40, 0, 1));
      const err = (idleT - rpm) / idleT;
      this.iI = clamp(this.iI + err * h * 1.5, 0, 0.35);
      const gov = clamp(err * 3 + this.iI, 0, 0.6);
      thr = Math.max(thr, gov);
    } else thr = 0;
    this.thrEff = thr;
    // наддув
    if (E.turbo) {
      const T = E.turbo, tgt = thr * sstep(T.r0, T.r1, rpm);
      if (this.lastThr > 0.5 && inp.throttle < 0.15 && this.boost > 0.35 && !this.bovEvt) { this.bovEvt = this.boost; this.boost *= 0.4; }
      const tau = tgt > this.boost ? T.lag : 0.35;
      this.boost += (tgt - this.boost) * Math.min(1, h / tau);
    } else if (E.sc) this.boost = clamp(rpm / (E.red * 0.55), 0, 1) * thr;
    // момент двигуна
    let Te = 0;
    if (this.on && !this.cut) Te = shapeT(E, rpm) * (E.Tna * thr + E.T * E.tf * this.boost);
    this.Te = Te;
    const Tf = E.T * (0.03 + 0.10 * rpm / E.red) + (this.on ? 0 : E.T * 0.05);
    this.we += Te / E.I * h;
    this.we = toward(this.we, 0, Tf / E.I * h);
    // зовнішні сили на авто
    const m = E.mass, g = 9.81, r = E.r, ang = Math.atan(grade);
    const Fext = -m * g * Math.sin(ang) - Math.sign(this.v) * 0.6 * E.CdA * this.v * this.v;
    this.v += Fext / m * h;
    // трансмісія
    const G = this.G();
    if (G > 0) {
      const cap = clamp(inp.clutch, 0, 1) * E.clutchCap * h;
      const grip = E.mu * m * g * E.wd * Math.cos(ang) * h;
      const Ie = E.I, Iw = E.Iw;
      if (!this.slip) {
        this.ww = this.v / r;
        const Id = (Iw + m * r * r) / (G * G);
        let J = (this.we - this.ww * G) / (1 / Ie + 1 / Id);
        J = clamp(J, -cap, cap);
        const dv = J * G * r / (Iw + m * r * r);
        if (Math.abs(m * dv) <= grip) { this.we -= J / Ie; this.v += dv; this.ww = this.v / r; this.Jc = J / h; }
        else this.slip = true;
      }
      if (this.slip) {
        const Id = Iw / (G * G);
        let J = (this.we - this.ww * G) / (1 / Ie + 1 / Id);
        J = clamp(J, -cap, cap);
        this.we -= J / Ie; this.ww += J * G / Iw; this.Jc = J / h;
        let J2 = (this.ww * r - this.v) / (r * r / Iw + 1 / m);
        if (Math.abs(J2) <= grip || Math.abs(this.ww * r - this.v) < 0.6) { this.slip = false; J2 = clamp(J2, -grip, grip); }
        else J2 = Math.sign(J2) * grip * 0.88;
        this.ww -= J2 * r / Iw; this.v += J2 / m;
      }
    } else { this.ww = this.v / r; this.slip = false; this.Jc = 0; }
    // опір кочення + гальма
    const Fr = 0.012 * m * g * Math.cos(ang) + clamp(inp.brake, 0, 1) * m * 9.2;
    this.v = toward(this.v, 0, Fr / m * h);
    if (this.slip && inp.brake > 0) this.ww = toward(this.ww, this.v / r, inp.brake * 60 * h);
    if (!this.slip) this.ww = this.v / r;
    if (this.we < 0) this.we = 0;
    this.x += this.v * h;
    // заглух
    if (this.grace > 0) this.grace -= h;
    else if (this.on && this.st <= 0 && rpm < Math.min(E.idle * 0.33, 450)) { this.on = false; this.stallEvt = true; }
  }
}

/* Автоматичне зчеплення (секвентальна / автомат) */
function autoClutch(V, thr) {
  const E = V.E;
  if (V.gear === 0) return 0;
  const dr = V.driveRpm(), rpm = V.rpm;
  if (dr > E.idle * 1.2) return 1;
  if (thr < 0.02) return 0;
  const lo = E.idle * 1.05, hi = Math.max(E.idle * 1.6, E.launch * 0.85);
  return sstep(lo, hi, rpm);
}

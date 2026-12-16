'use strict';
/* =========================================================
   СИНТЕЗ ЗВУКУ ДВИГУНА (AudioWorklet, з запасним ScriptProcessor)
   Кожен циліндр дає імпульс тиску у вихлоп у свій кут колінвала;
   імпульси проходять через резонанси вихлопу двох рядів (банків),
   фільтр, насичення. Плюс турбіна, компресор, впуск, постріли.
   ========================================================= */
function synthModule() {
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  class BQ {
    constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.z1 = 0; this.z2 = 0; }
    set(t, sr, f, q) {
      f = Math.min(Math.max(f, 10), sr * 0.45);
      const w = TAU * f / sr, s = Math.sin(w), c = Math.cos(w), al = s / (2 * q), a0 = 1 + al;
      if (t === 'bp') { this.b0 = al / a0; this.b1 = 0; this.b2 = -al / a0; }
      else if (t === 'lp') { this.b0 = (1 - c) / 2 / a0; this.b1 = (1 - c) / a0; this.b2 = this.b0; }
      else { this.b0 = (1 + c) / 2 / a0; this.b1 = -(1 + c) / a0; this.b2 = this.b0; }
      this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
      return this;
    }
    run(x) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; }
  }
  class Voice {
    constructor(sr) {
      this.sr = sr; this.c = null;
      this.r = 0; this.tr = 0; this.ld = 0; this.tl = 0; this.on = 0; this.cut = 0; this.boost = 0; this.st = 0;
      this.vol = 0; this.tvol = 0; this.pan = 0;
      this.ph = 0; this.lap = 0; this.nx = 0; this.na = 0;
      this.lp0 = 0; this.lp1 = 0; this.xl = 0; this.yl = 0; this.xr = 0; this.yr = 0;
      this.tph = 0; this.scph = 0; this.stph = 0; this.pop = 0; this.bov = 0; this.knock = 0;
      this.seed = (Math.random() * 4e9) >>> 0;
      this.fIn = new BQ(); this.fMech = new BQ(); this.fTur = new BQ(); this.fBov = new BQ(); this.fKn = new BQ(); this.fPop = new BQ();
    }
    rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
    config(c) {
      const sr = this.sr; this.c = c;
      this.ev = c.fire.map(f => f.slice()).sort((a, b) => a[0] - b[0]);
      const n = this.ev.length;
      this.pT = new Float32Array(n).fill(1e9); this.pA = new Float32Array(n); this.pW = new Float32Array(n).fill(1); this.pB = new Uint8Array(n);
      this.f0 = c.form.map(f => new BQ().set('bp', sr, f[0], f[1]));
      this.f1 = c.form.map(f => new BQ().set('bp', sr, f[0] * c.det, f[1]));
      this.fg = c.form.map(f => f[2]);
      this.fIn.set('bp', sr, c.inF || 1100, 0.9); this.fMech.set('hp', sr, 4000, 0.7); this.fTur.set('bp', sr, 4200, 2.5);
      this.fBov.set('bp', sr, 2300, 1.1); this.fKn.set('hp', sr, 2800, 0.8); this.fPop.set('lp', sr, 900, 0.8);
      this.ph = 0; this.lap = 0; this.nx = 0; this.na = this.ev[0][0];
      this.nf = n * 360 / c.cycle; // імпульсів за оберт
    }
    fire(k) {
      const c = this.c, e = this.ev[k];
      let lf;
      if (this.on) {
        lf = this.cut ? 0.04 : (0.2 + 0.8 * this.ld);
        if (!this.cut && this.ld < 0.05 && this.r > c.idle * 1.6 && this.rnd() < c.pop) this.pop = 0.4 + this.rnd() * 0.6;
        if (this.cut && this.rnd() < c.pop * 4 + 0.05) this.pop = 0.5 + this.rnd() * 0.5;
        if (c.knock) this.knock = Math.max(this.knock, c.knock * (0.35 + 0.65 * this.ld));
      } else lf = this.r > 30 ? 0.07 : 0;
      const a = e[2] * lf * (1 + (this.rnd() - 0.5) * c.jit);
      const iv = this.sr * 60 / Math.max(this.r, 50) * (c.cycle / 360) / this.ev.length;
      this.pA[k] = a; this.pT[k] = 0; this.pB[k] = e[1];
      this.pW[k] = Math.max(this.sr * 0.0005, Math.min(iv * c.width, this.sr * 0.014));
    }
    render(L, R, n) {
      const c = this.c, sr = this.sr, ev = this.ev, ne = ev.length, cyc = c.cycle;
      const rr = Math.min(1.3, this.r / c.red);
      const lpf = c.lp * (0.45 + 0.55 * this.ld) * (0.5 + 0.9 * rr);
      const lpk = 1 - Math.exp(-TAU * Math.min(lpf, sr * 0.45) / sr);
      const lvl = c.gain * (this.on ? 1 : 0.6) * (0.45 + 0.55 * Math.min(1, rr * 1.2));
      const pan = this.pan, gl = 1 - Math.max(0, pan) * 0.7, gr = 1 + Math.min(0, pan) * 0.7;
      const dr = c.drive, inv = 1 / Math.tanh(dr);
      const subW = this.nf * D2R;
      for (let i = 0; i < n; i++) {
        this.r += (this.tr - this.r) * 0.003;
        this.ld += (this.tl - this.ld) * 0.0015;
        this.vol += (this.tvol - this.vol) * 0.0008;
        if (this.r > 2) {
          this.ph += this.r * 6 / sr;
          while (this.ph >= this.lap * cyc + this.na) {
            this.fire(this.nx);
            if (++this.nx >= ne) { this.nx = 0; this.lap++; }
            this.na = ev[this.nx][0];
          }
          if (this.lap > 2000) { this.ph -= 2000 * cyc; this.lap -= 2000; }
        }
        let s0 = 0, s1 = 0;
        for (let k = 0; k < ne; k++) {
          const t = this.pT[k], w = this.pW[k];
          if (t < w) {
            const x = t / w, y = x < 0.18 ? x * 5.556 : (1 - x) * 1.2195, v = this.pA[k] * y * y;
            if (this.pB[k]) s1 += v; else s0 += v;
            this.pT[k] = t + 1;
          }
        }
        const nz = this.rnd() * 2 - 1;
        let pp = 0;
        if (this.pop > 1e-3) { pp = this.fPop.run(nz) * this.pop * 3 * this.mx.pop; this.pop *= 0.9992; }
        const e0 = s0 * (1 + nz * c.noise) + pp, e1 = s1 * (1 + nz * c.noise) + pp * 0.8;
        let o0 = e0 * c.dry, o1 = e1 * c.dry;
        for (let j = 0; j < this.f0.length; j++) { o0 += this.f0[j].run(e0) * this.fg[j]; o1 += this.f1[j].run(e1) * this.fg[j]; }
        this.lp0 += (o0 - this.lp0) * lpk; this.lp1 += (o1 - this.lp1) * lpk;
        let ex = 0;
        if (c.sub && this.on) ex += Math.sin(this.ph * subW) * c.sub * 0.2 * (0.3 + 0.7 * this.ld);
        if (c.intake) ex += this.fIn.run(nz) * c.intake * this.ld * rr * 1.5;
        if (c.mech && this.r > 50) ex += this.fMech.run(nz) * c.mech * rr * rr;
        if (this.knock > 1e-3) { ex += this.fKn.run(nz) * this.knock; this.knock *= 0.992; }
        if (c.turbo) {
          const b = this.boost;
          this.tph += TAU * (1500 + b * 7000) / sr; if (this.tph > TAU) this.tph -= TAU;
          ex += (Math.sin(this.tph) * 0.06 + this.fTur.run(nz) * 0.12) * b * b * c.turbo * this.mx.tur;
        }
        if (this.bov > 1e-3) { ex += this.fBov.run(nz) * this.bov * 1.2 * this.mx.tur; this.bov *= 0.99985; }
        if (c.sc) {
          this.scph += TAU * (this.r / 60 * c.sc) / sr; if (this.scph > TAU) this.scph -= TAU;
          ex += Math.sin(this.scph) * 0.05 * (0.25 + 0.75 * this.ld) * rr;
        }
        if (this.st) {
          this.stph += TAU * 160 / sr; if (this.stph > TAU) this.stph -= TAU;
          ex += (Math.sin(this.stph) + 0.45 * Math.sin(this.stph * 2.03) + 0.2 * nz) * 0.06;
        }
        const a = (this.lp0 + this.lp1 * 0.65) * lvl + ex, b = (this.lp1 + this.lp0 * 0.65) * lvl + ex;
        const yl = Math.tanh(a * dr) * inv * 0.5, yr = Math.tanh(b * dr) * inv * 0.5;
        const ol = yl - this.xl + 0.996 * this.yl; this.xl = yl; this.yl = ol;
        const or = yr - this.xr + 0.996 * this.yr; this.xr = yr; this.yr = or;
        L[i] += ol * this.vol * gl; R[i] += or * this.vol * gr;
      }
    }
  }
  class Synth {
    constructor(sr) { this.mx = { pop: 0.5, tur: 1 }; this.v = [new Voice(sr), new Voice(sr)]; for (const v of this.v) v.mx = this.mx; }
    msg(d) {
      if (d.mix) { Object.assign(this.mx, d.mix); return; }
      const v = this.v[d.v | 0];
      if (d.cfg) { v.config(d.cfg); v.r = v.tr; }
      if (d.p) { const p = d.p; v.tr = p.rpm; v.tl = p.load; v.on = p.on; v.cut = p.cut; v.boost = p.boost; v.st = p.st; v.tvol = p.vol; v.pan = p.pan || 0; }
      if (d.bov) v.bov = Math.max(v.bov, d.bov);
    }
    render(L, R, n) {
      for (let i = 0; i < n; i++) { L[i] = 0; R[i] = 0; }
      for (const v of this.v) if (v.c && (v.vol > 1e-4 || v.tvol > 1e-4)) v.render(L, R, n);
    }
  }
  if (typeof registerProcessor === 'function') {
    class EngineProc extends AudioWorkletProcessor {
      constructor() { super(); this.s = new Synth(sampleRate); this.port.onmessage = e => this.s.msg(e.data); }
      process(i, o) {
        const out = o[0];
        if (out && out[0]) {
          if (out[1]) this.s.render(out[0], out[1], out[0].length);
          else { if (!this.tmp || this.tmp.length !== out[0].length) this.tmp = new Float32Array(out[0].length); this.s.render(out[0], this.tmp, out[0].length); }
        }
        return true;
      }
    }
    registerProcessor('engine-synth', EngineProc);
  }
  return Synth;
}

/* ---------------- Аудіо-менеджер ---------------- */
const AU = {
  ctx: null, ready: false, queue: [], last: {},
  async init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    ctx.resume();
    const master = this.master = ctx.createGain(); master.gain.value = S.vol;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
    master.connect(comp); comp.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(master);
    const len = ctx.sampleRate * 2, nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = nb;
    try {
      if (!ctx.audioWorklet) throw new Error('no worklet');
      const src = `(${synthModule.toString()})();`;
      const url = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(url);
      this.node = new AudioWorkletNode(ctx, 'engine-synth', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
      this._post = m => this.node.port.postMessage(m);
    } catch (err) {
      const Syn = synthModule(); const s = new Syn(ctx.sampleRate);
      const sp = ctx.createScriptProcessor(1024, 0, 2);
      sp.onaudioprocess = e => { const b = e.outputBuffer; s.render(b.getChannelData(0), b.getChannelData(1), b.length); };
      this.node = sp; this._post = m => s.msg(m);
    }
    this.node.connect(master);
    this.loops();
    this.ready = true;
    for (const m of this.queue) this._post(m);
    this.queue = [];
    this.setMix();
  },
  send(m) { if (this.ready) this._post(m); else if (m.cfg) this.queue.push(m); },
  cfg(v, E) { this.send({ v, cfg: E.sound }); },
  params(v, p) { this.send({ v, p }); },
  bovFx(v, a) { this.send({ v, bov: a }); },
  setVol(x) { if (this.master) this.master.gain.value = x; },
  // окрема гучність пострілів вихлопу і турбіни/блоу-офф (0..1)
  setMix() { if (this.ready) this._post({ mix: { pop: S.vPop, tur: S.vTur } }); },
  loops() {
    const ctx = this.ctx, n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const w = ctx.createBiquadFilter(); w.type = 'lowpass'; w.frequency.value = 450;
    this.windG = ctx.createGain(); this.windG.gain.value = 0;
    n.connect(w); w.connect(this.windG); this.windG.connect(this.master);
    const sq = ctx.createBiquadFilter(); sq.type = 'bandpass'; sq.frequency.value = 1150; sq.Q.value = 9;
    const sqo = ctx.createOscillator(); sqo.type = 'triangle'; sqo.frequency.value = 980;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 13; const lg = ctx.createGain(); lg.gain.value = 45; lfo.connect(lg); lg.connect(sqo.frequency);
    const og = ctx.createGain(); og.gain.value = 0.25; sqo.connect(og);
    this.sqG = ctx.createGain(); this.sqG.gain.value = 0;
    n.connect(sq); sq.connect(this.sqG); og.connect(this.sqG); this.sqG.connect(this.master);
    n.start(); sqo.start(); lfo.start();
  },
  setLoops(v, slip) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.windG.gain.setTargetAtTime(Math.min(0.3, (v / 70) ** 2 * 0.28), t, 0.1);
    this.sqG.gain.setTargetAtTime(clamp(slip, 0, 1) * 0.45, t, 0.05);
  },
  burst(f, q, type, dur, gain, delay = 0) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const gn = ctx.createGain(); gn.gain.setValueAtTime(gain, t); gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(fl); fl.connect(gn); gn.connect(this.sfx);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  },
  tone(f, type, dur, gain, f2, delay = 0) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(gain, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(gn); gn.connect(this.sfx); o.start(t); o.stop(t + dur + 0.05);
  },
  throttle(name, ms) { const n = performance.now(); if (n - (this.last[name] || 0) < ms) return false; this.last[name] = n; return true; },
  grind() { if (!this.throttle('grind', 280)) return; for (let i = 0; i < 6; i++) this.burst(1400 + Math.random() * 1500, 4, 'bandpass', 0.06, 0.35, i * 0.045); this.tone(95, 'sawtooth', 0.3, 0.12); },
  crash() { this.burst(700, 0.7, 'lowpass', 0.7, 1.2); this.burst(3000, 1, 'bandpass', 0.4, 0.5); this.tone(60, 'sine', 0.35, 0.8, 30); },
  horn() { this.tone(415, 'sawtooth', 0.55, 0.09); this.tone(523, 'sawtooth', 0.55, 0.08); },
  clunk() { this.tone(140, 'sine', 0.07, 0.25, 60); this.burst(2500, 1, 'bandpass', 0.03, 0.12); },
  beep() { if (this.throttle('beep', 200)) this.tone(880, 'square', 0.12, 0.05); }
};

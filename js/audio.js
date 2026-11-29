/* =====================================================================
   SUARA & MUSIK — dibuat langsung di browser (WebAudio), tanpa berkas audio.
   Musik latar: "dunia" (ceria) & "ujian" (tenang). Efek: tap, buka misi, lompat, notifikasi, benar, menang, fanfare.
   Browser baru mengizinkan suara setelah layar disentuh pertama kali -> Snd.unlock().
   ===================================================================== */
const Snd = (() => {
  const AC = window.AudioContext || window.webkitAudioContext, S = Object.assign({ music: true, sfx: true, vol: .7 }, store.get('ev_snd', {}));
  let ctx = null, master, mus, fx, timer = 0, track = null, want = null, nextT = 0, step = 0, loop = 0, noise = null, lastFx = {};
  const LEVEL = { dunia: .55, ujian: .28 }, hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function ensure() {
    if (ctx || !AC) return !!ctx;
    try {
      ctx = new AC(); const comp = ctx.createDynamicsCompressor(); master = ctx.createGain(); mus = ctx.createGain(); fx = ctx.createGain();
      mus.connect(master); fx.connect(master); master.connect(comp); comp.connect(ctx.destination);
      const n = ctx.createBuffer(1, ctx.sampleRate * .5, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = n;
      vol(true);
    } catch (e) { ctx = null; }
    return !!ctx;
  }
  function vol(now) {
    if (!ctx) return; const t = ctx.currentTime, k = now ? 0 : .25;
    master.gain.setTargetAtTime(S.vol, t, k || .001); mus.gain.setTargetAtTime(S.music ? (LEVEL[track || want] || .5) : 0, t, k || .001); fx.gain.setTargetAtTime(S.sfx ? 1 : 0, t, k || .001);
  }
  function tone(dest, t, f, dur, type, v, o) {
    o = o || {}; const os = ctx.createOscillator(), g = ctx.createGain(); os.type = type; os.frequency.setValueAtTime(f, t); if (o.slide) os.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.a || .01)); g.gain.exponentialRampToValueAtTime(.0001, t + dur); os.connect(g); g.connect(dest); os.start(t); os.stop(t + dur + .05);
  }
  function hat(t, v) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .05); s.connect(f); f.connect(g); g.connect(mus); s.start(t); s.stop(t + .06); }

  /* ----- lagu ----- */
  const CH = { dunia: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], ujian: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]] };
  const MEL = [76, 0, 79, 0, 76, 74, 72, 0, 72, 0, 76, 0, 81, 0, 79, 76, 79, 0, 76, 0, 72, 0, 74, 76, 74, 0, 79, 0, 76, 74, 72, 0];
  const TR = {
    dunia: {
      dt: 60 / 104 / 2, step(s, t) {
        const bar = Math.floor(s / 8) % 4, p = s % 8, c = CH.dunia[bar], hi = Math.floor(s / 32) % 2;
        tone(mus, t, hz(c[[0, 1, 2, 1, 0, 1, 2, 1][p]] + 12), .32, 'triangle', .1); if (p === 0 || p === 4) tone(mus, t, hz(c[0] - 24), .45, 'sine', .22);
        const m = MEL[s % 32]; if (m) tone(mus, t, hz(hi ? m - 12 : m), .3, hi ? 'sine' : 'triangle', .1, { a: .02 }); if (p % 2) hat(t, .035);
      }
    },
    ujian: {
      dt: 60 / 72 / 2, step(s, t) {
        const bar = Math.floor(s / 8) % 4, p = s % 8, c = CH.ujian[bar];
        if (p === 0) c.forEach(n => tone(mus, t, hz(n), 3.2, 'sine', .07, { a: .7 })); if (p === 0) tone(mus, t, hz(c[0] - 12), 3, 'sine', .1, { a: .5 });
        if (p === 2 || p === 5) tone(mus, t, hz(c[(s * 7) % 3] + 12), .9, 'triangle', .05, { a: .03 });
      }
    }
  };
  function sched() { if (!ctx || !track) return; const T = TR[track]; while (nextT < ctx.currentTime + .4) { T.step(step, nextT); nextT += T.dt; step++; } }
  function halt() { if (timer) { clearInterval(timer); timer = 0; } track = null; }
  function begin(name) {
    if (!ctx || !S.music || !TR[name]) return; if (track === name && timer) return;
    track = name; step = 0; nextT = ctx.currentTime + .12; vol(); if (!timer) timer = setInterval(sched, 120);
  }

  /* ----- efek suara ----- */
  const FX = {
    tap: t => tone(fx, t, 880, .05, 'square', .045),
    open: t => { tone(fx, t, 523, .09, 'triangle', .14); tone(fx, t + .08, 784, .14, 'triangle', .14); },
    jump: t => tone(fx, t, 320, .16, 'sine', .16, { slide: 640 }),
    ding: t => { tone(fx, t, 1318, .12, 'sine', .12); tone(fx, t + .1, 1760, .2, 'sine', .1); },
    ok: t => [523, 659, 784].forEach((f, i) => tone(fx, t + i * .1, f, .18, 'triangle', .16)),
    bad: t => tone(fx, t, 240, .3, 'sawtooth', .08, { slide: 110 }),
    win: t => { [523, 659, 784, 1047].forEach((f, i) => tone(fx, t + i * .11, f, .25, 'triangle', .17)); [523, 659, 784].forEach(f => tone(fx, t + .5, f, .7, 'sine', .1)); },
    fanfare: t => { [[523, 0], [523, .13], [523, .26], [659, .4], [784, .6], [1047, .9]].forEach(a => { tone(fx, t + a[1], a[0], .3, 'square', .06); tone(fx, t + a[1], a[0] * 2, .3, 'triangle', .09); }); [523, 659, 784, 1047].forEach(f => tone(fx, t + 1.2, f, 1.2, 'sine', .09)); }
  };

  const api = {
    unlock() { if (!ensure()) return; if (ctx.state === 'suspended') ctx.resume(); if (want && S.music && !timer) begin(want); },
    music(name) { want = name; if (!name) { halt(); return; } if (!ctx) return; if (ctx.state === 'suspended') return; if (track && track !== name) { halt(); } begin(name); vol(); },
    sfx(name) {
      if (!S.sfx || !ctx || ctx.state !== 'running' || !FX[name]) return; const n = performance.now(); if (lastFx[name] && n - lastFx[name] < 60) return; lastFx[name] = n; FX[name](ctx.currentTime + .01);
    },
    set(k, v) { S[k] = v; store.set('ev_snd', S); if (!ctx) return; vol(); if (k === 'music') { if (v) begin(want || 'dunia'); else halt(); } },
    state: () => S, get on() { return !!ctx && ctx.state === 'running'; }
  };
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });
  return api;
})();

/* CHEM.OS — motor de áudio (v18.7).

   Tudo é sintetizado em tempo real com Web Audio, sem arquivos de áudio (continua offline e leve).

   Ideias que fazem soar bem:
   - PALETAS por tema: cada tema tem timbre, escala e reverberação próprios
     (verde = Terminal, âmbar = Analógico, azul = Holograma, mono = Mecânico, papel = Madeira).
   - ESCALA MUSICAL: toda nota de interface é quantizada para uma escala (pentatônica/lídia). Sons que se sobrepõem
     (um clique durante o ambiente, uma molécula se formando durante um aviso) nunca ficam dissonantes.
   - REVERB de convolução gerado por código, com envio por voz (sons "ao fundo" ficam mais úmidos), e um COMPRESSOR
     no final: o volume é limitado, então nada estoura mesmo com muitos sons ao mesmo tempo.
   - AMBIENTE generativo no menu: pad de acordes que se revezam devagar + brilhos aleatórios; some ao abrir um módulo.
   - MOLÉCULAS tocam: cada molécula que se forma dispara um arpejo (átomos = notas, na ordem em que aparecem), com
     posição estéreo igual à posição na tela e profundidade (fundo = mais distante e mais reverb).
   - Os 28 "bips" antigos do app (playBeep(freq, duração)) viram sons de verdade: a frequência/duração é interpretada
     (grave = erro, agudo e longo = sucesso, o resto = nota da escala), então todos os módulos ganham o novo som.

   O motor é uma fábrica (createEngine) que funciona em qualquer BaseAudioContext, inclusive OfflineAudioContext, o que
   permite renderizar e medir cada som (pico, volume, cauda, DC) nos testes.

   API: window.Sound = { play, legacy, quantize, classify, set, get, palette, palettes, events, refresh, cut, analyser, state, make }. */
(function () {
  "use strict";
  if (typeof window === "undefined") return;

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ---------------- paletas (timbre, escala, clima) ---------------- */
  var SCALES = { pentMin: [0, 3, 5, 7, 10], pentMaj: [0, 2, 4, 7, 9], lydian: [0, 2, 4, 6, 7, 9, 11] };
  var PAL = {
    green: { n: "Terminal", root: 57, scale: "pentMin", mode: "min", osc: "square", filt: 3000, q: .8, atk: .003, wet: .10, dec: 1.0, det: 0 },
    amber: { n: "Analógico", root: 55, scale: "pentMin", mode: "min", osc: "sawtooth", filt: 1700, q: 1.1, atk: .006, wet: .20, dec: 1.25, det: 7 },
    blue: { n: "Holograma", root: 62, scale: "lydian", mode: "maj", osc: "sine", filt: 7000, q: .5, atk: .004, wet: .34, dec: 1.7, det: 0, fm: { r: 3.5, i: 1.6 } },
    mono: { n: "Mecânico", root: 60, scale: "pentMin", mode: "min", osc: "triangle", filt: 4200, q: .7, atk: .002, wet: .04, dec: .75, det: 0 },
    paper: { n: "Madeira", root: 60, scale: "pentMaj", mode: "maj", osc: "sine", filt: 6000, q: .6, atk: .002, wet: .16, dec: 1.0, det: 0, harm: [[4, .30], [10, .10]] }
  };
  /* progressões do ambiente: deslocamentos (semitons) e qualidade de cada acorde */
  var PROG = {
    min: { shifts: [0, -4, 3, -2], q: ["m", "M", "M", "M"] },        // i – VI – III – VII
    maj: { shifts: [0, -3, -7, -5], q: ["M", "m", "M", "M"] }        // I – vi – IV – V
  };
  var CATEGORY = { key: "key", enter: "key", backspace: "key", click: "clk", molForm: "mol", molPing: "mol" };
  var GAP = { react: .5, key: .014, enter: .03, backspace: .02, click: .03, tick: .02, molForm: .12, molPing: .12, thud: .04 };
  var NAMES = ["click", "tick", "confirm", "chime", "success", "error", "thud", "notify", "open", "close", "min", "max", "snap", "drop",
    "key", "enter", "backspace", "boot", "power", "shutdown", "module", "home", "fav", "theme", "molForm", "molPing", "react"];

  function midiHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function classify(freq, dur) {                                    // interpreta os bips antigos pela frequência e duração
    if (freq <= 380) return dur >= .04 ? "error" : "thud";
    if (freq >= 1100 && dur >= .07) return "success";
    if (freq >= 850 && dur >= .045) return "chime";
    return "tick";
  }
  function themeOf() {
    var m = /theme-(\w+)/.exec((document.body && document.body.className) || "");
    return m && PAL[m[1]] ? m[1] : "green";
  }

  /* ---------------- fábrica do motor ---------------- */
  function createEngine(ctx, o) {
    o = o || {};
    var E = { ok: false, ctx: ctx, cfg: { vol: o.vol == null ? .7 : o.vol, amb: true, mol: true, key: true, clk: true, pal: o.pal || "auto" } };
    var need = ["createGain", "createOscillator", "createDynamicsCompressor", "createBiquadFilter", "createBuffer", "createBufferSource", "createConvolver"];
    var capable = !!ctx && need.every(function (k) { return typeof ctx[k] === "function"; });
    var NOOP = function () { };
    if (!capable) {                                                 // sem Web Audio (ou stub de teste): a API existe, mas não faz nada
      E.play = E.legacy = E.ambient = E.refresh = E.cut = NOOP; E.analyser = function () { return null; };
      E.setCfg = function (c) { Object.keys(c).forEach(function (k) { if (k in E.cfg) E.cfg[k] = c[k]; }); };
      E.ambientOn = function () { return false; }; E.voices = function () { return 0; }; E.palId = function () { return E.cfg.pal === "auto" ? themeOf() : E.cfg.pal; };
      return E;
    }
    E.ok = true;

    var MAXV = 42, voices = 0, last = {}, tAmb = 0;
    var enabled = o.force ? function () { return true; } : function () { return typeof soundEnabled !== "undefined" && !!soundEnabled; };

    /* --- grafo: voz → (dry + envio de reverb) → pre → compressor → master → analisador → saída --- */
    var pre = ctx.createGain(), comp = ctx.createDynamicsCompressor(), lim = ctx.createDynamicsCompressor(), master = ctx.createGain(), sfx = ctx.createGain(), amb = ctx.createGain(), conv = ctx.createConvolver(), rev = ctx.createGain();
    comp.threshold.value = -18; comp.knee.value = 14; comp.ratio.value = 5; comp.attack.value = .003; comp.release.value = .2;
    lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08;     // limitador final: nunca estoura, mesmo com muitos sons juntos
    amb.gain.value = 0; rev.gain.value = .9;
    sfx.connect(pre); amb.connect(pre); conv.connect(rev); rev.connect(pre); pre.connect(comp); comp.connect(master); master.connect(lim);
    var an = ctx.createAnalyser ? ctx.createAnalyser() : null;
    if (an) { an.fftSize = 1024; an.smoothingTimeConstant = .72; lim.connect(an); an.connect(ctx.destination); } else lim.connect(ctx.destination);
    function applyVol() { master.gain.value = Math.pow(clamp(E.cfg.vol, 0, 1), 2) * 2.6; }
    applyVol();

    (function makeIR() {                                            // reverb: ruído com cauda exponencial que escurece com o tempo
      var sr = ctx.sampleRate, len = Math.floor(sr * 1.7), buf = ctx.createBuffer(2, len, sr), ch, i, d, lp, n, t, env;
      for (ch = 0; ch < 2; ch++) {
        d = buf.getChannelData(ch); lp = 0;
        for (i = 0; i < len; i++) { t = i / len; env = Math.pow(1 - t, 3.2) * (i < sr * .004 ? i / (sr * .004) : 1); n = Math.random() * 2 - 1; lp += (n - lp) * (.25 + .6 * (1 - t)); d[i] = lp * env; }
      }
      conv.buffer = buf;
    })();
    var noiseBuf = (function () { var sr = ctx.sampleRate, b = ctx.createBuffer(1, sr * 2, sr), d = b.getChannelData(0), i; for (i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();

    /* --- paleta e escala --- */
    function palId() { return E.cfg.pal === "auto" ? (o.pal || themeOf()) : E.cfg.pal; }
    function P() { return PAL[palId()] || PAL.green; }
    function midi(deg) { var sc = SCALES[P().scale], L = sc.length, oc = Math.floor(deg / L), i = ((deg % L) + L) % L; return P().root + oc * 12 + sc[i]; }
    function fr(deg) { return midiHz(midi(deg)); }
    function nearestDeg(freq) { var best = 0, bd = 9, deg, dl; for (deg = -12; deg <= 40; deg++) { dl = Math.abs(Math.log(freq / fr(deg)) / Math.LN2); if (dl < bd) { bd = dl; best = deg; } } return best; }
    E.quantize = function (f) { return fr(nearestDeg(f)); };

    /* --- roteamento: pan estéreo + envio de reverb por voz --- */
    function route(node, d, junk) {
      var tail = node, bus = d.bus || sfx;
      if (d.pan && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = clamp(d.pan, -1, 1); node.connect(p); tail = p; junk.push(p); }
      tail.connect(bus);
      var w = ctx.createGain(); w.gain.value = P().wet * (d.wet == null ? 1 : d.wet); tail.connect(w); w.connect(conv); junk.push(w);
    }

    /* --- voz: osciladores → envelope exponencial → filtro (com varredura) → rota --- */
    function voice(t, f, d) {
      if (!(f > 0) || voices >= MAXV) return;
      d = d || {};
      var pal = P(), atk = d.atk != null ? d.atk : pal.atk, dur = d.dur || .2, dec = d.dec || pal.dec, vol = d.vol == null ? .2 : d.vol;
      var total = atk + dur * dec, end = t + total + .06, junk = [], oscs = [], node, fl, env = ctx.createGain();
      env.gain.setValueAtTime(.0001, t); env.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t + Math.max(.001, atk)); env.gain.exponentialRampToValueAtTime(.0001, t + total);
      junk.push(env); node = env;
      var cutoff = d.filt || pal.filt;
      if (cutoff < 19000) {
        fl = ctx.createBiquadFilter(); fl.type = d.ftype || "lowpass"; fl.Q.value = d.q != null ? d.q : pal.q;
        fl.frequency.setValueAtTime(Math.min(18000, cutoff * (d.sweep == null ? 2.2 : d.sweep)), t); fl.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff), t + Math.min(total, .35));
        env.connect(fl); node = fl; junk.push(fl);
      }
      function mk(freq, type, gain, det) {
        var os = ctx.createOscillator(), g;
        os.type = type; os.frequency.setValueAtTime(freq, t);
        if (d.glide) os.frequency.exponentialRampToValueAtTime(Math.max(20, d.glide.to), t + d.glide.time);
        if (det) os.detune.value = det;
        if (gain !== 1) { g = ctx.createGain(); g.gain.value = gain; os.connect(g); g.connect(env); junk.push(g); } else os.connect(env);
        os.start(t); os.stop(end); oscs.push(os); return os;
      }
      var type = d.type || pal.osc, det = d.det != null ? d.det : pal.det, fm = d.fm === false ? null : (d.fm || (!d.type && pal.fm)), main;
      if (fm) {                                                         // sino FM: o modulador decai e o timbre "abre" e fecha
        main = mk(f, "sine", 1, 0);
        var mod = ctx.createOscillator(), mg = ctx.createGain();
        mod.type = "sine"; mod.frequency.setValueAtTime(f * fm.r, t); mg.gain.setValueAtTime(f * fm.i, t); mg.gain.exponentialRampToValueAtTime(1, t + Math.min(total, dur * .55 + atk));
        mod.connect(mg); mg.connect(main.frequency); mod.start(t); mod.stop(end); oscs.push(mod); junk.push(mg);
      } else if (det) { main = mk(f, type, .5, det); mk(f, type, .5, -det); } else main = mk(f, type, 1, 0);
      (d.harm || (!d.type && pal.harm) || []).forEach(function (h) { mk(f * h[0], "sine", h[1], 0); });
      route(node, d, junk); voices++;
      main.onended = function () { voices--; junk.forEach(function (n) { try { n.disconnect(); } catch (e) { /* já desconectado */ } }); };
    }
    /* --- ruído filtrado (cliques, "whoosh") --- */
    function noise(t, d) {
      if (voices >= MAXV) return;
      var src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), env = ctx.createGain(), dur = d.dur || .05, junk = [env, fl], atk = d.atk || .002;
      src.buffer = noiseBuf; src.loop = true; fl.type = d.type || "bandpass"; fl.Q.value = d.q || 1;
      fl.frequency.setValueAtTime(d.freq || 2500, t); if (d.to) fl.frequency.exponentialRampToValueAtTime(d.to, t + dur);
      env.gain.setValueAtTime(.0001, t); env.gain.exponentialRampToValueAtTime(Math.max(.0002, d.vol || .1), t + atk); env.gain.exponentialRampToValueAtTime(.0001, t + dur);
      src.connect(fl); fl.connect(env); route(env, d, junk); src.start(t, Math.random() * .8); src.stop(t + dur + .05); voices++;
      src.onended = function () { voices--; junk.forEach(function (n) { try { n.disconnect(); } catch (e) { /* já desconectado */ } }); };
    }
    function bell(t, f, d) {                                            // sino inarmônico: parciais clássicos com decaimentos diferentes
      d = d || {}; var parts = [[1, 1, 1], [2.76, .5, .65], [5.4, .25, .42], [8.93, .1, .28]], vol = d.vol == null ? .12 : d.vol;
      parts.forEach(function (p) { voice(t, f * p[0], { type: "sine", fm: false, harm: [], dur: (d.dur || .9) * p[2], vol: vol * p[1], atk: .002, filt: 19000, pan: d.pan, wet: d.wet == null ? 1.3 : d.wet, bus: d.bus, dec: 1 }); });
    }

    /* --- vocabulário de sons --- */
    var EV = {
      click: function (t) { noise(t, { dur: .014, vol: .15, freq: 2600 + rnd(0, 500), q: 1.3, wet: .15 }); voice(t, fr(7), { dur: .05, vol: .08, atk: .001, filt: 6500, wet: .2 }); },
      tick: function (t, p) { voice(t, p.freq ? E.quantize(p.freq) : fr(p.deg == null ? 4 : p.deg), { dur: .08, vol: .17, atk: .001, wet: .45 }); },
      thud: function (t) { voice(t, 120, { type: "sine", fm: false, harm: [], dur: .07, vol: .22, atk: .001, filt: 700, glide: { to: 62, time: .06 } }); },
      confirm: function (t) { voice(t, fr(2), { dur: .09, vol: .16 }); voice(t + .06, fr(4), { dur: .16, vol: .18 }); },
      chime: function (t, p) { var d = p.freq ? nearestDeg(p.freq) : 5; voice(t, fr(d), { dur: .2, vol: .17, harm: [[2.01, .3], [3.0, .12]] }); voice(t + .075, fr(d + 2), { dur: .3, vol: .17, harm: [[2.01, .25]], wet: 1.4 }); },
      success: function (t) { [0, 2, 4, 7].forEach(function (k, i) { var last = i === 3; voice(t + i * .06, fr(k + 5), { dur: last ? .65 : .2, vol: last ? .15 : .12, harm: [[2.01, .28], [3.0, .1]], wet: last ? 1.8 : 1 }); }); bell(t + .18, fr(14), { vol: .05, dur: .8 }); },
      error: function (t) { var f = fr(-4); voice(t, f, { type: "sawtooth", fm: false, harm: [], dur: .22, vol: .2, filt: 850, q: 1.5, det: 0, glide: { to: f * .78, time: .2 } }); voice(t, f * 1.0595, { type: "sawtooth", fm: false, harm: [], dur: .22, vol: .12, filt: 700, det: 0, glide: { to: f * .8, time: .2 } }); noise(t, { dur: .05, vol: .08, freq: 600, type: "lowpass" }); },
      notify: function (t) { bell(t, fr(9), { vol: .13, dur: .9 }); },
      open: function (t) { noise(t, { dur: .15, vol: .11, freq: 500, to: 3200, q: 2 }); voice(t + .02, fr(4), { dur: .1, vol: .14 }); voice(t + .085, fr(7), { dur: .17, vol: .16 }); },
      close: function (t) { noise(t, { dur: .15, vol: .1, freq: 3000, to: 450, q: 2 }); voice(t, fr(7), { dur: .09, vol: .13 }); voice(t + .07, fr(2), { dur: .16, vol: .15 }); },
      min: function (t) { noise(t, { dur: .16, vol: .09, freq: 2400, to: 380, q: 2.5 }); voice(t + .03, fr(-2), { dur: .14, vol: .15, filt: 1800 }); },
      max: function (t) { noise(t, { dur: .16, vol: .1, freq: 400, to: 3600, q: 2.5 }); voice(t + .04, fr(7), { dur: .12, vol: .13 }); voice(t + .09, fr(11), { dur: .22, vol: .15, wet: 1.4 }); },
      snap: function (t) { voice(t, 118, { type: "sine", fm: false, harm: [], dur: .1, vol: .3, atk: .001, filt: 600, glide: { to: 46, time: .09 } }); noise(t, { dur: .02, vol: .08, freq: 3000, q: 1 }); },
      drop: function (t) { voice(t, 150, { type: "sine", fm: false, harm: [], dur: .08, vol: .16, atk: .001, filt: 700, glide: { to: 70, time: .07 } }); },
      key: function (t) { noise(t, { dur: .009, vol: .11, type: "highpass", freq: 4600 + rnd(0, 800), q: .8, wet: .08 }); voice(t, fr(10 + ((Math.random() * 4) | 0)), { dur: .025, vol: .045, atk: .001, filt: 8000, wet: .1 }); },
      backspace: function (t) { noise(t, { dur: .01, vol: .09, freq: 2200, q: 1, wet: .08 }); voice(t, fr(3), { dur: .03, vol: .05, atk: .001, filt: 3000, wet: .1 }); },
      enter: function (t) { voice(t, 170, { type: "sine", fm: false, harm: [], dur: .05, vol: .16, atk: .001, filt: 700, glide: { to: 90, time: .04 } }); noise(t, { dur: .012, vol: .07, freq: 3000, q: 1 }); voice(t + .02, fr(4), { dur: .09, vol: .11 }); },
      power: function (t) { [0, 4, 7].forEach(function (k, i) { voice(t + i * .055, fr(k + 5), { dur: i === 2 ? .5 : .16, vol: .17, harm: [[2.01, .3]], wet: i === 2 ? 1.8 : 1 }); }); bell(t + .12, fr(14), { vol: .05, dur: .7 }); },
      boot: function (t) {
        voice(t, 1000, { type: "square", fm: false, harm: [], dur: .09, vol: .1, atk: .002, filt: 3500, wet: .1 });                       // bipe de POST
        [0, 1, 2].forEach(function (i) { noise(t + .38 + i * .07, { dur: .012, vol: .07, freq: 1800, q: 2 }); });                       // "disco"
        [-5, 0, 4, 7, 11].forEach(function (k) { voice(t + .9, fr(k), { atk: .5, dur: 1.5, vol: .055, filt: 1500, sweep: 1, wet: 1.6, dec: 1.1 }); });   // acorde que cresce
        [7, 9, 11, 14, 16].forEach(function (k, i) { bell(t + 1.9 + i * .09, fr(k), { vol: .06, dur: .9 }); });
      },
      shutdown: function (t) { [7, 4, 0, -5].forEach(function (k, i) { voice(t + i * .2, fr(k), { dur: .55, vol: .14, wet: 2, atk: .02, glide: { to: fr(k) * .93, time: .5 } }); }); voice(t + .85, 90, { type: "sine", fm: false, harm: [], dur: .35, vol: .16, filt: 500, glide: { to: 45, time: .3 } }); },
      module: function (t) { noise(t, { dur: .13, vol: .09, freq: 700, to: 2800, q: 2 }); voice(t + .02, fr(0), { dur: .1, vol: .13 }); voice(t + .08, fr(4), { dur: .18, vol: .15 }); },
      home: function (t) { voice(t, fr(4), { dur: .09, vol: .11 }); voice(t + .07, fr(0), { dur: .22, vol: .13, wet: 1.4 }); },
      fav: function (t) { bell(t, fr(14), { vol: .08, dur: .5 }); bell(t + .09, fr(18), { vol: .07, dur: .6 }); },
      theme: function (t) { [0, 2, 4, 7].forEach(function (k, i) { voice(t + i * .05, fr(k + 5), { dur: i === 3 ? .6 : .18, vol: .15, wet: i === 3 ? 1.8 : 1 }); }); },
      molForm: function (t, p) {                                          // arpejo: um átomo = uma nota, na ordem em que aparecem
        var n = Math.min(p.n || 3, 7), depth = clamp(p.depth == null ? 1 : p.depth, .3, 1.2), kk, deg, at, base = ((p.seed || 0) % 5);
        for (kk = 0; kk < n; kk++) {
          at = p.ords && p.ords.length ? p.ords[Math.min(p.ords.length - 1, Math.floor(kk * p.ords.length / n))] : kk / Math.max(1, n - 1);
          deg = base + kk * 2 + ((kk % 2) ? 1 : 0) + 3;
          voice(t + at * (p.form || 1.6) * .55, fr(deg), { type: "sine", fm: false, harm: [[2, .2]], dur: .45, vol: .06 * depth, atk: .004, filt: 2600 * depth + 900, pan: p.pan, wet: 1.2 + (1 - depth) * 1.6, dec: 1 });
        }
      },
      react: function (t, p) {                                          // reação química: impacto grave + estouro de ruído + acorde de sinos
        voice(t, 74, { type: "sine", fm: false, harm: [], dur: .38, vol: .3, atk: .001, filt: 520, glide: { to: 36, time: .32 }, pan: p.pan });
        noise(t, { dur: .26, vol: .16, freq: 900, to: 5200, q: 1.2, pan: p.pan, wet: 1.2 });
        [0, 2, 4, 7, 9].forEach(function (k, i) { bell(t + .1 + i * .07, fr(k + 7), { vol: .06, dur: 1.2, pan: p.pan, wet: 1.8 }); });
      },
      molPing: function (t, p) { var depth = clamp(p.depth == null ? 1 : p.depth, .3, 1.2); bell(t, fr(12 + ((p.seed || 0) % 3) * 2), { vol: .05 * depth, dur: 1.1, pan: p.pan, wet: 1.6 + (1 - depth) * 1.5 }); }
    };

    /* --- API de reprodução --- */
    E.play = function (name, p) {
      p = p || {};
      if (!EV[name]) return false;
      if (!p.force && !enabled()) return false;
      var cat = CATEGORY[name]; if (cat && E.cfg[cat] === false && !p.force) return false;
      var nowMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
      if (!o.force && GAP[name] && last[name] && nowMs - last[name] < GAP[name]) return false;
      last[name] = nowMs;
      if (ctx.state === "suspended" && ctx.resume) { try { ctx.resume().catch(function () { /* ainda sem gesto do usuário */ }); } catch (e) { /* sem resume */ } }
      EV[name](p.t != null ? p.t : ctx.currentTime + .005, p);
      return true;
    };
    E.legacy = function (freq, dur) { var name = classify(freq, dur || .03); return E.play(name, { freq: freq }); };
    E.cut = function (ms) {                                              // silencia depressa (ex.: pular o boot) e volta ao normal
      var t = ctx.currentTime, s = (ms || 120) / 1000;
      sfx.gain.cancelScheduledValues(t); sfx.gain.setValueAtTime(sfx.gain.value, t); sfx.gain.linearRampToValueAtTime(0, t + s); sfx.gain.linearRampToValueAtTime(1, t + s + .15);
    };
    E.analyser = function () { return an; };
    E.setCfg = function (c) { Object.keys(c).forEach(function (k) { if (k in E.cfg) E.cfg[k] = c[k]; }); applyVol(); };
    E.palId = palId; E.pal = P; E.voices = function () { return voices; };

    /* --- ambiente generativo (pad de acordes + brilhos) --- */
    var A = { on: false, i: 0, timer: 0, spark: 0, stops: [] };
    function chord() {
      if (!A.on) return;
      var pal = P(), pr = PROG[pal.mode], shift = pr.shifts[A.i % 4], q = pr.q[A.i % 4], iv = q === "m" ? [0, 7, 12, 15] : [0, 7, 12, 16], t = ctx.currentTime + .05, len = 14, atk = 4.2, rel = 5;
      A.i++;
      var lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = .07; lg.gain.value = 260; lfo.connect(lg); lfo.start(t); lfo.stop(t + len + rel + .2);
      iv.forEach(function (k, j) {
        var f = midiHz(pal.root + shift + k - 12), fl = ctx.createBiquadFilter(), env = ctx.createGain(), pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null, w = ctx.createGain();
        fl.type = "lowpass"; fl.frequency.value = 950; fl.Q.value = .4; lg.connect(fl.frequency);
        env.gain.setValueAtTime(.0001, t); env.gain.exponentialRampToValueAtTime(.0065, t + atk); env.gain.setValueAtTime(.0065, t + len); env.gain.exponentialRampToValueAtTime(.0001, t + len + rel);
        [["sine", -4], ["triangle", 4]].forEach(function (x) { var os = ctx.createOscillator(); os.type = x[0]; os.frequency.value = f; os.detune.value = x[1]; os.connect(env); os.start(t); os.stop(t + len + rel + .1); A.stops.push(os); });
        env.connect(fl); if (pn) { pn.pan.value = (j - 1.5) * .35; fl.connect(pn); pn.connect(amb); w.gain.value = .5; pn.connect(w); } else { fl.connect(amb); w.gain.value = .5; fl.connect(w); }
        w.connect(conv);
      });
      var sub = ctx.createOscillator(), sg = ctx.createGain(); sub.type = "sine"; sub.frequency.value = midiHz(pal.root + shift - 24);
      sg.gain.setValueAtTime(.0001, t); sg.gain.exponentialRampToValueAtTime(.008, t + atk); sg.gain.setValueAtTime(.008, t + len); sg.gain.exponentialRampToValueAtTime(.0001, t + len + rel);
      sub.connect(sg); sg.connect(amb); sub.start(t); sub.stop(t + len + rel + .1); A.stops.push(sub, lfo);
      A.timer = setTimeout(chord, len * 1000);
    }
    function sparkle() {
      if (!A.on) return;
      voiceAmb(); A.spark = setTimeout(sparkle, rnd(3500, 9500));
    }
    function voiceAmb() { var deg = 7 + ((Math.random() * 8) | 0); bell(ctx.currentTime + .02, fr(deg), { vol: .014, dur: 1.6, pan: rnd(-.8, .8), wet: 2.2, bus: amb }); }
    E.ambient = function (on) {
      var t = ctx.currentTime;
      if (on && !A.on) {
        A.on = true; amb.gain.cancelScheduledValues(t); amb.gain.setValueAtTime(amb.gain.value, t); amb.gain.linearRampToValueAtTime(.9, t + 2.5); chord(); A.spark = setTimeout(sparkle, 2500);
      } else if (!on && A.on) {
        A.on = false; clearTimeout(A.timer); clearTimeout(A.spark);
        amb.gain.cancelScheduledValues(t); amb.gain.setValueAtTime(amb.gain.value, t); amb.gain.linearRampToValueAtTime(0, t + 1.2);
        var stops = A.stops; A.stops = []; clearTimeout(tAmb);
        tAmb = setTimeout(function () { stops.forEach(function (s) { try { s.stop(); } catch (e) { /* já parou */ } }); }, 1500);
      }
    };
    E.ambientOn = function () { return A.on; };
    return E;
  }

  /* ---------------- instância viva + preferências + engates ---------------- */
  var live = null, home = false, prefsLoaded = false, previewAmb = false;
  function ctxLive() { try { return typeof audioCtx !== "undefined" ? audioCtx : null; } catch (e) { return null; } }
  function eng() { if (!live) live = createEngine(ctxLive()); return live; }
  function savedPrefs() { try { return typeof loadPrefs === "function" ? loadPrefs() : {}; } catch (e) { return {}; } }
  function loadCfg() {
    if (prefsLoaded) return; prefsLoaded = true;
    var p = savedPrefs(), c = {};
    if (typeof p.sndVol === "number") c.vol = clamp(p.sndVol, 0, 1);
    ["Amb:amb", "Mol:mol", "Key:key", "Clk:clk"].forEach(function (x) { var s = x.split(":"); if (typeof p["snd" + s[0]] === "boolean") c[s[1]] = p["snd" + s[0]]; });
    if (typeof p.sndPal === "string" && (p.sndPal === "auto" || PAL[p.sndPal])) c.pal = p.sndPal;
    eng().setCfg(c);
  }
  function isOn() { return typeof soundEnabled !== "undefined" && !!soundEnabled; }
  function refresh() {                                                  // o ambiente só toca com o som ligado, no menu, com a aba visível
    var e = eng(); if (!e.ok) return;
    e.ambient(!document.hidden && ((isOn() && e.cfg.amb && home) || previewAmb));
  }
  var Sound = {
    supported: function () { return eng().ok; },
    play: function (n, p) { loadCfg(); return eng().play(n, p); },
    legacy: function (f, d) { loadCfg(); return eng().legacy(f, d); },
    quantize: function (f) { return eng().ok ? eng().quantize(f) : f; },
    classify: classify,
    set: function (c) {
      loadCfg(); eng().setCfg(c);
      var s = {}; if ("vol" in c) s.sndVol = c.vol; if ("amb" in c) s.sndAmb = c.amb; if ("mol" in c) s.sndMol = c.mol; if ("key" in c) s.sndKey = c.key; if ("clk" in c) s.sndClk = c.clk; if ("pal" in c) s.sndPal = c.pal;
      try { if (typeof savePrefs === "function") savePrefs(s); } catch (e) { /* preferência não persistida */ }
      refresh();
    },
    get: function () { loadCfg(); var c = eng().cfg; return { vol: c.vol, amb: c.amb, mol: c.mol, key: c.key, clk: c.clk, pal: c.pal }; },
    palette: function () { return eng().ok ? eng().palId() : themeOf(); },
    palettes: function () { var o = {}; Object.keys(PAL).forEach(function (k) { o[k] = PAL[k].n; }); return o; },
    events: function () { return NAMES.slice(); },
    refresh: refresh, cut: function (ms) { eng().cut(ms); },
    analyser: function () { return eng().analyser(); },
    on: isOn,
    state: function () { var e = eng(); return { supported: e.ok, running: !!(e.ctx && e.ctx.state === "running"), ctxState: e.ctx && e.ctx.state, ambient: e.ok ? e.ambientOn() : false, voices: e.ok ? e.voices() : 0, palette: Sound.palette(), enabled: isOn() }; },
    make: createEngine,                                                  // testes: motor em qualquer contexto (ex.: OfflineAudioContext)
    setHome: function (v) { home = !!v; refresh(); },
    preview: function (v) { previewAmb = !!v; if (v) unlock(); refresh(); return previewAmb; }
  };
  window.Sound = Sound;

  /* os bips antigos do app viram sons de verdade */
  window.playBeep = function (freq, dur) { try { Sound.legacy(freq || 800, dur || .03); } catch (e) { /* som nunca pode quebrar o app */ } };

  /* ligar/desligar: feedback sonoro, preferência salva e botão do cabeçalho sincronizado */
  function syncButtons() {
    var b = document.getElementById("sound-btn");
    if (b) { b.innerText = isOn() ? "[ON]" : "[OFF]"; b.setAttribute("aria-pressed", String(isOn())); }
    var c = document.getElementById("snd-toggle");
    if (c) { c.setAttribute("aria-pressed", isOn() ? "true" : "false"); var k = c.querySelector(".mol-state"); if (k) k.textContent = isOn() ? "ON" : "OFF"; }
  }
  function setOn(v) {
    loadCfg(); soundEnabled = !!v;
    syncButtons();
    try { if (typeof savePrefs === "function") savePrefs({ sound: soundEnabled }); } catch (e) { /* preferência não persistida */ }
    if (soundEnabled) { Sound.play("power"); } else { try { eng().cut(80); } catch (e) { /* sem motor */ } }
    refresh();
  }
  window.toggleSound = function () { setOn(!isOn()); };
  Sound.setOn = setOn; Sound.syncButtons = syncButtons;

  /* o navegador só libera o áudio depois de um gesto: destrava no primeiro toque/tecla */
  function unlock() { var c = ctxLive(); if (c && c.state === "suspended" && c.resume) { try { c.resume().then(refresh).catch(function () { /* ainda bloqueado */ }); } catch (e) { /* sem resume */ } } }
  ["pointerdown", "keydown"].forEach(function (ev) { document.addEventListener(ev, unlock, { capture: true, passive: true }); });
  document.addEventListener("visibilitychange", refresh);

  /* clique universal: botões, links e cartões ganham um "tick" suave (os que têm som próprio ficam de fora) */
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b = t.closest("button, a[href], summary, .menu-item, [role=button], [role=menuitem]");
    if (!b || b.closest(".os-pane-ctl, .os-win-ctl, .os-tb-ctl, [data-snd=none]") || b.id === "sound-btn" || b.id === "snd-toggle") return;
    Sound.play("click");
  }, true);

  /* avisos (toasts) tocam um sino */
  function wrapToast() {
    var f = window.showToast; if (typeof f !== "function" || f.__snd) return;
    window.showToast = function () { Sound.play("notify"); return f.apply(this, arguments); }; window.showToast.__snd = true;
  }
  wrapToast(); setTimeout(wrapToast, 0);

  /* navegação: som de abrir módulo / voltar ao menu e controle do ambiente */
  var origHome = window.renderHomeInner, origTool = window.renderToolInner;
  if (typeof origHome === "function") window.renderHomeInner = function () { var r = origHome.apply(this, arguments); Sound.setHome(true); Sound.play("home"); return r; };
  if (typeof origTool === "function") window.renderToolInner = function () { Sound.setHome(false); Sound.play("module"); return origTool.apply(this, arguments); };

  /* tema: acorde de apresentação da nova paleta */
  var origTheme = window.setTheme;
  if (typeof origTheme === "function") window.setTheme = function (theme, silent) {
    var r = origTheme.call(this, theme, true);
    if (!silent) Sound.play("theme");
    return r;
  };

  /* estado inicial: restaura o botão conforme a preferência salva */
  setTimeout(function () { loadCfg(); syncButtons(); }, 0);
})();

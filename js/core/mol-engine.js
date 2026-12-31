/* CHEM.OS — motor de moléculas do menu (canvas 2D, sem dependências) — v2.

   Fundo vivo da tela inicial: moléculas reais se montam átomo por átomo, flutuam, giram, colidem e se desfazem.

   O que há de novo nesta geração:
   - GEOMETRIA 3D REAL (js/data/molecule-lib.js, gerada com RDKit por tools/gen-molecules.py): 39 moléculas, de H₂ à cafeína e
     ao ibuprofeno, com ângulos e comprimentos de ligação corretos. Dois estilos: bola-e-vareta 3D (perspectiva, sombreamento
     esférico, névoa de profundidade) e esquemático 2D (fórmula estrutural esquelética). Troca pelo chip "estilo".
   - REAÇÕES QUÍMICAS encenadas: reagentes se formam, aproximam-se e colidem; as ligações se rompem e os MESMOS átomos voam
     até as posições dos produtos (balanceamento respeitado). Aparecem a equação e o ΔH (calculado das entalpias de formação).
     Clicar numa molécula da cena abre o Balanceador (módulo 1) já com a equação.
   - FÍSICA: movimento browniano, colisões elásticas entre moléculas (massa ∝ nº de átomos), arrastar e lançar com o mouse.
   - mesmas garantias de antes: cor do tema, pausa com aba oculta, para fora do menu, prefers-reduced-motion (quadro
     estático), qualidade adaptativa, DPR até 2, clique em molécula abre a Massa molar, sons espaciais (js/core/sound-engine.js).

   API: window.MolEngine = { mount, unmount, toggle, isOn, state, peek, bench, library, reactions, style, setStyle, react, spawn }. */
(function () {
  "use strict";
  if (typeof document === "undefined") return;

  var HEADLESS = /jsdom/i.test(navigator.userAgent || "");
  var TAU = Math.PI * 2;

  /* ---------------- biblioteca (dados gerados) ---------------- */
  var EL3 = { H: { r: .30, tone: .46 }, C: { r: .46, tone: -.28 }, N: { r: .43, tone: .12 }, O: { r: .41, tone: .06 }, S: { r: .56, tone: .2 }, Cl: { r: .54, tone: .2 } };
  var LIB = [], BY = {};
  function prep(r) {
    var n = r.a.length, d = { id: r.id, n: r.n, f: r.f, ascii: r.q, w: r.w || 1, all: !!r.x, b: r.b, N: n, el: [], X: [], Y: [], Z: [], x2: [], y2: [], has2: [], lab: [], adj: [], rg: (r.r || []).map(function (c) { return [c[0] / 100, c[1] / 100]; }), m: null };
    var rad2 = 0, rad3 = 0, h;
    r.a.forEach(function (a, k) {
      h = a.length >= 6;
      d.el.push(a[0]); d.X.push(a[1] / 100); d.Y.push(a[2] / 100); d.Z.push(a[3] / 100); d.has2.push(h);
      d.x2.push(h ? a[4] / 100 : 0); d.y2.push(h ? a[5] / 100 : 0);
      d.lab.push(r.x ? a[0] : (a.length > 6 ? a[6] : ""));
      rad3 = Math.max(rad3, Math.hypot(a[1], a[2], a[3]) / 100); if (h) rad2 = Math.max(rad2, Math.hypot(a[4], a[5]) / 100);
      d.adj.push([]);
    });
    r.b.forEach(function (b) { d.adj[b[0]].push(b[1]); d.adj[b[1]].push(b[0]); });
    d.rad = Math.max(rad2 + .7, (rad3 + .9) / 1.5);                     // raio em "comprimentos de ligação" (1 ≈ 1,5 Å)
    return d;
  }
  function initLib() { (window.MOL_LIB || []).forEach(function (r) { var d = prep(r); LIB.push(d); BY[d.id] = d; }); }
  function massOf(d) {                                                // mesma conta do módulo Massa molar
    if (d.m !== null) return d.m;
    try { var r = typeof parseFormula === "function" ? parseFormula(d.ascii) : null; d.m = r && r.totalMass ? r.totalMass.toFixed(3).replace(".", ",") : ""; } catch (e) { d.m = ""; }
    return d.m;
  }
  initLib();

  /* ---------------- reações (entalpias de formação em fase gasosa, kJ/mol, 298 K) ---------------- */
  var DHF = { h2: 0, o2: 0, n2: 0, h2o: -241.8, co2: -393.5, ch4: -74.9, nh3: -45.9, etoh: -234.8, co: -110.5, c2h6: -84.0, c2h4: 52.4, h2o2: -136.3 };
  var RX = [
    { id: "h2o", nome: "Formação da água", re: [[2, "h2"], [1, "o2"]], pr: [[2, "h2o"]] },
    { id: "ch4", nome: "Combustão do metano", re: [[1, "ch4"], [2, "o2"]], pr: [[1, "co2"], [2, "h2o"]] },
    { id: "nh3", nome: "Síntese da amônia (Haber-Bosch)", re: [[1, "n2"], [3, "h2"]], pr: [[2, "nh3"]] },
    { id: "etoh", nome: "Combustão do etanol", re: [[1, "etoh"], [3, "o2"]], pr: [[2, "co2"], [3, "h2o"]] },
    { id: "co", nome: "Oxidação do monóxido de carbono", re: [[2, "co"], [1, "o2"]], pr: [[2, "co2"]] },
    { id: "c2h4", nome: "Hidrogenação do eteno", re: [[1, "c2h4"], [1, "h2"]], pr: [[1, "c2h6"]] },
    { id: "h2o2", nome: "Decomposição da água oxigenada", re: [[2, "h2o2"]], pr: [[2, "h2o"], [1, "o2"]] }
  ];
  function sum(list) { return list.reduce(function (t, x) { return t + x[0] * DHF[x[1]]; }, 0); }
  RX.forEach(function (r) {
    r.dh = Math.round(sum(r.pr) - sum(r.re));
    function eq(list, uni) { return list.map(function (x) { var d = BY[x[1]]; return (x[0] > 1 ? x[0] + " " : "") + (d ? (uni ? d.f : d.ascii) : x[1]); }).join(" + "); }
    r.eq = eq(r.re, true) + " → " + eq(r.pr, true);
    r.ascii = r.re.map(function (x) { return BY[x[1]] ? BY[x[1]].ascii : x[1]; }).join(" + ") + " -> " + r.pr.map(function (x) { return BY[x[1]] ? BY[x[1]].ascii : x[1]; }).join(" + ");   // sem coeficientes: o Balanceador acha
  });

  /* ---------------- camadas de profundidade ---------------- */
  var LAYERS = [
    { s: .64, a: .17, v: .5, w: .34, cap: false },   // fundo
    { s: .86, a: .27, v: .8, w: .40, cap: false },   // meio
    { s: 1.1, a: .40, v: 1.1, w: .26, cap: true }    // frente
  ];

  /* ---------------- utilidades ---------------- */
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ease3(x) { return 1 - Math.pow(1 - x, 3); }
  function inOut(x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function back(x) { var c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  function rotM(rx, ry, rz, o) {                                      // R = Rz·Ry·Rx
    var cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    o[0] = cz * cy; o[1] = cz * sy * sx - sz * cx; o[2] = cz * sy * cx + sz * sx;
    o[3] = sz * cy; o[4] = sz * sy * sx + cz * cx; o[5] = sz * sy * cx - cz * sx;
    o[6] = -sy; o[7] = cy * sx; o[8] = cy * cx;
  }

  /* ---------------- estado ---------------- */
  var cv = null, ctx = null, wrap = null, host = null, cliRow = null;
  var W = 0, H = 0, dpr = 1, color = [51, 255, 102], bgLum = 0, colKey = "";
  var mols = [], dust = [], fx = [], recent = [], raf = 0, last = 0, ema = 1 / 60, slow = 0, lowQ = false;
  var ptr = { x: -999, y: -999 }, hover = null, par = 0, ro = null, themeMo = null, reduce = false, mq = null;
  var scene = null, nextRx = 0, drag = null, lastDrag = 0, SPR = {};

  function prefs() { try { return typeof loadPrefs === "function" ? loadPrefs() : {}; } catch (e) { return {}; } }
  // Sem escolha salva, a animação começa desligada em telas pequenas: ela pesa em celulares simples.
  function prefOn() {
    var v = prefs().molAnim;
    return v === undefined ? !(window.matchMedia && window.matchMedia("(max-width: 640px)").matches) : v !== false;
  }
  function isOn() { return prefOn(); }
  var curStyle = prefs().molStyle === "2d" ? "2d" : "3d", curReact = prefs().molReact !== false;     // em cache: lidos do armazenamento só ao montar/alterar
  function styleNow() { return curStyle; }
  function reactOn() { return curReact; }

  function readColor() {
    var v = "", i, s, m;
    try { v = getComputedStyle(document.body).getPropertyValue("--text-color").trim(); } catch (e) { /* mantém a cor anterior */ }
    if (!v || !ctx) return;
    ctx.fillStyle = "#000"; ctx.fillStyle = v; s = ctx.fillStyle;
    if (s.charAt(0) === "#") { i = parseInt(s.slice(1), 16); color = [(i >> 16) & 255, (i >> 8) & 255, i & 255]; }
    else { m = s.match(/[\d.]+/g); if (m && m.length >= 3) color = [+m[0], +m[1], +m[2]]; }
    bgLum = (.299 * color[0] + .587 * color[1] + .114 * color[2]) / 255;    // texto claro => tema escuro
    var k = color.join(","); if (k !== colKey) { colKey = k; SPR = {}; }       // trocou o tema: refaz os sprites das esferas
  }
  function rgba(a) { return "rgba(" + color[0] + "," + color[1] + "," + color[2] + "," + (a < 0 ? 0 : a > 1 ? 1 : a).toFixed(3) + ")"; }
  function mix(c, t, k) { return [Math.round(c[0] + (t[0] - c[0]) * k), Math.round(c[1] + (t[1] - c[1]) * k), Math.round(c[2] + (t[2] - c[2]) * k)]; }

  /* esfera sombreada pré-renderizada (um sprite por elemento, na cor do tema) */
  function sprite(el) {
    var s = SPR[el]; if (s) return s;
    var cfg = EL3[el] || EL3.C, S = 64, c = document.createElement("canvas"); c.width = c.height = S;
    var g = c.getContext("2d"), base = cfg.tone >= 0 ? mix(color, [255, 255, 255], cfg.tone) : mix(color, [0, 0, 0], -cfg.tone), hi = mix(base, [255, 255, 255], .62), lo = mix(base, [0, 0, 0], .62);
    var gr = g.createRadialGradient(S * .36, S * .33, S * .03, S * .5, S * .5, S * .52);
    gr.addColorStop(0, "rgb(" + hi + ")"); gr.addColorStop(.38, "rgb(" + base + ")"); gr.addColorStop(1, "rgb(" + lo + ")");
    g.fillStyle = gr; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 1, 0, TAU); g.fill();
    return (SPR[el] = c);
  }

  /* ---------------- criação ---------------- */
  function pickDef() {
    var tot = 0, i, d, r;
    for (i = 0; i < LIB.length; i++) if (recent.indexOf(LIB[i]) < 0) tot += LIB[i].w;
    r = Math.random() * tot;
    for (i = 0; i < LIB.length; i++) { d = LIB[i]; if (recent.indexOf(d) >= 0) continue; r -= d.w; if (r <= 0) break; }
    recent.push(d); if (recent.length > 10) recent.shift();
    return d;
  }
  function pickLayer() {
    var r = Math.random(), i, front = 0;
    for (i = 0; i < mols.length; i++) if (mols[i].ly.cap && !mols[i].rx) front++;
    if (front >= 2) return LAYERS[Math.random() < .5 ? 0 : 1];
    for (i = 0; i < LAYERS.length; i++) { r -= LAYERS[i].w; if (r <= 0) return LAYERS[i]; }
    return LAYERS[1];
  }
  function bfsOrder(d) {                                              // a molécula "cresce" a partir de um átomo aleatório
    var n = d.N, start = (Math.random() * n) | 0, ord = new Array(n), q = [start], seen = {}, maxd = 1, k, cur;
    seen[start] = 1; ord[start] = 0;
    for (k = 0; k < q.length; k++) { cur = q[k]; d.adj[cur].forEach(function (j) { if (!seen[j]) { seen[j] = 1; ord[j] = ord[cur] + 1; maxd = Math.max(maxd, ord[j]); q.push(j); } }); }
    return ord.map(function (v) { return v / maxd; });
  }
  function make(d, o) {                                               // cria uma instância (aleatória, ou com posição/camada dadas)
    o = o || {};
    var ly = o.ly || pickLayer(), L = (W < 640 ? 23 : 32) * ly.s * (o.big || 1), R = d.rad * L, tries = 14, x, y, ok, k, other, n = d.N;
    if (o.x != null) { x = o.x; y = o.y; }
    else {
      do {
        var x0 = (W > 900 && ly.s > .8) ? W * .46 : 0;                    // em telas largas, meio e frente preferem a metade direita
        x = rnd(Math.max(R * .6, x0), Math.max(R * .6 + 1, W - R * .6)); y = rnd(R * .6, Math.max(R * .6 + 1, H - R * .6)); ok = true;
        for (k = 0; k < mols.length; k++) { other = mols[k]; if (Math.hypot(other.x - x, other.y - y) < (other.R + R) * .78) { ok = false; break; } }
      } while (!ok && --tries > 0);
    }
    var sc = d.el.map(function () { var a = rnd(0, TAU), b = rnd(-1, 1), m = rnd(1.1, 2.3), s = Math.sqrt(1 - b * b); return [Math.cos(a) * s * m, Math.sin(a) * s * m, b * m]; });
    var form = 1.5 + n * .05, life = o.life || rnd(7, 14), sp = rnd(5, 12) * ly.v, ang = rnd(0, TAU);
    return {
      d: d, ly: ly, L: L, R: R, x: x, y: y, vx: o.vx != null ? o.vx : Math.cos(ang) * sp, vy: o.vy != null ? o.vy : Math.sin(ang) * sp, ex: 0, ey: 0,
      rot: rnd(0, TAU), vr: rnd(-.14, .14) * ly.v, ax: rnd(0, TAU), ay: rnd(0, TAU), az: rnd(0, TAU), wx: rnd(-.3, .3) * ly.v, wy: rnd(-.36, .36) * ly.v, wz: rnd(-.2, .2) * ly.v,
      form: o.form || form, life: life, out: 1.4, t: o.settled ? form + rnd(0, life * .6) : -(o.delay || 0), ord: o.ord || bfsOrder(d), sc: sc,
      ping: o.settled ? 9 : -1, ph: rnd(0, 6.28), g: 0, bv: -1, hl: 0, flash: 0, held: false, rxk: o.rxk || 0, rx: !!o.rxk,
      R9: new Array(9), px: new Array(n), py: new Array(n), pz: new Array(n), ps: new Array(n), vis: new Array(n), key: new Array(n + d.b.length), it: null
    };
  }
  function target() {
    var n = Math.round((W * H) / 95000), max = W < 640 ? 5 : 8;
    n = clamp(n, 3, max); n = lowQ ? Math.max(2, Math.round(n * .6)) : n;
    return scene ? Math.min(n, 2) : n;                                 // durante uma reação o resto do palco fica quase vazio
  }
  function makeDust() {
    dust = []; if (lowQ) return;
    var n = clamp(Math.round(W * H / 14000), 10, 48), i;
    for (i = 0; i < n; i++) dust.push({ x: rnd(0, W), y: rnd(0, H), r: rnd(.5, 1.3), v: rnd(2, 7), ph: rnd(0, 6.28), s: rnd(.6, 1.6) });
  }
  function molSound(name, m, extra) {                                 // som espacial: pan = posição na tela; plano de fundo = mais distante e úmido
    try {
      if (window.Sound) window.Sound.play(name, Object.assign({ n: m.d.N, ords: m.ord.slice().sort(function (a, b) { return a - b; }), form: m.form, pan: clamp((m.x / (W || 1)) * 2 - 1, -1, 1) * .8, depth: m.ly.s, seed: m.d.n.length }, extra || {}));
    } catch (e) { /* som nunca pode quebrar a animação */ }
  }
  function yoff(m) { return -par * .12 * m.ly.v; }

  /* ---------------- posição de um átomo (em px, relativa ao centro da molécula) ---------------- */
  function atomPos(m, i, e, now, o) {
    var d = m.d, L = m.L, jx = 0, jy = 0, jz = 0, c, s, lx, ly, lz, R = m.R9;
    if (now) { jx = Math.sin(now * 2.6 + m.ph + i * 1.9); jy = Math.cos(now * 2.2 + m.ph + i * 1.3); jz = Math.sin(now * 1.9 + m.ph + i * .7); }   // vibração térmica
    if (m.s3) {
      var k3 = L / 1.5;
      lx = (d.X[i] + m.sc[i][0] * 1.5 * e + jx * .035) * k3; ly = (d.Y[i] + m.sc[i][1] * 1.5 * e + jy * .035) * k3; lz = (d.Z[i] + m.sc[i][2] * 1.5 * e + jz * .035) * k3;
      o[0] = R[0] * lx + R[1] * ly + R[2] * lz; o[1] = R[3] * lx + R[4] * ly + R[5] * lz; o[2] = R[6] * lx + R[7] * ly + R[8] * lz;
    } else {
      lx = (d.x2[i] + m.sc[i][0] * e) * L + jx * L * .012; ly = (d.y2[i] + m.sc[i][1] * e) * L + jy * L * .012; c = Math.cos(m.rot); s = Math.sin(m.rot);
      o[0] = c * lx - s * ly; o[1] = s * lx + c * ly; o[2] = 0;
    }
  }
  function prepRot(m) { m.s3 = styleNow() === "3d"; if (m.s3) rotM(m.ax, m.ay, m.az, m.R9); }
  var TMP = [0, 0, 0];

  /* ---------------- física ---------------- */
  function collide(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), min = (a.R + b.R) * .6;
    if (dist >= min || dist < 1e-3) return;
    var nx = dx / dist, ny = dy / dist, ma = a.d.N, mb = b.d.N, va = (a.vx + a.ex) * nx + (a.vy + a.ey) * ny, vb = (b.vx + b.ex) * nx + (b.vy + b.ey) * ny;
    if (va - vb > 0) {                                                  // aproximando-se: troca de momento (colisão elástica ao longo da normal)
      var j = 2 * (va - vb) / (ma + mb);
      a.ex -= j * mb * nx; a.ey -= j * mb * ny; b.ex += j * ma * nx; b.ey += j * ma * ny;
      a.flash = b.flash = .7;
    }
    var push = (min - dist) * .5; a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    a.wx += rnd(-.5, .5); b.wy += rnd(-.5, .5);                          // o choque faz girar
  }

  function update(dt) {
    var i, j, m, f, k, dx, dy, dist, mx, spd, vmax;
    for (i = mols.length - 1; i >= 0; i--) {
      m = mols[i]; m.t += dt;
      if (m.t < 0) continue;
      if (!m.snd) { m.snd = 1; if (m.rxk !== 2) molSound("molForm", m); }
      if (m.rxk === 2) f = m.t < m.form + m.life ? 1 : 1 - (m.t - m.form - m.life) / m.out;           // produto: já nasce inteiro, só os átomos viajam
      else if (m.t < m.form) f = m.t / m.form; else if (m.t < m.form + m.life) f = 1; else f = 1 - (m.t - m.form - m.life) / m.out;
      if (f <= 0) { mols.splice(i, 1); continue; }
      m.g = f;
      if (m.ping >= 0) m.ping += dt; else if (m.t >= m.form) { m.ping = 0; molSound("molPing", m); }
      m.flash = Math.max(0, m.flash - dt * 2.2);
      m.rot += m.vr * dt; m.ax += m.wx * dt; m.ay += m.wy * dt; m.az += m.wz * dt;
      if (m.held) continue;
      if (m.appr) {                                                     // reagente em aproximação: acelera rumo ao ponto de colisão
        dx = scene.cx - m.x; dy = scene.cy - m.y; dist = Math.hypot(dx, dy) || 1; spd = Math.min(230, 40 + scene.tA * 70);
        m.vx += (dx / dist * spd - m.vx) * Math.min(1, dt * 2.2); m.vy += (dy / dist * spd - m.vy) * Math.min(1, dt * 2.2);
        m.x += m.vx * dt; m.y += m.vy * dt; continue;
      }
      vmax = 15 * m.ly.v; m.vx += rnd(-1, 1) * 7 * dt * m.ly.v; m.vy += rnd(-1, 1) * 7 * dt * m.ly.v;      // movimento browniano
      spd = Math.hypot(m.vx, m.vy); if (spd > vmax) { m.vx *= vmax / spd; m.vy *= vmax / spd; }
      var dec = Math.exp(-1.7 * dt); m.ex *= dec; m.ey *= dec;                                              // impulso de colisão/arremesso se dissipa
      m.x += (m.vx + m.ex) * dt; m.y += (m.vy + m.ey) * dt;
      mx = m.R * .5;                                                    // rebate suave nas bordas
      if (m.x < mx) { m.x = mx; m.vx = Math.abs(m.vx); m.ex = Math.abs(m.ex); } else if (m.x > W - mx) { m.x = W - mx; m.vx = -Math.abs(m.vx); m.ex = -Math.abs(m.ex); }
      if (m.y < mx) { m.y = mx; m.vy = Math.abs(m.vy); m.ey = Math.abs(m.ey); } else if (m.y > H - mx) { m.y = H - mx; m.vy = -Math.abs(m.vy); m.ey = -Math.abs(m.ey); }
      dx = m.x - ptr.x; dy = m.y - ptr.y; dist = Math.hypot(dx, dy);       // o cursor afasta de leve as moléculas próximas
      if (dist < 150 && dist > 1 && !drag) { k = (1 - dist / 150) * 46 * m.ly.v * dt; m.x += dx / dist * k; m.y += dy / dist * k; }
    }
    for (i = 0; i < mols.length; i++) for (j = i + 1; j < mols.length; j++) {          // colisões entre moléculas do mesmo plano
      if (mols[i].ly === mols[j].ly && mols[i].g > .6 && mols[j].g > .6 && !mols[i].appr && !mols[j].appr) collide(mols[i], mols[j]);
    }
    par += (Math.min(host ? host.scrollTop : 0, 500) - par) * Math.min(1, dt * 5);      // paralaxe com a rolagem
    for (i = 0; i < mols.length; i++) { m = mols[i]; m.hl += (((m === hover || m.held) ? 1 : 0) - m.hl) * Math.min(1, dt * 9); }
    var want = target(), ord = 0; for (i = 0; i < mols.length; i++) if (!mols[i].rx) ord++;
    if (ord < want && (!update.cool || (update.cool -= dt) <= 0)) { mols.push(make(pickDef(), { delay: rnd(.1, .9) })); update.cool = rnd(.5, 1.6); }
    for (i = 0; i < dust.length; i++) { var p = dust[i]; p.y -= p.v * dt; p.ph += p.s * dt; if (p.y < -4) { p.y = H + 4; p.x = rnd(0, W); } }
    for (i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t >= fx[i].dur) fx.splice(i, 1); }
    stepScene(dt);
  }

  /* ---------------- reações encenadas ---------------- */
  function canScene(force) { return !!cv && !reduce && !scene && (force || (!lowQ && reactOn())) && W >= 760 && H >= 360 && !drag; }   // `force`: pedido explícito (comando mol react)
  function expand(list) { var out = []; list.forEach(function (x) { for (var k = 0; k < x[0]; k++) out.push(BY[x[1]]); }); return out; }
  function startScene(id, force) {
    if (!canScene(force)) return false;
    var rx = id ? RX.filter(function (r) { return r.id === id; })[0] : RX[(Math.random() * RX.length) | 0];
    if (!rx || !rx.re.concat(rx.pr).every(function (x) { return BY[x[1]]; })) return false;
    var cx = Math.max(W * .70, 520), cy = clamp(H * .2, 105, 135), reag = expand(rx.re), D = clamp(W * .12, 100, 170), big = 1.05, m;   // palco: o alto à direita do cabeçalho (acima dos chips, que são opacos)
    mols.forEach(function (o) { o.life = Math.min(o.life, Math.max(0, o.t - o.form) + 2.2); });      // o palco se esvazia para a cena
    scene = { rx: rx, phase: "form", t: 0, tA: 0, cx: cx, cy: cy, reag: [], caption: 0, endT: 0 };
    reag.forEach(function (d, k) {
      var side = k % 2 ? 1 : -1, row = Math.floor(k / 2), cnt = Math.ceil(reag.length / 2);
      m = make(d, { x: cx + side * D, y: cy + (row - (cnt - 1) / 2) * 78 + rnd(-6, 6), ly: LAYERS[2], big: big, vx: 0, vy: 0, life: 999, delay: k * .22, rxk: 1 });
      m.rxId = rx.id; scene.reag.push(m); mols.push(m);
    });
    return true;
  }
  function product(d, cx, cy, vx, vy) {
    return make(d, { x: cx, y: cy, ly: LAYERS[2], big: 1.05, vx: vx, vy: vy, life: 7.5, form: 1.7, ord: d.el.map(function () { return 0; }), rxk: 2 });
  }
  function react() {
    var rx = scene.rx, i, k, prods = [], srcs = [], tgts = {}, C = { x: scene.cx, y: scene.cy };
    scene.reag.forEach(function (m) {
      prepRot(m);
      for (i = 0; i < m.d.N; i++) { atomPos(m, i, 0, 0, TMP); (srcs[m.d.el[i]] = srcs[m.d.el[i]] || []).push([m.x + TMP[0], m.y + yoff(m) + TMP[1], TMP[2]]); }
    });
    expand(rx.pr).forEach(function (d, n, arr) {
      var px = C.x + (n - (arr.length - 1) / 2) * 112, py = C.y + ((n % 2) ? 20 : -20), p = product(d, px, py, (px - C.x) * .22, rnd(-12, 12));
      p.rxId = rx.id; prepRot(p); prods.push(p);
    });
    prods.forEach(function (p) {                                          // alvos: onde cada átomo do produto "pousa" no mundo
      for (i = 0; i < p.d.N; i++) { atomPos(p, i, 0, 0, TMP); (tgts[p.d.el[i]] = tgts[p.d.el[i]] || []).push({ p: p, i: i, x: p.x + TMP[0], y: p.y + yoff(p) + TMP[1], z: TMP[2] }); }
    });
    Object.keys(tgts).forEach(function (el) {                             // casamento guloso por proximidade: o mesmo átomo que estava no reagente chega ao produto
      var pairs = [], used = {}, usedS = {}, S = srcs[el] || [];
      tgts[el].forEach(function (t, a) { S.forEach(function (s, b) { pairs.push([Math.hypot(t.x - s[0], t.y - s[1], t.z - s[2]), a, b]); }); });
      pairs.sort(function (u, v) { return u[0] - v[0]; });
      pairs.forEach(function (pr) {
        if (used[pr[1]] || usedS[pr[2]]) return; used[pr[1]] = usedS[pr[2]] = 1;
        var t = tgts[el][pr[1]], s = S[pr[2]], p = t.p, rel = [s[0] - p.x, s[1] - (p.y + yoff(p)), s[2]], d = p.d, R = p.R9, k3 = p.L / 1.5, lx, ly, lz, c, sn;
        if (styleNow() === "3d") {                                       // desfaz a rotação: deslocamento no referencial da molécula (em unidades de 1,5 Å)
          lx = (R[0] * rel[0] + R[3] * rel[1] + R[6] * rel[2]) / k3; ly = (R[1] * rel[0] + R[4] * rel[1] + R[7] * rel[2]) / k3; lz = (R[2] * rel[0] + R[5] * rel[1] + R[8] * rel[2]) / k3;
          p.sc[t.i] = [(lx - d.X[t.i]) / 1.5, (ly - d.Y[t.i]) / 1.5, (lz - d.Z[t.i]) / 1.5];
        } else {
          c = Math.cos(-p.rot); sn = Math.sin(-p.rot); lx = (c * rel[0] - sn * rel[1]) / p.L; ly = (sn * rel[0] + c * rel[1]) / p.L;
          p.sc[t.i] = [lx - d.x2[t.i], ly - d.y2[t.i], 0];
        }
      });
    });
    mols = mols.filter(function (m) { return !m.rx || m.rxk === 2; });    // reagentes saem de cena: seus átomos já estão nos produtos
    prods.forEach(function (p) { mols.push(p); });
    scene.prods = prods; scene.phase = "react"; scene.t = 0;
    fx.push({ k: "ring", x: C.x, y: C.y, t: 0, dur: 1.3 }, { k: "flash", x: C.x, y: C.y, t: 0, dur: .9 });
    for (k = 0; k < 14; k++) fx.push({ k: "spark", x: C.x, y: C.y, a: rnd(0, TAU), v: rnd(120, 260), t: 0, dur: rnd(.5, 1) });
    try { if (window.Sound) window.Sound.play("react", { pan: clamp((C.x / (W || 1)) * 2 - 1, -1, 1) * .8 }); } catch (e) { /* sem som */ }
  }
  function stepScene(dt) {
    if (!scene) {
      if (!cv || reduce || HEADLESS) return;
      if ((nextRx -= dt) <= 0) { nextRx = rnd(26, 40); startScene(); }
      return;
    }
    scene.t += dt;
    if (scene.phase === "form") {
      if (scene.reag.every(function (m) { return m.g >= .999; }) && scene.t > 2.4) { scene.phase = "approach"; scene.tA = 0; scene.reag.forEach(function (m) { m.appr = true; }); }
    } else if (scene.phase === "approach") {
      scene.tA += dt;
      var ad = 0; scene.reag.forEach(function (m) { ad += Math.hypot(m.x - scene.cx, m.y - scene.cy); }); ad /= scene.reag.length;
      if (ad < 62 || scene.tA > 6.5) react();
    } else if (scene.phase === "react") {
      if (scene.t > 7.4) { scene = null; nextRx = rnd(26, 40); }
    }
  }
  function endSceneNow() {                                               // ex.: troca de estilo no meio da cena
    if (!scene) return;
    if (scene.phase !== "react") { mols = mols.filter(function (m) { return !m.rx; }); }
    else mols.forEach(function (m) { if (m.rx) m.sc.forEach(function (s) { s[0] = s[1] = s[2] = 0; }); });
    scene = null; nextRx = rnd(18, 26);
  }

  /* ---------------- desenho: 2D esquelético ---------------- */
  function bond2D(m, a, b, ord, al) {
    var d = m.d, L = m.L, x1 = m.px[a], y1 = m.py[a], x2 = m.px[b], y2 = m.py[b];
    var dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy); if (len < 1) return;
    var ux = dx / len, uy = dy / len, nx = -uy, ny = ux, la = d.lab[a], lb = d.lab[b];
    var ra = la ? L * (.2 + .13 * Math.min(la.length, 2)) : 0, rb = lb ? L * (.2 + .13 * Math.min(lb.length, 2)) : 0;
    var sx = x1 + ux * ra, sy = y1 + uy * ra, ex = x2 - ux * rb, ey = y2 - uy * rb, off = L * .17, i, side, rc, mxp = (x1 + x2) / 2, myp = (y1 + y2) / 2, best = 1e9, bx = 0, by = 0, dd;
    function seg(ox, oy, sh) { ctx.moveTo(sx + ox + ux * sh, sy + oy + uy * sh); ctx.lineTo(ex + ox - ux * sh, ey + oy - uy * sh); }
    ctx.beginPath();
    if (ord === 1) seg(0, 0, 0);
    else if (ord === 3) { seg(0, 0, 0); seg(nx * off * 1.15, ny * off * 1.15, 0); seg(-nx * off * 1.15, -ny * off * 1.15, 0); }
    else {
      for (i = 0; i < m.rc.length; i++) { rc = m.rc[i]; dd = Math.hypot(rc[0] - mxp, rc[1] - myp); if (dd < best) { best = dd; bx = rc[0]; by = rc[1]; } }   // anel: 2ª linha do lado de dentro
      if (best < L * 1.15) { side = ((bx - mxp) * nx + (by - myp) * ny) >= 0 ? 1 : -1; seg(0, 0, 0); seg(nx * off * side, ny * off * side, len * .14); }
      else { seg(nx * off * .5, ny * off * .5, 0); seg(-nx * off * .5, -ny * off * .5, 0); }
    }
    ctx.strokeStyle = rgba(al); ctx.stroke();
  }
  function draw2D(m, A) {
    var d = m.d, n = d.N, i, b, v, e, p, L = m.L, c = Math.cos(m.rot), s = Math.sin(m.rot);
    m.rc = d.rg.map(function (r) { return [(c * r[0] - s * r[1]) * L, (s * r[0] + c * r[1]) * L]; });
    ctx.lineWidth = .9 + m.ly.s * .75; ctx.lineCap = "round";
    for (i = 0; i < d.b.length; i++) {
      b = d.b[i]; if (!d.has2[b[0]] || !d.has2[b[1]]) continue;
      v = m.bv >= 0 ? m.bv : clamp((Math.min(m.vis[b[0]], m.vis[b[1]]) - .55) / .45, 0, 1); if (v > .01) bond2D(m, b[0], b[1], b[2], A * v);
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = Math.max(11, L * .72) + "px VT323, 'IBM Plex Mono', monospace";
    for (i = 0; i < n; i++) {
      if (!d.has2[i]) continue; v = m.vis[i]; p = d.lab[i];
      if (p) {
        e = clamp((v - .35) / .65, 0, 1); if (e <= .01) continue;
        ctx.save(); ctx.translate(m.px[i], m.py[i]); ctx.scale(.7 + .3 * back(e), .7 + .3 * back(e)); ctx.fillStyle = rgba(Math.min(1, A * 1.9 * e));
        ctx.textAlign = "left"; ctx.fillText(p, -ctx.measureText(p.charAt(0)).width / 2, 0); ctx.restore();
      } else if (v > .02 && v < .98) { ctx.beginPath(); ctx.arc(m.px[i], m.py[i], L * .07 * (1 + (1 - v) * 1.6), 0, TAU); ctx.fillStyle = rgba(A * 1.6 * (1 - v * .8)); ctx.fill(); }
    }
  }

  /* ---------------- desenho: 3D bola-e-vareta ---------------- */
  function draw3D(m, A) {
    var d = m.d, n = d.N, nb = d.b.length, L = m.L, k3 = L / 1.5, i, j, a, b, it, x, y, r, cfg, key = m.key, order = m.it, dep, al, tx;
    if (!order || order.length !== n + nb) { order = m.it = new Array(n + nb); for (i = 0; i < n + nb; i++) order[i] = i; }
    for (j = 0; j < nb; j++) { a = d.b[j][0]; b = d.b[j][1]; key[j] = (m.pz[a] + m.pz[b]) / 2 - 2.5; }
    for (i = 0; i < n; i++) key[nb + i] = m.pz[i];
    order.sort(function (u, v) { return key[u] - key[v]; });                  // algoritmo do pintor: do fundo para a frente
    var zr = Math.max(d.rad * L, 1);
    ctx.lineCap = "round";
    for (j = 0; j < order.length; j++) {
      it = order[j];
      if (it < nb) {
        a = d.b[it][0]; b = d.b[it][1]; r = m.bv >= 0 ? m.bv : clamp((Math.min(m.vis[a], m.vis[b]) - .55) / .45, 0, 1); if (r < .01) continue;
        dep = clamp(.7 + .3 * ((m.pz[a] + m.pz[b]) / 2) / zr, .45, 1);
        var x1 = m.px[a], y1 = m.py[a], x2 = m.px[b], y2 = m.py[b], dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, w = Math.max(1.2, L * .11 * (m.ps[a] + m.ps[b]) / 2), ord = d.b[it][2], oo = w * 1.05, ex = x1 + dx * r, ey = y1 + dy * r;
        ctx.strokeStyle = rgba(A * .85 * r * dep); ctx.lineWidth = ord === 1 ? w : w * .62;
        ctx.beginPath();
        if (ord === 1) { ctx.moveTo(x1, y1); ctx.lineTo(ex, ey); }
        else if (ord === 2) { ctx.moveTo(x1 + nx * oo, y1 + ny * oo); ctx.lineTo(ex + nx * oo, ey + ny * oo); ctx.moveTo(x1 - nx * oo, y1 - ny * oo); ctx.lineTo(ex - nx * oo, ey - ny * oo); }
        else { ctx.moveTo(x1, y1); ctx.lineTo(ex, ey); ctx.moveTo(x1 + nx * oo * 1.6, y1 + ny * oo * 1.6); ctx.lineTo(ex + nx * oo * 1.6, ey + ny * oo * 1.6); ctx.moveTo(x1 - nx * oo * 1.6, y1 - ny * oo * 1.6); ctx.lineTo(ex - nx * oo * 1.6, ey - ny * oo * 1.6); }
        ctx.stroke();
      } else {
        i = it - nb; r = clamp((m.vis[i] - .05) / .6, 0, 1); if (r < .01) continue;
        cfg = EL3[d.el[i]] || EL3.C; x = m.px[i]; y = m.py[i]; var rad = Math.max(2, cfg.r * k3 * 1.1 * m.ps[i] * back(Math.min(1, r)) * .98);
        dep = clamp(.7 + .3 * m.pz[i] / zr, .45, 1); al = clamp(A * 1.9 * r * dep, 0, 1);
        ctx.globalAlpha = al; ctx.drawImage(sprite(d.el[i]), x - rad, y - rad, rad * 2, rad * 2); ctx.globalAlpha = 1;
        if (rad >= 8 && d.el[i] !== "C" && d.el[i] !== "H") {                 // letra do elemento sobre as esferas maiores (legível em tema claro e escuro)
          ctx.fillStyle = bgLum > .5 ? "rgba(0,0,0," + (al * .8).toFixed(3) + ")" : "rgba(255,255,255," + (al * .85).toFixed(3) + ")";
          tx = d.el[i]; ctx.font = Math.round(rad * 1.1) + "px VT323, 'IBM Plex Mono', monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(tx, x, y + rad * .04);
        }
      }
    }
  }

  function drawMol(m, now) {
    var d = m.d, n = d.N, L = m.L, i, v, e, g = m.g, ly = m.ly, A = ly.a * Math.min(1, g * 1.6) * (1 + m.hl * 1.3 + m.flash * 1.2), F, s;
    prepRot(m); F = Math.max(d.rad * L * 4.5, 120);
    var arr = m.rxk === 2, pe = arr ? 1 - ease3(clamp(m.t / m.form, 0, 1)) : 0;
    m.bv = arr ? clamp((m.t / m.form - .6) / .4, 0, 1) : -1;                  // produto de reação: ligações surgem quando os átomos chegam
    for (i = 0; i < n; i++) {
      if (arr) { v = 1; e = pe; } else { v = clamp((inOut(g) - m.ord[i] * .55) / .45, 0, 1); e = 1 - ease3(v); }
      m.vis[i] = v;
      atomPos(m, i, e, now, TMP); s = m.s3 ? F / (F - clamp(TMP[2], -F * .6, F * .6)) : 1;
      m.px[i] = TMP[0] * s; m.py[i] = TMP[1] * s; m.pz[i] = TMP[2]; m.ps[i] = s;
    }
    var hs = 1 + m.hl * .06;
    ctx.save(); ctx.translate(m.x, m.y + yoff(m)); if (hs !== 1) ctx.scale(hs, hs);
    if (m.s3) draw3D(m, A); else draw2D(m, A);
    if (m.ping >= 0 && m.ping < 1) { e = ease3(m.ping); ctx.beginPath(); ctx.arc(0, 0, m.R * (.45 + .75 * e), 0, TAU); ctx.lineWidth = 1; ctx.strokeStyle = rgba(ly.a * .9 * (1 - e)); ctx.stroke(); }
    ctx.restore();
    var capA = Math.max(ly.cap && !m.rx ? ly.a * 1.5 : 0, m.hl * .75) * clamp((g - .6) / .4, 0, 1);
    if (capA > .02) {                                                        // legenda técnica
      var txt = d.n.toUpperCase() + "  ·  " + d.f + (W >= 640 ? "  ·  " + massOf(d) + " g/mol" : "") + (m.hl > .5 ? (m.rx ? "  ›  balancear" : "  ›  abrir") : "");
      ctx.font = "13px VT323, 'IBM Plex Mono', monospace"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = rgba(capA);
      var tw = ctx.measureText(txt).width / 2; ctx.fillText(txt, clamp(m.x, tw + 6, W - tw - 6), Math.min(H - 6, m.y + yoff(m) + m.R + 6));
    }
  }

  function drawFx() {
    var i, f, e, n;
    for (i = 0; i < fx.length; i++) {
      f = fx[i]; e = f.t / f.dur; n = 1 - e;
      if (f.k === "ring") { ctx.beginPath(); ctx.arc(f.x, f.y, 20 + ease3(e) * 190, 0, TAU); ctx.lineWidth = 2.2 * n + .3; ctx.strokeStyle = rgba(.55 * n); ctx.stroke(); }
      else if (f.k === "flash") { var gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 120 + e * 80); gr.addColorStop(0, rgba(.5 * n)); gr.addColorStop(1, rgba(0)); ctx.fillStyle = gr; ctx.fillRect(f.x - 200, f.y - 200, 400, 400); }
      else if (f.k === "spark") { var d1 = f.v * ease3(e), d0 = Math.max(0, d1 - 16); ctx.beginPath(); ctx.moveTo(f.x + Math.cos(f.a) * d0, f.y + Math.sin(f.a) * d0); ctx.lineTo(f.x + Math.cos(f.a) * d1, f.y + Math.sin(f.a) * d1); ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(.7 * n); ctx.stroke(); }
    }
    if (scene && scene.caption > .02) {                                      // equação + ΔH
      var rx = scene.rx, a = clamp(scene.caption, 0, 1), y = scene.cy - 84, exo = rx.dh < 0;
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.font = "22px VT323, 'IBM Plex Mono', monospace"; ctx.fillStyle = rgba(.75 * a); ctx.fillText(rx.eq, clamp(scene.cx, 200, W - 200), y);
      ctx.font = "14px VT323, 'IBM Plex Mono', monospace"; ctx.fillStyle = rgba(.5 * a);
      ctx.fillText(rx.nome + "  ·  " + (exo ? "libera ≈ " + (-rx.dh) : "absorve ≈ " + rx.dh) + " kJ (gases)", clamp(scene.cx, 200, W - 200), y + 20);
    }
  }

  function draw(now) {
    var i, p, tw;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    for (i = 0; i < dust.length; i++) { p = dust[i]; tw = .5 + .5 * Math.sin(p.ph); ctx.fillStyle = rgba(.05 + .1 * tw); ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); }
    mols.sort(function (a, b) { return a.ly.s - b.ly.s; });                      // do fundo para a frente
    if (scene) { var tgt = scene.phase === "form" ? .0 : 1; scene.caption += (tgt - scene.caption) * .06; if (scene.phase === "form" && scene.t > .6) scene.caption = Math.min(1, scene.caption + .03); }
    for (i = 0; i < mols.length; i++) if (mols[i].t >= 0) drawMol(mols[i], now);
    drawFx();
  }

  /* ---------------- laço principal ---------------- */
  function frame(ts) {
    raf = 0;
    if (!cv || !cv.isConnected) { teardown(); return; }
    var dt = Math.min(.05, Math.max(0, (ts - last) / 1000)); last = ts;
    ema = ema * .94 + dt * .06;
    if (!lowQ && ts > 3000) { if (ema > .027) { if (++slow > 120) { lowQ = true; dust = []; if (scene) endSceneNow(); } } else slow = Math.max(0, slow - 1); }
    update(dt); draw(ts / 1000);
    raf = requestAnimationFrame(frame);
  }
  function startLoop() { if (!raf && !reduce && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stopLoop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  function layoutStatic() {
    mols = []; var i, n = target();
    for (i = 0; i < n; i++) { var m = make(pickDef(), { settled: true }); m.g = 1; m.ping = 9; m.vx = m.vy = m.vr = m.wx = m.wy = m.wz = 0; mols.push(m); }
    makeDust(); draw(0);
  }
  function fit() {
    if (!cv || !host || !wrap) return;
    var vr = host.getBoundingClientRect(), wr = wrap.getBoundingClientRect(), cr = cliRow ? cliRow.offsetHeight + 18 : 0;
    var nw = Math.max(0, host.clientWidth), nh = Math.max(0, host.clientHeight - cr);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (nw < 40 || nh < 40) return;
    var changed = Math.abs(nw - W) > 1 || Math.abs(nh - H) > 1;
    W = nw; H = nh;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + "px"; cv.style.height = H + "px";
    cv.style.left = (vr.left + host.clientLeft - wr.left) + "px";
    if (changed) { mols = mols.filter(function (m) { return m.x < W && m.y < H; }); makeDust(); if (scene && W < 760) endSceneNow(); }
    if (reduce) layoutStatic(); else draw(performance.now() / 1000);
  }
  function teardown() {
    stopLoop();
    if (ro) { ro.disconnect(); ro = null; } if (themeMo) { themeMo.disconnect(); themeMo = null; }
    if (host) { host.removeEventListener("pointermove", onMove); host.removeEventListener("pointerleave", onLeave); host.removeEventListener("click", onClick); host.removeEventListener("pointerdown", onDown); host.style.cursor = ""; }
    document.removeEventListener("visibilitychange", onVis); window.removeEventListener("resize", fit);
    document.removeEventListener("pointermove", onDragMove); document.removeEventListener("pointerup", onDragEnd); document.removeEventListener("pointercancel", onDragEnd);
    cv = null; ctx = null; wrap = null; mols = []; dust = []; fx = []; hover = null; par = 0; scene = null; drag = null;
  }

  /* ---------------- interação (só em áreas "vazias": nunca em botões, links, campos ou texto) ---------------- */
  function passive(t) {
    var i, n;
    if (!t || !t.closest || t.closest("a,button,input,select,textarea,summary,label,[role=button],.menu-item,#cli-input")) return false;
    for (i = 0; i < t.childNodes.length; i++) { n = t.childNodes[i]; if (n.nodeType === 3 && /\S/.test(n.nodeValue)) return false; }
    return true;
  }
  function hit() {
    var i, m, best = null;
    for (i = 0; i < mols.length; i++) {
      m = mols[i]; if (m.g < .7 || m.t < 0 || m.ly.s < .7) continue;
      if (Math.hypot(m.x - ptr.x, m.y + yoff(m) - ptr.y) < Math.max(m.R * .85, 30) && (!best || m.ly.s > best.ly.s)) best = m;
    }
    return best;
  }
  function onClick(e) {
    if (!cv || !passive(e.target) || typeof window.renderTool !== "function") return;
    if (performance.now() - lastDrag < 160) return;                          // o clique que termina um arremesso não abre nada
    var cr = cv.getBoundingClientRect(); ptr.x = e.clientX - cr.left; ptr.y = e.clientY - cr.top; hover = hit();
    if (!hover) return;
    if (hover.rx && hover.rxId) {                                            // molécula de uma reação: abre o Balanceador com a equação
      var rx = RX.filter(function (r) { return r.id === hover.rxId; })[0];
      if (rx) { window.renderTool(1); setTimeout(function () { var inp = document.getElementById("eq-input"); if (inp) { inp.value = rx.ascii; try { window.runBalancer(); } catch (err) { /* sem o módulo */ } } if (typeof showToast === "function") showToast(rx.nome + " → Balanceador"); }, 60); }
      return;
    }
    var f = hover.d.ascii, name = hover.d.n;
    window.renderTool(3);
    setTimeout(function () {
      var inp = document.getElementById("molar-input");
      if (inp) { inp.value = f; try { window.runMolarMass(); } catch (err) { /* sem o cálculo */ } }
      if (typeof showToast === "function") showToast(name + " → Massa molar");
    }, 60);
  }
  function onMove(e) {
    if (!cv) return; var r = cv.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top;
    if (drag) return;
    hover = passive(e.target) ? hit() : null; host.style.cursor = hover ? "grab" : "";
  }
  function onLeave() { if (drag) return; ptr.x = ptr.y = -999; hover = null; if (host) host.style.cursor = ""; }
  function onDown(e) {                                                       // arrastar e lançar (mouse/caneta; no toque o gesto é rolar a página)
    if (!cv || e.button !== 0 || e.pointerType === "touch" || !passive(e.target)) return;
    var r = cv.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top;
    var m = hit(); if (!m || (m.rx && scene && scene.phase !== "react")) return;
    drag = { m: m, ox: m.x - ptr.x, oy: m.y - ptr.y, x0: e.clientX, y0: e.clientY, vx: 0, vy: 0, lx: ptr.x, ly: ptr.y, lt: performance.now(), moved: false };
    document.addEventListener("pointermove", onDragMove); document.addEventListener("pointerup", onDragEnd); document.addEventListener("pointercancel", onDragEnd);
  }
  function onDragMove(e) {
    if (!drag || !cv) return;
    var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, now = performance.now(), dt = Math.max(1, now - drag.lt) / 1000;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
    if (!drag.moved) { drag.moved = true; drag.m.held = true; drag.m.vx = drag.m.vy = drag.m.ex = drag.m.ey = 0; host.style.cursor = "grabbing"; }
    drag.vx += ((x - drag.lx) / dt - drag.vx) * .4; drag.vy += ((y - drag.ly) / dt - drag.vy) * .4; drag.lx = x; drag.ly = y; drag.lt = now;
    drag.m.x = clamp(x + drag.ox, 10, W - 10); drag.m.y = clamp(y + drag.oy, 10, H - 10); ptr.x = x; ptr.y = y;
  }
  function onDragEnd() {
    document.removeEventListener("pointermove", onDragMove); document.removeEventListener("pointerup", onDragEnd); document.removeEventListener("pointercancel", onDragEnd);
    if (!drag) return; var d = drag; drag = null;
    if (d.moved) {
      lastDrag = performance.now(); d.m.held = false; var sp = Math.hypot(d.vx, d.vy), cap = Math.min(1, 640 / (sp || 1));
      d.m.ex = d.vx * cap * .85; d.m.ey = d.vy * cap * .85; d.m.wx += d.vy * .004; d.m.wy -= d.vx * .004;          // arremesso: a velocidade vira impulso e giro
      if (host) host.style.cursor = "grab";
    }
  }
  function onVis() { if (document.hidden) stopLoop(); else startLoop(); }

  function unmount() { var old = document.querySelector("#screen-content > .mol-bg"); if (old) old.remove(); teardown(); }
  function mount() {
    var sc = document.getElementById("screen-content");
    unmount(); curStyle = prefs().molStyle === "2d" ? "2d" : "3d"; curReact = prefs().molReact !== false;
    if (!sc || HEADLESS || !sc.querySelector("#menu-filter, .hero-title")) return;
    host = document.getElementById("viewport"); cliRow = (document.getElementById("cli-input") || {}).parentElement || null;
    if (!host) return;
    syncButton();
    if (!prefOn()) return;
    var probe = document.createElement("canvas"); if (!probe.getContext) return;
    wrap = document.createElement("div"); wrap.className = "mol-bg"; wrap.setAttribute("aria-hidden", "true");
    cv = document.createElement("canvas"); cv.setAttribute("role", "presentation"); cv.setAttribute("aria-hidden", "true");
    wrap.appendChild(cv); sc.insertBefore(wrap, sc.firstChild);
    ctx = cv.getContext("2d"); if (!ctx) { unmount(); return; }
    mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null; reduce = !!(mq && mq.matches);
    readColor(); W = H = 0; mols = []; recent = []; slow = 0; ema = 1 / 60; scene = null; nextRx = rnd(7, 11); fx = [];
    fit();
    if (!reduce) { var i, n = target(); for (i = 0; i < n; i++) mols.push(make(pickDef(), { delay: i * .55 + rnd(0, .4) })); }
    if (window.ResizeObserver) { ro = new ResizeObserver(function () { fit(); }); ro.observe(host); } else window.addEventListener("resize", fit);
    if (window.MutationObserver) { themeMo = new MutationObserver(function () { readColor(); if (reduce) draw(0); }); themeMo.observe(document.body, { attributes: true, attributeFilter: ["class"] }); }
    host.addEventListener("pointermove", onMove, { passive: true }); host.addEventListener("pointerleave", onLeave); host.addEventListener("click", onClick); host.addEventListener("pointerdown", onDown);
    document.addEventListener("visibilitychange", onVis);
    startLoop();
  }

  /* ---------------- chips de controle ---------------- */
  function syncButton() {
    var on = prefOn(), b = document.getElementById("mol-toggle"), s = document.getElementById("mol-style"), r = document.getElementById("mol-react"), k;
    if (b) { b.setAttribute("aria-pressed", on ? "true" : "false"); k = b.querySelector(".mol-state"); if (k) k.textContent = on ? "ON" : "OFF"; }
    if (s) { k = s.querySelector(".mol-state"); if (k) k.textContent = styleNow() === "3d" ? "3D" : "2D"; s.setAttribute("aria-pressed", styleNow() === "3d" ? "true" : "false"); }
    if (r) { k = r.querySelector(".mol-state"); if (k) k.textContent = reactOn() ? "ON" : "OFF"; r.setAttribute("aria-pressed", reactOn() ? "true" : "false"); }
  }
  function save(o) { try { if (typeof savePrefs === "function") savePrefs(o); } catch (e) { /* preferência não persistida */ } }
  function toggle() {
    var on = !prefOn(); save({ molAnim: on }); mount();
    if (typeof showToast === "function") showToast("Moléculas animadas: " + (on ? "ligadas" : "desligadas"));
  }
  function setStyle(s) {
    s = s === "2d" ? "2d" : "3d"; if (s === styleNow()) return s;
    curStyle = s; save({ molStyle: s }); endSceneNow(); syncButton(); if (cv && reduce) draw(0);
    return s;
  }
  function setReact(on) { curReact = !!on; save({ molReact: !!on }); if (!on) endSceneNow(); syncButton(); return !!on; }
  function chip(id, html, label, fn) {
    var b = document.createElement("button"); b.type = "button"; b.id = id; b.className = "mol-chip"; b.setAttribute("aria-label", label); b.innerHTML = html; b.addEventListener("click", fn); return b;
  }
  function addButton() {
    var row = document.querySelector("#screen-content .hero-ribbon");
    if (!row || document.getElementById("mol-toggle")) return;
    row.appendChild(chip("mol-toggle", 'moléculas <span class="mol-state">ON</span>', "Ligar ou desligar as moléculas animadas do fundo. Clique numa molécula para abrir a massa molar; arraste para lançar", toggle));
    var s = chip("mol-style", 'estilo <span class="mol-state">3D</span>', "Alternar o estilo das moléculas entre 3D bola-e-vareta e esquema 2D", function () { setStyle(styleNow() === "3d" ? "2d" : "3d"); });
    var r = chip("mol-react", 'reações <span class="mol-state">ON</span>', "Ligar ou desligar as reações químicas encenadas no fundo", function () { setReact(!reactOn()); });
    s.classList.add("mol-chip-desk"); r.classList.add("mol-chip-desk"); row.appendChild(s); row.appendChild(r);
  }
  var btnMo = null;
  function whenActions() {
    var sc = document.getElementById("screen-content"), t;
    if (btnMo) { btnMo.disconnect(); btnMo = null; }
    addButton(); if (document.getElementById("mol-toggle") || !sc || !window.MutationObserver) { syncButton(); return; }
    btnMo = new MutationObserver(function () { addButton(); if (document.getElementById("mol-toggle")) { syncButton(); btnMo.disconnect(); btnMo = null; clearTimeout(t); if (cv) fit(); } });
    btnMo.observe(sc, { childList: true, subtree: true });
    t = setTimeout(function () { if (btnMo) { btnMo.disconnect(); btnMo = null; } }, 2000);
  }

  /* ---------------- API ---------------- */
  function findDef(q) {
    q = String(q || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); if (!q) return null;
    return LIB.filter(function (d) { return d.id === q || d.ascii.toLowerCase() === q || d.n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() === q; })[0] ||
      LIB.filter(function (d) { return d.n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().indexOf(q) === 0; })[0] || null;
  }
  window.MolEngine = {
    mount: mount, unmount: unmount, toggle: toggle, isOn: isOn,
    style: styleNow, setStyle: setStyle, setReact: setReact, reactOn: reactOn,
    library: function () {                                                   // usado pelos testes: biblioteca e geometria
      return LIB.map(function (d) {
        var L3 = d.b.map(function (b) { return Math.hypot(d.X[b[0]] - d.X[b[1]], d.Y[b[0]] - d.Y[b[1]], d.Z[b[0]] - d.Z[b[1]]); });
        var L2 = d.b.filter(function (b) { return d.has2[b[0]] && d.has2[b[1]]; }).map(function (b) { return Math.hypot(d.x2[b[0]] - d.x2[b[1]], d.y2[b[0]] - d.y2[b[1]]); });
        return { id: d.id, n: d.n, f: d.f, ascii: d.ascii, m: massOf(d), atoms: d.N, el: d.el.slice(), bonds: d.b, adj: d.adj.map(function (a) { return a.slice(); }), len3: [Math.min.apply(0, L3), Math.max.apply(0, L3)], len2: L2.length ? [Math.min.apply(0, L2), Math.max.apply(0, L2)] : [1, 1], rings: d.rg.length, all: d.all };
      });
    },
    reactions: function () { return RX.map(function (r) { return { id: r.id, nome: r.nome, re: r.re, pr: r.pr, dh: r.dh, eq: r.eq, ascii: r.ascii }; }); },
    react: function (id) { return startScene(id, true); },
    spawn: function (q) { var d = findDef(q); if (!d || !cv) return null; var m = make(d, { ly: LAYERS[2], delay: 0 }); mols.push(m); return d.n; },
    peek: function () { if (!cv) return []; var r = cv.getBoundingClientRect(); return mols.filter(function (m) { return m.g > .75; }).map(function (m) { return { name: m.d.n, ascii: m.d.ascii, x: r.left + m.x, y: r.top + m.y + yoff(m), layer: m.ly.s, rx: m.rx }; }); },
    bench: function (n) { if (!ctx) return null; var t0 = performance.now(), i; for (i = 0; i < (n || 120); i++) { update(1 / 60); draw(i / 60); } return +((performance.now() - t0) / (n || 120)).toFixed(3); },
    state: function () { return { molecules: mols.length, dust: dust.length, w: W, h: H, dpr: dpr, lowQuality: lowQ, running: !!raf, reduced: reduce, fps: Math.round(1 / ema), style: styleNow(), scene: scene ? scene.phase : null, sceneId: scene ? scene.rx.id : null, library: LIB.length }; }
  };

  /* terminal do SO: comando `mol` (o terminal só existe depois do carregamento) */
  window.addEventListener("load", function () {
    if (!window.OS || !window.OS.register) return;
    window.OS.register("mol", "moléculas do menu: mol style 3d|2d · react [id] · react on|off · spawn <nome> · list", function (a) {
      var c = String(a[0] || "").toLowerCase(), arg = a.slice(1).join(" ");
      if (c === "style" || c === "estilo") { if (!/^[23]d$/i.test(arg)) return ["uso: mol style 3d | 2d"]; return ["estilo: " + setStyle(arg.toLowerCase())]; }
      if (c === "react" || c === "reacao" || c === "reação") {
        if (arg === "on" || arg === "off") return ["reações: " + (setReact(arg === "on") ? "ligadas" : "desligadas")];
        if (!cv) return ["as reações só acontecem no menu inicial (e com as moléculas ligadas)"];
        if (arg && !RX.some(function (r) { return r.id === arg; })) return ["reações: " + RX.map(function (r) { return r.id; }).join(", ")];
        return [startScene(arg, true) ? "iniciando reação…" : "não foi possível iniciar agora (tela estreita, outra reação em curso ou reações desligadas)"];
      }
      if (c === "spawn" || c === "criar") { var n = window.MolEngine.spawn(arg); return [n ? "criada: " + n : (cv ? "molécula não encontrada: " + arg + "   (veja 'mol list')" : "volte ao menu inicial para criar moléculas")]; }
      if (c === "list" || c === "lista") return LIB.map(function (d) { return "  " + (d.id + "        ").slice(0, 8) + d.n + "  " + d.f; });
      var s = window.MolEngine.state();
      return ["moléculas: " + (prefOn() ? "ligadas" : "desligadas") + "   estilo: " + styleNow() + "   reações: " + (reactOn() ? "ligadas" : "desligadas") + "   biblioteca: " + s.library + " moléculas, " + RX.length + " reações", "uso: mol style 3d|2d · mol react [id] · mol spawn <nome> · mol list"];
    });
    if (window.__palActions) window.__palActions.push(["Moléculas: alternar 3D/2D", function () { setStyle(styleNow() === "3d" ? "2d" : "3d"); }], ["Moléculas: iniciar uma reação química", function () { startScene(null, true); }]);
  });

  /* engate no menu: encadeia renderHomeInner, como as demais camadas do projeto */
  var origHome = window.renderHomeInner;
  if (typeof origHome === "function") window.renderHomeInner = function () { origHome.apply(this, arguments); mount(); whenActions(); };
})();

/* CHEM.OS — Laboratório de som (v18.7).

   Janela do sistema para controlar e ouvir todo o áudio do app:
   - interruptor geral, volume, paleta (automática pelo tema ou fixa), e liga/desliga de Ambiente, Moléculas, Digitação e Cliques;
   - osciloscópio + espectro ao vivo (lê o analisador do motor), na cor do tema;
   - um botão para ouvir cada som do vocabulário (funciona mesmo com o som geral desligado) e prévia do ambiente;
   - chips "som" e "laboratório" na faixa de selos do menu e o comando `sound` no terminal.
   API: window.SoundLab = { open }. */
(function () {
  "use strict";
  if (typeof document === "undefined" || !window.Sound || !window.OS) return;
  var Sound = window.Sound, OS = window.OS;

  var LABELS = {
    click: "Clique", tick: "Nota da escala", confirm: "Confirmar", chime: "Sino curto", success: "Sucesso", error: "Erro", thud: "Batida",
    notify: "Aviso", open: "Abrir janela", close: "Fechar janela", min: "Minimizar", max: "Maximizar", snap: "Encaixar", drop: "Soltar",
    key: "Tecla", enter: "Enter", backspace: "Apagar", boot: "Boot", power: "Ligar o som", shutdown: "Desligar", module: "Abrir módulo",
    home: "Voltar ao menu", fav: "Favorito", theme: "Trocar tema", molForm: "Molécula formando", molPing: "Molécula pronta", react: "Reação química"
  };
  var DEMO = { freq: 700, n: 6, ords: [0, .2, .4, .6, .8, 1], form: 1.6, pan: 0, depth: 1, seed: 3 };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fold(t) { return String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  var PAL_ALIAS = { terminal: "green", verde: "green", green: "green", analogico: "amber", ambar: "amber", amber: "amber", holograma: "blue", azul: "blue", blue: "blue", mecanico: "mono", mono: "mono", madeira: "paper", papel: "paper", paper: "paper", auto: "auto" };

  function open() {
    return OS.window("lab", {
      title: "Laboratório de som", w: 600, h: 600,
      build: function (w) {
        w.el.classList.add("snd-lab");
        var body = w.body, cfg = Sound.get(), raf = 0;

        /* geral + volume */
        var r1 = el("div", "snd-row"), pw = el("button", "dos-btn", ""), vl = el("label", "snd-lab-vol", "Volume "), vr = el("input"), vo = el("output", "", "");
        pw.type = "button"; pw.id = "lab-power";
        function syncPw() { pw.textContent = "Som: " + (Sound.on() ? "LIGADO" : "DESLIGADO"); pw.setAttribute("aria-pressed", Sound.on() ? "true" : "false"); }
        pw.addEventListener("click", function () { Sound.setOn(!Sound.on()); syncPw(); });
        vr.type = "range"; vr.min = 0; vr.max = 100; vr.step = 1; vr.value = Math.round(cfg.vol * 100); vr.className = "snd-range"; vr.setAttribute("aria-label", "Volume do som");
        vo.textContent = vr.value + "%";
        vr.addEventListener("input", function () { vo.textContent = vr.value + "%"; Sound.set({ vol: vr.value / 100 }); });
        vr.addEventListener("change", function () { Sound.play("tick", { force: true, freq: 700 }); });
        vl.appendChild(vr); vl.appendChild(vo); r1.appendChild(pw); r1.appendChild(vl); body.appendChild(r1);

        /* paleta */
        var r2 = el("div", "snd-row"), pl = el("label", "", "Paleta "), sel = el("select", "dos-input");
        sel.setAttribute("aria-label", "Paleta sonora");
        var o0 = el("option", "", "Automática (segue o tema)"); o0.value = "auto"; sel.appendChild(o0);
        var pals = Sound.palettes(); Object.keys(pals).forEach(function (k) { var o = el("option", "", pals[k]); o.value = k; sel.appendChild(o); });
        sel.value = cfg.pal; sel.addEventListener("change", function () { Sound.set({ pal: sel.value }); Sound.play("theme", { force: true }); });
        pl.appendChild(sel); r2.appendChild(pl); body.appendChild(r2);

        /* categorias */
        var r3 = el("div", "snd-row");
        [["amb", "Ambiente no menu"], ["mol", "Moléculas tocam"], ["key", "Digitação"], ["clk", "Cliques"]].forEach(function (x) {
          var lb = el("label", "snd-check"), cb = el("input"); cb.type = "checkbox"; cb.checked = cfg[x[0]] !== false;
          cb.addEventListener("change", function () { var o = {}; o[x[0]] = cb.checked; Sound.set(o); });
          lb.appendChild(cb); lb.appendChild(document.createTextNode(" " + x[1])); r3.appendChild(lb);
        });
        body.appendChild(r3);

        /* osciloscópio + espectro */
        var cv = el("canvas", "snd-scope"); cv.setAttribute("role", "presentation"); cv.setAttribute("aria-hidden", "true"); body.appendChild(cv);
        var ctx = cv.getContext ? cv.getContext("2d") : null, an = Sound.analyser(), td = an ? new Uint8Array(an.fftSize) : null, fd = an ? new Uint8Array(an.frequencyBinCount) : null;
        function draw() {
          raf = requestAnimationFrame(draw);
          if (!ctx || !an || document.hidden) return;
          var dpr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
          if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
          var col = getComputedStyle(document.body).getPropertyValue("--text-color").trim() || "#33ff66", i, bars = 56, step = Math.floor(fd.length * .6 / bars), v, x;
          an.getByteFrequencyData(fd); ctx.globalAlpha = .38; ctx.fillStyle = col;
          for (i = 0; i < bars; i++) { v = fd[i * step] / 255; x = i * (W / bars); ctx.fillRect(x + 1, H - v * H, Math.max(1, W / bars - 2), v * H); }
          an.getByteTimeDomainData(td); ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.beginPath();
          for (i = 0; i < td.length; i += 2) { x = i / td.length * W; v = td[i] / 255 * H; if (i) ctx.lineTo(x, v); else ctx.moveTo(x, v); }
          ctx.stroke();
        }
        if (an) draw(); else { var nf = el("div", "snd-hint", "Áudio indisponível neste navegador."); body.insertBefore(nf, cv); }

        /* sons */
        body.appendChild(el("div", "snd-sub", "Ouvir cada som (a paleta atual: " + (Sound.palette()) + ")"));
        var grid = el("div", "snd-grid");
        Sound.events().forEach(function (n) {
          var b = el("button", "dos-btn", LABELS[n] || n); b.type = "button"; b.dataset.snd = "none"; b.dataset.ev = n;
          b.addEventListener("click", function () { Sound.play(n, Object.assign({ force: true }, DEMO)); });
          grid.appendChild(b);
        });
        body.appendChild(grid);
        var pv = el("button", "dos-btn snd-prev", "▶ Prévia do ambiente"); pv.type = "button"; pv.dataset.snd = "none"; pv.setAttribute("aria-pressed", "false");
        pv.addEventListener("click", function () { var on = Sound.preview(pv.getAttribute("aria-pressed") !== "true"); pv.setAttribute("aria-pressed", on ? "true" : "false"); pv.textContent = on ? "■ Parar a prévia" : "▶ Prévia do ambiente"; });
        body.appendChild(pv);
        body.appendChild(el("div", "snd-hint", "Tudo é sintetizado em tempo real, sem arquivos de áudio. Notas de interface seguem uma escala musical, então combinam entre si."));
        syncPw();
        w.onClose = function () { cancelAnimationFrame(raf); Sound.preview(false); };
      }
    });
  }
  window.SoundLab = { open: open };

  /* comando do terminal */
  OS.register("sound", "controla o áudio: sound lab · on · off · vol 60 · pal azul · test sucesso · list", function (a) {
    var cmd = fold(a[0] || ""), arg = fold(a.slice(1).join(" "));
    if (cmd === "lab" || cmd === "laboratorio") { setTimeout(open, 0); return ["abrindo o laboratório de som…"]; }
    if (cmd === "on" || cmd === "ligar") { Sound.setOn(true); return ["som: ligado"]; }
    if (cmd === "off" || cmd === "desligar") { Sound.setOn(false); return ["som: desligado"]; }
    if (cmd === "vol" || cmd === "volume") {
      var v = parseFloat(arg); if (!isFinite(v) || v < 0 || v > 100) return ["uso: sound vol <0-100>"];
      Sound.set({ vol: v / 100 }); return ["volume: " + Math.round(v) + "%"];
    }
    if (cmd === "pal" || cmd === "paleta") {
      var k = PAL_ALIAS[arg]; if (!k) return ["paletas: auto, " + Object.keys(Sound.palettes()).join(", ") + " (ou terminal, analogico, holograma, mecanico, madeira)"];
      Sound.set({ pal: k }); setTimeout(function () { Sound.play("theme", { force: true }); }, 0); return ["paleta: " + k];
    }
    if (cmd === "list" || cmd === "lista") return Sound.events().map(function (n) { return "  " + (n + "            ").slice(0, 12) + (LABELS[n] || ""); });
    if (cmd === "test" || cmd === "testar") {
      var ev = Sound.events().filter(function (n) { return fold(n) === arg || fold(LABELS[n] || "") === arg; })[0];
      if (!ev) return ["evento desconhecido: " + (arg || "(vazio)") + "   (veja 'sound list')"];
      Sound.play(ev, Object.assign({ force: true }, DEMO)); return ["tocando: " + ev];
    }
    var c = Sound.get(), s = Sound.state();
    return ["som: " + (s.enabled ? "ligado" : "desligado") + "   volume: " + Math.round(c.vol * 100) + "%   paleta: " + (c.pal === "auto" ? "auto (" + s.palette + ")" : c.pal),
      "ambiente: " + (c.amb ? "sim" : "não") + "   moléculas: " + (c.mol ? "sim" : "não") + "   digitação: " + (c.key ? "sim" : "não") + "   cliques: " + (c.clk ? "sim" : "não"),
      s.supported ? "motor de áudio: ok (" + s.ctxState + ")" : "motor de áudio: indisponível neste navegador", "uso: sound lab | on | off | vol <0-100> | pal <nome> | test <som> | list"];
  });

  /* chips "som" e "laboratório" na faixa de selos do menu */
  var mo = null;
  function addChips() {
    var row = document.querySelector("#screen-content .hero-ribbon");
    if (!row || document.getElementById("snd-toggle")) return;
    var a = el("button", "mol-chip"); a.type = "button"; a.id = "snd-toggle"; a.setAttribute("aria-label", "Ligar ou desligar o som do sistema");
    a.innerHTML = 'som <span class="mol-state">OFF</span>'; a.addEventListener("click", function () { Sound.setOn(!Sound.on()); });
    var b = el("button", "mol-chip"); b.type = "button"; b.id = "snd-lab"; b.setAttribute("aria-label", "Abrir o laboratório de som"); b.textContent = "♪ laboratório"; b.addEventListener("click", open);
    b.dataset.snd = "none"; row.appendChild(a); row.appendChild(b); Sound.syncButtons();
  }
  function whenRibbon() {
    var sc = document.getElementById("screen-content"), t;
    if (mo) { mo.disconnect(); mo = null; }
    addChips(); if (document.getElementById("snd-toggle") || !sc || !window.MutationObserver) return;
    mo = new MutationObserver(function () { addChips(); if (document.getElementById("snd-toggle")) { mo.disconnect(); mo = null; clearTimeout(t); } });
    mo.observe(sc, { childList: true, subtree: true }); t = setTimeout(function () { if (mo) { mo.disconnect(); mo = null; } }, 2500);
  }
  var origHome = window.renderHomeInner;
  if (typeof origHome === "function") window.renderHomeInner = function () { var r = origHome.apply(this, arguments); whenRibbon(); return r; };
  if (window.__palActions) window.__palActions.push(["Laboratório de som", open], ["Som: ligar ou desligar", function () { Sound.setOn(!Sound.on()); }]);
})();

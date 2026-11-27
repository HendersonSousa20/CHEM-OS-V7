/* CHEM.OS — camada de "sistema operacional" (v18.4).

   Dá ao app o jeito de um SO de verdade, sem mudar o que os módulos fazem:
   - BOOT: sequência de inicialização com dados reais do aparelho (núcleos, memória, rede, tela). Uma vez por sessão,
     qualquer tecla/toque pula; não roda em testes automatizados nem com "reduzir movimento".
   - JANELAS: gerenciador mínimo (arrastar pela barra, foco/z-order, Esc fecha, foco volta a quem abriu).
   - TERMINAL: comandos de verdade (ls, open, mass, elem, theme, neofetch, top, history…), Tab completa, setas navegam o histórico.
   - MONITOR DO SISTEMA: fps, memória JS, nós do DOM, armazenamento, rede, bateria, motor de moléculas, tudo ao vivo.
   - BARRA DE TÍTULO nos módulos, com minimizar (volta ao menu), modo foco/tela cheia e fechar.
   - MENU DE CONTEXTO (botão direito em área vazia; nunca em campos de texto nem com texto selecionado).
   - REINICIAR / DESLIGAR (tela de desligado; clicar liga de novo).

   API: window.OS = { exec, openTerminal, openMonitor, boot, shutdown, focusMode, windows, version }. */
(function () {
  "use strict";
  if (typeof document === "undefined") return;

  var HEADLESS = /jsdom/i.test(navigator.userAgent || "") || navigator.webdriver === true;
  var T0 = Date.now();
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function snd(n, p) { try { if (window.Sound) window.Sound.play(n, p); } catch (e) { /* som é opcional */ } }
  function fold(t) { return String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* armazenamento indisponível */ } }
  function reduced() { try { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; } }
  function version() { return window.CHEMOS_VERSION || "18"; }
  function modName(n) { var h = window.MODULE_HELP && window.MODULE_HELP[n]; return (h && h[3]) || (window.__modNames && window.__modNames[n]) || ("Módulo " + n); }
  function modCount() { return window.MODULE_HELP ? Object.keys(window.MODULE_HELP).length : 58; }

  /* ============================== BOOT ============================== */
  var bootTimer = 0, bootDone = null;
  function bootLines() {
    var cores = navigator.hardwareConcurrency || "?", mem = navigator.deviceMemory ? navigator.deviceMemory + " GB" : "n/d";
    var store = "ok"; try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); } catch (e) { store = "bloqueado"; }
    return [
      ["CHEM.OS BIOS v" + version() + "   ·   laboratório de química no navegador", 0],
      ["CPU ............ " + cores + " núcleo(s) lógico(s)", 1],
      ["MEMÓRIA ........ " + mem, 1],
      ["VÍDEO .......... " + screen.width + "×" + screen.height + " @" + (window.devicePixelRatio || 1) + "x", 1],
      ["REDE ........... " + (navigator.onLine ? "online" : "offline (modo local)"), 1],
      ["ARMAZENAMENTO .. " + store, 1],
      ["", 0],
      ["Montando tabela periódica (118 elementos) ........ OK", 1],
      ["Carregando " + modCount() + " módulos de cálculo ................ OK", 1],
      ["Iniciando motor de moléculas ................... OK", 1],
      ["Iniciando serviços: calc · quiz · lab · pubchem ... OK", 1],
      ["", 0],
      ["Sistema pronto.", 2]
    ];
  }
  function finishBoot(box) {
    clearTimeout(bootTimer); bootTimer = 0;
    document.removeEventListener("keydown", skipBoot, true); box.removeEventListener("pointerdown", skipBoot);
    box.classList.add("os-boot-out");
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); document.documentElement.classList.remove("os-booting"); if (bootDone) { bootDone(); bootDone = null; } }, reduced() ? 0 : 320);
  }
  function skipBoot() { var b = $("os-boot"); if (b) { try { if (window.Sound) window.Sound.cut(150); } catch (e) { /* sem som */ } finishBoot(b); } }
  function boot(force) {
    var box = $("os-boot");
    if (!force && (HEADLESS || reduced() || sessionStorage.getItem("chemos-booted") === "1" || /[?&]boot=0/.test(location.search))) { if (box) box.remove(); return; }
    try { sessionStorage.setItem("chemos-booted", "1"); } catch (e) { /* sem sessionStorage: só mostra de novo */ }
    if (!box) { box = el("div"); box.id = "os-boot"; box.setAttribute("aria-hidden", "true"); document.body.insertBefore(box, document.body.firstChild); }
    box.className = ""; box.textContent = "";
    var inner = el("div", "os-boot-inner"), pre = el("pre", "os-boot-log"), bar = el("div", "os-boot-bar"), fill = el("i"), hint = el("div", "os-boot-hint", "pressione qualquer tecla para pular");
    bar.appendChild(fill); inner.appendChild(pre); inner.appendChild(bar); inner.appendChild(hint); box.appendChild(inner);
    var lines = bootLines(), i = 0; snd("boot");
    document.addEventListener("keydown", skipBoot, true); box.addEventListener("pointerdown", skipBoot);
    (function next() {
      if (!$("os-boot")) return;
      if (i >= lines.length) { bootTimer = setTimeout(function () { finishBoot(box); }, 380); return; }
      pre.textContent += lines[i][0] + "\n"; fill.style.width = Math.round(((i + 1) / lines.length) * 100) + "%";
      var d = lines[i][1] === 0 ? 40 : lines[i][1] === 2 ? 60 : 85 + Math.random() * 70; i++;
      bootTimer = setTimeout(next, d);
    })();
  }

  /* ============================ JANELAS ============================ */
  var wins = {}, zTop = 60, lastFocus = null;
  function focusWin(w) {
    Object.keys(wins).forEach(function (k) { wins[k].el.classList.toggle("os-win-active", wins[k] === w); });
    w.el.style.zIndex = ++zTop;
  }
  function openWindow(id, o) {
    if (wins[id]) { focusWin(wins[id]); if (o.onFocus) o.onFocus(wins[id]); return wins[id]; }
    lastFocus = document.activeElement;
    var root = el("section", "os-win"), bar = el("header", "os-win-bar"), title = el("span", "os-win-title", o.title), ctl = el("span", "os-win-ctl"), x = el("button", "", "×"), body = el("div", "os-win-body");
    root.id = "os-win-" + id; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", o.title);
    x.type = "button"; x.setAttribute("aria-label", "Fechar " + o.title);
    ctl.appendChild(x); bar.appendChild(el("span", "os-win-icon", "◈")); bar.appendChild(title); bar.appendChild(ctl); root.appendChild(bar); root.appendChild(body);
    var n = Object.keys(wins).length, W = Math.min(o.w || 640, innerWidth - 16), H = Math.min(o.h || 420, innerHeight - 90);
    root.style.width = W + "px"; root.style.height = H + "px";
    root.style.left = Math.max(8, Math.round((innerWidth - W) / 2) + n * 26 - 20) + "px"; root.style.top = Math.max(8, Math.round((innerHeight - H) / 2) + n * 26 - 30) + "px";
    document.body.appendChild(root);
    var w = { id: id, el: root, body: body, close: function () { close(w); }, focus: function () { focusWin(w); } };
    wins[id] = w; focusWin(w); snd("open");
    root.addEventListener("pointerdown", function () { focusWin(w); });
    x.addEventListener("click", w.close);
    bar.addEventListener("pointerdown", function (e) {                       // arrastar pela barra de título (só em telas largas)
      if (e.target.closest("button") || innerWidth < 640 || e.button > 0) return;
      var r = root.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      try { bar.setPointerCapture(e.pointerId); } catch (err) { /* sem captura: arrasta mesmo assim */ }
      function mv(ev) { root.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)) + "px"; root.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + "px"; }
      function up() { bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); }
      bar.addEventListener("pointermove", mv); bar.addEventListener("pointerup", up);
    });
    o.build(w);
    return w;
  }
  function close(w) {
    if (!wins[w.id]) return;
    if (w.onClose) w.onClose();
    delete wins[w.id]; w.el.remove(); snd("close");
    var ks = Object.keys(wins); if (ks.length) focusWin(wins[ks[ks.length - 1]]);
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* elemento sumiu */ } }
  }
  document.addEventListener("keydown", function (e) {                          // Esc fecha a janela do topo (antes de o "Esc = menu" global agir)
    if (e.key !== "Escape") return;
    var top = null, z = -1; Object.keys(wins).forEach(function (k) { var zi = +wins[k].el.style.zIndex || 0; if (zi > z) { z = zi; top = wins[k]; } });
    if (top && !(typeof isModalOpen === "function" && isModalOpen())) { e.preventDefault(); e.stopImmediatePropagation(); top.close(); }
  }, true);

  /* ============================ TERMINAL ============================ */
  var TERM_HIST = lsGet("chemos-term-hist", []), term = null;
  var FACTS = [
    "O mercúrio é o único metal líquido à temperatura ambiente (e o bromo é o único não metal).",
    "Uma gota de água tem cerca de 1,7 × 10²¹ moléculas.",
    "O ouro não reage com o oxigênio: por isso não enferruja.",
    "O hélio nunca solidifica à pressão atmosférica, mesmo perto do zero absoluto.",
    "O pH é uma escala logarítmica: pH 3 é 10 vezes mais ácido que pH 4.",
    "O diamante e o grafite são só carbono, com arranjos de átomos diferentes.",
    "O número de Avogadro (6,022 × 10²³) define quantos entes elementares há em 1 mol.",
    "O elemento mais abundante do universo é o hidrogênio; da crosta terrestre, o oxigênio."
  ];
  function themeName(t) { return ({ verde: "green", green: "green", ambar: "amber", amber: "amber", azul: "blue", blue: "blue", mono: "mono", papel: "paper", paper: "paper" })[fold(t)]; }
  function findModule(q) {
    q = fold(q).trim(); if (!q) return null;
    if (/^\d+$/.test(q)) { var n = +q; return n >= 1 && n <= 58 ? n : null; }
    var best = null, i, nm;
    for (i = 1; i <= 58; i++) { nm = fold(modName(i)); if (nm === q) return i; if (!best && nm.indexOf(q) >= 0) best = i; }
    return best;
  }
  function uptime() { var s = Math.floor((Date.now() - T0) / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + "h " : "") + (m || h ? m + "min " : "") + (s % 60) + "s"; }
  function massLines(f) {
    var r; try { r = parseFormula(f); } catch (e) { return ["erro: fórmula inválida."]; }
    var syms = Object.keys(r.counts || {});
    if (!syms.length) return ["uso: mass <fórmula>   ex.: mass H2SO4"];
    var unknown = syms.filter(function (s) { return typeof ATOMIC_WEIGHTS === "undefined" || !ATOMIC_WEIGHTS[s]; });
    if (unknown.length || !r.totalMass) return ["erro: elemento desconhecido: " + (unknown.join(", ") || f)];
    var out = [f + "  →  " + r.totalMass.toFixed(3).replace(".", ",") + " g/mol"];
    syms.forEach(function (s) { out.push("  " + (s + "    ").slice(0, 4) + String(r.counts[s]).padStart(3) + " × " + ATOMIC_WEIGHTS[s].toFixed(3).replace(".", ",") + "   " + (100 * r.counts[s] * ATOMIC_WEIGHTS[s] / r.totalMass).toFixed(2).replace(".", ",") + " %"); });
    return out;
  }
  function elemLines(q) {
    if (typeof ELEMENTS_DB === "undefined") return ["tabela periódica indisponível."];
    var k = fold(q).trim(), e = ELEMENTS_DB.filter(function (x) { return String(x.num) === k || fold(x.sym) === k || fold(x.name) === k; })[0] || ELEMENTS_DB.filter(function (x) { return fold(x.name).indexOf(k) === 0; })[0];
    if (!k) return ["uso: elem <símbolo | nome | número>   ex.: elem Fe"];
    if (!e) return ["elemento não encontrado: " + q];
    return [e.sym + "  " + e.name + "  (Z = " + e.num + ")", "  massa atômica : " + String(e.mass).replace(".", ",") + " u", "  grupo / período: " + e.group + " / " + e.period, "  categoria      : " + e.cat];
  }
  function neofetch() {
    var art = ["    __/‾‾\\__    ", "   /  \\__/  \\   ", "   \\__/  \\__/   ", "   /  \\__/  \\   ", "   \\__/  \\__/   ", "      \\__/      "];
    var th = (document.body.dataset.theme || (loadPrefs && loadPrefs().theme) || "green");
    var info = ["visitante@chem-os", "─────────────────", "SO ........ CHEM.OS " + version(), "Módulos ... " + modCount(), "Elementos . 118", "Tema ...... " + th, "Uptime .... " + uptime(), "Rede ...... " + (navigator.onLine ? "online" : "offline"), "Tela ...... " + innerWidth + "×" + innerHeight];
    var out = [], i; for (i = 0; i < Math.max(art.length, info.length); i++) out.push((art[i] || "                ") + "  " + (info[i] || ""));
    return out;
  }
  var COMMANDS = {
    help: { d: "lista os comandos", f: function () { return Object.keys(COMMANDS).map(function (k) { return "  " + (k + "          ").slice(0, 11) + COMMANDS[k].d; }); } },
    ls: { d: "lista os módulos (ls <trecho> filtra)", f: function (a) {
      var q = fold(a.join(" ")), out = [], i; for (i = 1; i <= 58; i++) { if (!q || fold(modName(i)).indexOf(q) >= 0) out.push(pad2(i) + "  " + modName(i)); }
      return out.length ? out : ["nenhum módulo corresponde a '" + a.join(" ") + "'"]; } },
    open: { d: "abre um módulo por número ou nome", f: function (a) {
      var n = findModule(a.join(" ")); if (!n) return [a.length ? "módulo não encontrado: " + a.join(" ") : "uso: open <número | nome>   ex.: open 3  ·  open titulação"];
      setTimeout(function () { renderTool(n); setTimeout(function () { if (term) term.input.focus(); }, 150); }, 0); return ["abrindo " + pad2(n) + " · " + modName(n) + "…"]; } },
    mass: { d: "massa molar e composição (mass H2SO4)", f: function (a) { return massLines(a.join("")); } },
    elem: { d: "propriedades de um elemento (elem Fe)", f: function (a) { return elemLines(a.join(" ")); } },
    theme: { d: "troca o tema: verde ambar azul mono papel", f: function (a) {
      var t = themeName(a[0] || ""); if (!t) return ["uso: theme <verde | ambar | azul | mono | papel>"]; setTheme(t); return ["tema: " + t]; } },
    neofetch: { d: "informações do sistema", f: neofetch },
    top: { d: "abre o monitor do sistema", f: function () { setTimeout(openMonitor, 0); return ["abrindo monitor do sistema…"]; } },
    uptime: { d: "tempo desde que o sistema ligou", f: function () { return ["ligado há " + uptime()]; } },
    date: { d: "data e hora", f: function () { return [new Date().toLocaleString("pt-BR", { dateStyle: "full", timeStyle: "medium" })]; } },
    whoami: { d: "usuário atual", f: function () { return ["visitante"]; } },
    echo: { d: "repete o texto", f: function (a) { return [a.join(" ")]; } },
    fortune: { d: "uma curiosidade química", f: function () { return [FACTS[Math.floor(Math.random() * FACTS.length)]]; } },
    history: { d: "comandos digitados", f: function () { return TERM_HIST.map(function (h, i) { return String(i + 1).padStart(3) + "  " + h; }); } },
    clear: { d: "limpa a tela do terminal", f: function () { if (term) term.out.textContent = ""; return []; } },
    home: { d: "volta ao menu", f: function () { setTimeout(renderHome, 0); return []; } },
    reboot: { d: "reinicia o sistema (mostra o boot)", f: function () { setTimeout(function () { OSAPI.boot(true); }, 50); return ["reiniciando…"]; } },
    shutdown: { d: "desliga o sistema", f: function () { setTimeout(shutdown, 80); return ["desligando…"]; } },
    exit: { d: "fecha o terminal", f: function () { setTimeout(function () { if (wins.term) wins.term.close(); }, 0); return []; } }
  };
  function exec(line) {
    line = String(line || "").trim(); if (!line) return [];
    var parts = line.split(/\s+/), cmd = fold(parts[0]), c = COMMANDS[cmd];
    if (!c) return ["comando não encontrado: " + parts[0] + "   (digite 'help')"];
    try { return c.f(parts.slice(1)) || []; } catch (e) { return ["erro: " + (e && e.message || e)]; }
  }
  function print(lines, cls) { if (!term) return; lines.forEach(function (l) { term.out.appendChild(el("div", cls || "", l)); }); term.body.scrollTop = term.body.scrollHeight; }
  function complete(input) {
    var v = input.value, sp = v.indexOf(" "), names, pre, hits;
    if (sp < 0) { pre = fold(v); hits = Object.keys(COMMANDS).filter(function (k) { return k.indexOf(pre) === 0; }); }
    else {
      var cmd = fold(v.slice(0, sp)); pre = fold(v.slice(sp + 1));
      if (cmd === "theme") hits = ["verde", "ambar", "azul", "mono", "papel"].filter(function (k) { return k.indexOf(pre) === 0; });
      else if (cmd === "open" || cmd === "ls") { names = []; for (var i = 1; i <= 58; i++) names.push(modName(i)); hits = names.filter(function (n) { return fold(n).indexOf(pre) === 0; }); }
    }
    if (!hits || !hits.length) return;
    if (hits.length === 1) input.value = (sp < 0 ? "" : v.slice(0, sp + 1)) + hits[0] + (sp < 0 ? " " : "");
    else { print(["visitante@chem-os:~$ " + v], "os-term-echo"); print([hits.slice(0, 14).join("   ")]); }
  }
  function openTerminal() {
    var w = openWindow("term", {
      title: "Terminal — visitante@chem-os", w: 660, h: 440,
      onFocus: function () { if (term) term.input.focus(); },
      build: function (w) {
        w.el.classList.add("os-term");
        var out = el("div", "os-term-out"), row = el("label", "os-term-row"), pr = el("span", "os-term-prompt", "visitante@chem-os:~$"), inp = el("input");
        out.setAttribute("role", "log"); out.setAttribute("aria-live", "polite");
        inp.type = "text"; inp.autocomplete = "off"; inp.spellcheck = false; inp.setAttribute("aria-label", "Comando do terminal"); inp.autocapitalize = "none";
        row.appendChild(pr); row.appendChild(inp); w.body.appendChild(out); w.body.appendChild(row);
        term = { out: out, input: inp, body: w.body }; var hi = TERM_HIST.length;
        w.onClose = function () { term = null; };
        print(["CHEM.OS " + version() + " — terminal. Digite 'help' para ver os comandos; Tab completa; ↑↓ histórico."]);
        w.body.addEventListener("click", function () { if (!getSelection().toString()) inp.focus(); });
        inp.addEventListener("keydown", function (e) {
          e.stopPropagation();                                                // atalhos globais (/, números…) não podem roubar o que se digita aqui
          if (!e.ctrlKey && !e.metaKey && !e.altKey) { if (e.key === "Enter") snd("enter"); else if (e.key === "Backspace") snd("backspace"); else if (e.key.length === 1) snd("key"); }
          if (e.key === "Enter") {
            var line = inp.value; print(["visitante@chem-os:~$ " + line], "os-term-echo"); inp.value = "";
            if (line.trim()) { TERM_HIST.push(line); TERM_HIST = TERM_HIST.slice(-60); lsSet("chemos-term-hist", TERM_HIST); }
            hi = TERM_HIST.length; print(exec(line));
          } else if (e.key === "ArrowUp") { e.preventDefault(); if (hi > 0) inp.value = TERM_HIST[--hi]; }
          else if (e.key === "ArrowDown") { e.preventDefault(); hi = Math.min(TERM_HIST.length, hi + 1); inp.value = TERM_HIST[hi] || ""; }
          else if (e.key === "Tab") { e.preventDefault(); complete(inp); }
          else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); out.textContent = ""; }
          else if (e.key === "Escape") { e.preventDefault(); w.close(); }
        });
        setTimeout(function () { inp.focus(); }, 0);
      }
    });
    return w;
  }

  /* =========================== MONITOR =========================== */
  function storageBytes() { var n = 0, i, k; try { for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i); n += (k.length + (localStorage.getItem(k) || "").length) * 2; } } catch (e) { return -1; } return n; }
  function fmtBytes(b) { return b < 0 ? "n/d" : b < 1024 ? b + " B" : b < 1048576 ? (b / 1024).toFixed(1).replace(".", ",") + " KB" : (b / 1048576).toFixed(1).replace(".", ",") + " MB"; }
  function spark(arr, max) { var g = " .:-=+*#@"; return "[" + arr.map(function (v) { return g[Math.max(0, Math.min(8, Math.round(v / max * 8)))]; }).join("") + "]"; }
  function openMonitor() {
    return openWindow("mon", {
      title: "Monitor do sistema", w: 470, h: 430,
      build: function (w) {
        var pre = el("pre", "os-mon"), frames = 0, last = performance.now(), fps = 0, hist = [], raf = 0, batt = "n/d", cache = "n/d", iv = 0;
        pre.setAttribute("role", "status"); w.body.appendChild(pre);
        function tick(t) { frames++; if (t - last >= 500) { fps = Math.round(frames * 1000 / (t - last)); frames = 0; last = t; hist.push(fps); if (hist.length > 28) hist.shift(); } raf = requestAnimationFrame(tick); }
        if (navigator.getBattery) navigator.getBattery().then(function (b) { batt = Math.round(b.level * 100) + "%" + (b.charging ? " (carregando)" : ""); }).catch(function () { /* sem bateria */ });
        if (window.caches && caches.keys) caches.keys().then(function (k) { cache = k.filter(function (x) { return /chemos/i.test(x); }).join(", ") || "nenhum"; }).catch(function () { /* sem cache */ });
        function draw() {
          var mem = performance.memory ? fmtBytes(performance.memory.usedJSHeapSize) + " / " + fmtBytes(performance.memory.jsHeapSizeLimit) : "n/d (só no Chrome)";
          var me = window.MolEngine ? window.MolEngine.state() : null, vis = lsGet("chemos-visited", []).length, conn = navigator.connection ? " · " + (navigator.connection.effectiveType || "") : "";
          pre.textContent = [
            "CHEM.OS " + version() + "                    ligado há " + uptime(), "─".repeat(44),
            "FPS ............ " + fps + "   " + spark(hist, 60),
            "Memória JS ..... " + mem,
            "Nós do DOM ..... " + document.getElementsByTagName("*").length,
            "Armazenamento .. " + fmtBytes(storageBytes()),
            "Rede ........... " + (navigator.onLine ? "online" : "offline") + conn,
            "Bateria ........ " + batt,
            "Cache offline .. " + cache,
            "Tela ........... " + innerWidth + "×" + innerHeight + " @" + (window.devicePixelRatio || 1) + "x",
            "Núcleos ........ " + (navigator.hardwareConcurrency || "n/d"),
            "─".repeat(44),
            "Moléculas ...... " + (me && me.running ? me.molecules + " ativas · " + me.fps + " fps" + (me.lowQuality ? " · qualidade reduzida" : "") : "motor parado (fora do menu ou desligado)"),
            "Módulos usados . " + vis + " de " + modCount()
          ].join("\n");
        }
        raf = requestAnimationFrame(tick); draw(); iv = setInterval(draw, 500);
        w.onClose = function () { cancelAnimationFrame(raf); clearInterval(iv); };
      }
    });
  }

  /* ===================== DESLIGAR / MODO FOCO ===================== */
  function shutdown() {
    snd("shutdown");
    Object.keys(wins).forEach(function (k) { wins[k].close(); });
    var off = el("div"); off.id = "os-off"; off.setAttribute("role", "dialog"); off.setAttribute("aria-label", "Sistema desligado");
    off.appendChild(el("div", "os-off-msg", "É seguro desligar o CHEM.OS."));
    var b = el("button", "dos-btn", "⏻ LIGAR"); b.type = "button"; off.appendChild(b); document.body.appendChild(off);
    function on() { off.remove(); OSAPI.boot(true); }
    b.addEventListener("click", on); b.focus();
  }
  function focusMode(on) {
    var b = document.body, want = on === undefined ? !b.classList.contains("os-focus") : !!on;
    b.classList.toggle("os-focus", want);
    document.querySelectorAll(".os-tb-max").forEach(function (x) { x.setAttribute("aria-pressed", want ? "true" : "false"); x.textContent = want ? "❐" : "▢"; });
    try {
      if (want && !document.fullscreenElement && document.documentElement.requestFullscreen && innerWidth >= 640) document.documentElement.requestFullscreen().catch(function () { /* tela cheia negada: o modo foco já basta */ });
      else if (!want && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
    } catch (e) { /* sem Fullscreen API */ }
    return want;
  }
  document.addEventListener("fullscreenchange", function () { if (!document.fullscreenElement && document.body.classList.contains("os-focus")) focusMode(false); });

  /* =================== BARRA DE TÍTULO DOS MÓDULOS =================== */
  function addTitlebar(id) {
    var sc = $("screen-content"), n = parseInt(id, 10); if (!sc || !n || sc.querySelector(".os-titlebar")) return;
    var bar = el("div", "os-titlebar"), t = el("span", "os-tb-title"), ctl = el("span", "os-tb-ctl"), mn = el("button", "", "–"), mx = el("button", "os-tb-max", document.body.classList.contains("os-focus") ? "❐" : "▢"), cl = el("button", "", "×");
    bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Janela do módulo " + n);
    t.appendChild(el("span", "os-tb-icon", "◈")); t.appendChild(el("span", "os-tb-pre", " CHEM.OS ▸")); t.appendChild(document.createTextNode(" " + pad2(n) + " · " + modName(n)));
    mn.type = cl.type = mx.type = "button";
    mn.setAttribute("aria-label", "Minimizar: voltar ao menu"); cl.setAttribute("aria-label", "Fechar módulo e voltar ao menu");
    mx.setAttribute("aria-label", "Modo foco e tela cheia"); mx.setAttribute("aria-pressed", document.body.classList.contains("os-focus") ? "true" : "false");
    mn.addEventListener("click", function () { snd("min"); if (reduced()) { renderHome(); return; } sc.classList.add("os-min"); setTimeout(function () { sc.classList.remove("os-min"); renderHome(); }, 170); });
    cl.addEventListener("click", function () { snd("close"); renderHome(); });
    mx.addEventListener("click", function () { snd("max"); focusMode(); });
    ctl.appendChild(mn); ctl.appendChild(mx); ctl.appendChild(cl); bar.appendChild(t); bar.appendChild(ctl); sc.insertBefore(bar, sc.firstChild);
  }

  /* ======================== MENU DE CONTEXTO ======================== */
  var ctx = null;
  function closeCtx() { if (ctx) { ctx.remove(); ctx = null; document.removeEventListener("pointerdown", outside, true); window.removeEventListener("blur", closeCtx); window.removeEventListener("resize", closeCtx); } }
  function outside(e) { if (ctx && !ctx.contains(e.target)) closeCtx(); }
  function openCtx(x, y) {
    closeCtx();
    var items = [
      ["Voltar ao menu", function () { renderHome(); }], ["Buscar…  Ctrl+K", function () { openPalette(); }], ["Terminal  Ctrl+`", openTerminal], ["Monitor do sistema", openMonitor], null,
      ["Tema: verde", function () { setTheme("green"); }], ["Tema: âmbar", function () { setTheme("amber"); }], ["Tema: azul", function () { setTheme("blue"); }], ["Tema: mono", function () { setTheme("mono"); }], ["Tema: papel", function () { setTheme("paper"); }], null,
      ["Laboratório de som", function () { if (window.SoundLab) window.SoundLab.open(); }], ["Modo foco / tela cheia", function () { focusMode(); }], ["Sobre o CHEM.OS", function () { showAbout(); }], ["Reiniciar", function () { OSAPI.boot(true); }]
    ];
    ctx = el("div", "os-ctx"); ctx.id = "os-ctx"; ctx.setAttribute("role", "menu"); ctx.setAttribute("aria-label", "Menu do sistema");
    items.forEach(function (it) {
      if (!it) { ctx.appendChild(el("div", "os-ctx-sep")); return; }
      var b = el("button", "", it[0]); b.type = "button"; b.setAttribute("role", "menuitem"); b.tabIndex = -1;
      b.addEventListener("click", function () { closeCtx(); it[1](); }); ctx.appendChild(b);
    });
    document.body.appendChild(ctx);
    var r = ctx.getBoundingClientRect(); ctx.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + "px"; ctx.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + "px";
    var btns = [].slice.call(ctx.querySelectorAll("button")), k = 0; btns[0].tabIndex = 0; btns[0].focus();
    ctx.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); k = (k + (e.key === "ArrowDown" ? 1 : -1) + btns.length) % btns.length; btns[k].tabIndex = 0; btns[k].focus(); }
      else if (e.key === "Home") { e.preventDefault(); k = 0; btns[0].focus(); } else if (e.key === "End") { e.preventDefault(); k = btns.length - 1; btns[k].focus(); }
      else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); closeCtx(); }
    });
    document.addEventListener("pointerdown", outside, true); window.addEventListener("blur", closeCtx); window.addEventListener("resize", closeCtx);
  }
  document.addEventListener("contextmenu", function (e) {
    var t = e.target;
    if (!t.closest || t.closest("input,textarea,select,[contenteditable=true],.os-win,#os-ctx,a[href]")) return;   // campos, janelas e links mantêm o menu nativo
    if (String(getSelection && getSelection()).length) return;                                                     // com texto selecionado, o menu nativo (copiar) é mais útil
    e.preventDefault(); openCtx(e.clientX, e.clientY);
  });

  /* ============================ ENGATES ============================ */
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey && (e.key === "`" || e.code === "Backquote")) { e.preventDefault(); if (wins.term) wins.term.close(); else openTerminal(); }
  });
  var origTool = window.renderToolInner;
  if (typeof origTool === "function") window.renderToolInner = function (id) { origTool.apply(this, arguments); addTitlebar(id); };
  var origHome = window.renderHomeInner;
  if (typeof origHome === "function") window.renderHomeInner = function () { origHome.apply(this, arguments); if (document.body.classList.contains("os-focus")) focusMode(false); };
  if (window.__palActions) {                                                  // também na paleta de comandos (Ctrl+K)
    window.__palActions.push(["Tema: papel", function () { setTheme("paper"); }], ["Abrir terminal", openTerminal], ["Monitor do sistema", openMonitor], ["Modo foco / tela cheia", function () { focusMode(); }], ["Reiniciar sistema", function () { OSAPI.boot(true); }]);
  }

  var OSAPI = { window: openWindow, register: function (name, desc, fn) { COMMANDS[name] = { d: desc, f: fn }; }, exec: exec, openTerminal: openTerminal, openMonitor: openMonitor, boot: boot, shutdown: shutdown, focusMode: focusMode, version: version,
    windows: function () { return Object.keys(wins); }, commands: function () { return Object.keys(COMMANDS); } };
  window.OS = OSAPI;
  boot(/[?&]boot=1/.test(location.search));
})();

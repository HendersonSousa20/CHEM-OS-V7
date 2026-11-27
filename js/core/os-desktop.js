/* CHEM.OS — área de trabalho do menu inicial (v18.5).

   Os blocos do menu (Boas-vindas, Trilhas, Mapa de módulos e Lista) viram JANELAS:
   - minimizar (recolhe até a barra de título), maximizar (abre como janela modal com fundo escurecido) e fechar;
   - redimensionar: alça no canto da janela (arrastar para aumentar/diminuir a altura);
   - arrastar pela barra de título destaca a janela e a deixa FLUTUANDO sobre o menu (com alça nos quatro lados);
     soltar no topo da tela maximiza; o botão "acoplar" (⇱) devolve ao lugar; duplo clique na barra maximiza;
   - barra de tarefas ("Janelas") com um botão por janela e "Organizar" para restaurar o layout padrão;
   - o estado de cada janela é lembrado entre visitas (localStorage "chemos-panes").
   Em telas estreitas (< 900 px) as janelas ficam empilhadas (sem flutuar), mantendo minimizar/maximizar/fechar.
   Os nós originais (ids, ouvintes, filtros) são MOVIDOS, não copiados: nada do menu precisa saber que existem janelas.
   Janelas flutuantes/maximizadas vivem no <body> (a tela é animada com transform, que quebraria position: fixed)
   e são removidas ao sair do menu.

   API: window.OSDesk = { mount, teardown, panes, setState, organize }. */
(function () {
  "use strict";
  if (typeof document === "undefined") return;

  var KEY = "chemos-panes", NARROW = 900;
  var panes = [], dock = null, bd = null, big = null, mo = null, tmr = 0, stopT = 0, zP = 50, saveT = 0, resT = 0;

  function snd(n) { try { if (window.Sound) window.Sound.play(n); } catch (e) { /* som é opcional */ } }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* armazenamento indisponível: o layout só não é lembrado */ } }
  function narrow() { return window.innerWidth < NARROW; }

  /* quais nós do menu entram em cada janela (o menu é montado por várias camadas, então escolhemos por id/forma) */
  var DEFS = [
    { id: "welcome", title: "Boas-vindas", ico: "✦", span: 2, h: 0, pick: function (k) { return k.filter(function (n) { return n.id === "welcome-box"; }); } },
    { id: "trilhas", title: "Trilhas sugeridas", ico: "⇢", span: 1, h: 340, pick: function (k) { return k.filter(function (n) { return n.tagName === "SECTION" && n.id !== "mod-map"; }); } },
    { id: "mapa", title: "Mapa de módulos", ico: "▣", span: 1, h: 340, pick: function (k) { return k.filter(function (n) { return n.id === "mod-map"; }); } },
    { id: "lista", title: "Todos os módulos", ico: "☰", span: 2, h: 460, pick: function (k) { return k.filter(function (n) { return n.id === "menu-filter" || n.id === "menu-groups" || n.id === "menu-empty" || (n.tagName === "LABEL" && n.classList.contains("sr-only")); }); } }
  ];
  var GLYPH = { open: "◉", min: "–", closed: "○", float: "❐", max: "▢" };

  /* ---------- persistência ---------- */
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      var o = {};
      panes.forEach(function (p) { o[p.def.id] = { s: p.state === "max" ? (p.prev || "open") : p.state, bh: p.bh || 0, r: p.rect || null }; });
      lsSet(KEY, o);
    }, 150);
  }

  /* ---------- aplicar estado ---------- */
  function clampRect(r) {
    var w = Math.min(Math.max(r.w, 300), window.innerWidth - 16), h = Math.min(Math.max(r.h, 170), window.innerHeight - 80);
    return { x: Math.max(4, Math.min(r.x, window.innerWidth - w - 4)), y: Math.max(4, Math.min(r.y, window.innerHeight - h - 4)), w: w, h: h };
  }
  function toBody(p) {
    if (p.el.parentNode !== document.body) {
      if (!p.ph) { p.ph = el("div", "os-pane-ph"); p.ph.hidden = true; }
      if (p.el.parentNode) p.el.parentNode.insertBefore(p.ph, p.el);
      var cs = getComputedStyle(p.el); p.el.style.fontSize = cs.fontSize; p.el.style.lineHeight = cs.lineHeight;   // fora do conteúdo a janela perderia a escala de fonte herdada
      document.body.appendChild(p.el);
    }
  }
  function toGrid(p) { if (p.ph && p.ph.parentNode && p.el.parentNode !== p.ph.parentNode) p.ph.parentNode.insertBefore(p.el, p.ph); }
  function raise(p) {
    if (zP >= 54) {                                                                   // renumera: janelas flutuantes ficam abaixo da barra de tarefas (55) e do modal (57+)
      var fl = panes.filter(function (x) { return x.state === "float"; }).sort(function (a, b) { return (+a.el.style.zIndex || 0) - (+b.el.style.zIndex || 0); });
      zP = 50; fl.forEach(function (x) { x.el.style.zIndex = ++zP; });
    }
    p.el.style.zIndex = ++zP;
  }
  function holdHeight() {                                                                // janelas flutuantes saem da grade: sem isso a página encolhe e a barra de tarefas perde a posição fixa no topo
    var host = document.getElementById("viewport");
    if (big && host) big.style.minHeight = (!narrow() && panes.some(function (x) { return x.state === "float"; })) ? host.clientHeight + "px" : "";
  }
  function apply(p) {
    holdHeight();
    var s = p.state, e = p.el, mobileFallback = s === "float" && narrow();
    if (mobileFallback) s = "open";                                                   // telas estreitas não têm janelas flutuantes
    e.classList.remove("os-pane-min", "os-pane-float", "os-pane-max");
    e.style.left = e.style.top = e.style.width = e.style.height = e.style.zIndex = "";
    if (s !== "float" && s !== "max") e.style.fontSize = e.style.lineHeight = "";
    if (s === "closed") { toGrid(p); e.hidden = true; }
    else {
      e.hidden = false;
      if (s === "float") {
        toBody(p); e.classList.add("os-pane-float"); p.rect = clampRect(p.rect || { x: 60, y: 120, w: 520, h: 360 });
        e.style.left = p.rect.x + "px"; e.style.top = p.rect.y + "px"; e.style.width = p.rect.w + "px"; e.style.height = p.rect.h + "px"; raise(p);
      } else if (s === "max") { toBody(p); e.classList.add("os-pane-max"); }
      else { toGrid(p); if (s === "min") e.classList.add("os-pane-min"); }
    }
    p.body.style.height = (s === "open" && p.bh) ? p.bh + "px" : "";
    var isMin = s === "min";
    p.bMin.setAttribute("aria-expanded", isMin ? "false" : "true"); p.bMin.setAttribute("aria-label", (isMin ? "Expandir " : "Recolher ") + p.def.title); p.bMin.textContent = isMin ? "+" : "–";
    p.bMax.setAttribute("aria-pressed", s === "max" ? "true" : "false"); p.bMax.setAttribute("aria-label", (s === "max" ? "Restaurar " : "Maximizar ") + p.def.title); p.bMax.textContent = s === "max" ? "❐" : "▢";
    p.bDock.hidden = !(s === "float");
    p.el.dataset.state = p.state;
    backdropSync(); updateDock(); save();
  }
  function setState(p, s) {
    var was = p.state;
    if (s !== was) snd(s === "min" ? "min" : s === "closed" ? "close" : s === "max" ? "max" : was === "min" ? "max" : was === "closed" ? "open" : "drop");
    if (s === "max" && p.state !== "max") p.prev = p.state === "float" ? "float" : p.state === "min" ? "min" : "open";
    if (s !== "max") p.prev = null;
    p.state = s; apply(p);
  }
  function restore(p) { snd("min"); var back = p.prev || "open"; p.prev = null; p.state = back; apply(p); }
  function refocus(b) { setTimeout(function () { try { b.focus({ preventScroll: true }); } catch (e) { /* o botão pode ter sumido */ } }, 0); }

  function backdropSync() {
    var any = panes.some(function (p) { return p.state === "max"; });
    if (any && !bd) {
      bd = el("div", "os-pane-backdrop"); bd.setAttribute("aria-hidden", "true"); document.body.appendChild(bd);
      bd.addEventListener("click", function () { panes.forEach(function (p) { if (p.state === "max") restore(p); }); });
    } else if (!any && bd) { bd.remove(); bd = null; }
  }

  /* ---------- barra de tarefas ---------- */
  function updateDock() {
    if (!dock) return;
    panes.forEach(function (p) {
      var c = p.chip; if (!c) return;
      c.textContent = GLYPH[p.state] + " " + p.def.title;
      c.setAttribute("aria-pressed", (p.state === "closed" || p.state === "min") ? "false" : "true");
      c.setAttribute("aria-label", p.def.title + ": " + ({ open: "aberta", min: "recolhida", closed: "fechada", float: "flutuando", max: "maximizada" })[p.state]);
    });
  }
  function chipClick(p) {
    if (p.state === "closed" || p.state === "min") { setState(p, "open"); if (p.el.scrollIntoView) { try { p.el.scrollIntoView({ block: "nearest" }); } catch (e) { /* sem rolagem suave */ } } }
    else if (p.state === "max") restore(p);
    else if (p.state === "float") raise(p);
    else setState(p, "min");
  }
  function organize() {
    snd("open");
    panes.forEach(function (p) { p.bh = 0; p.rect = null; p.prev = null; p.state = "open"; apply(p); });
    lsSet(KEY, {});
  }
  function buildDock() {
    dock = el("div", "os-dock"); dock.setAttribute("role", "toolbar"); dock.setAttribute("aria-label", "Janelas do menu");
    dock.appendChild(el("span", "os-dock-label", "Janelas"));
    panes.forEach(function (p) { var c = el("button", "os-dock-chip"); c.type = "button"; c.addEventListener("click", function () { chipClick(p); }); p.chip = c; dock.appendChild(c); });
    var t = el("button", "os-dock-chip os-dock-tile", "⊞ Mosaico"); t.type = "button"; t.setAttribute("aria-label", "Mosaico: lado a lado em tela"); t.style.marginLeft = "auto"; t.addEventListener("click", function () { say(tile() + " janelas em mosaico."); }); dock.appendChild(t);
    var live = el("div", "os-dock-live"); live.setAttribute("role", "status"); live.setAttribute("aria-live", "polite"); dock.appendChild(live);
    var o = el("button", "os-dock-chip os-dock-org", "⟲ Organizar"); o.type = "button"; o.setAttribute("aria-label", "Organizar janelas: restaurar o layout padrão"); o.addEventListener("click", organize); dock.appendChild(o);
    big.insertBefore(dock, big.firstChild);
  }

  /* ---------- construção de uma janela ---------- */
  function build(def, nodes, saved) {
    var pane = el("section", "os-pane"), bar = el("header", "os-pane-bar"), body = el("div", "os-pane-body"), ctl = el("span", "os-pane-ctl");
    var p = { def: def, el: pane, bar: bar, body: body, state: "open", bh: 0, rect: null, prev: null };
    pane.dataset.pane = def.id; pane.dataset.span = String(def.span); pane.setAttribute("role", "region"); pane.setAttribute("aria-label", def.title);
    pane.style.setProperty("--pane-h", def.h ? def.h + "px" : "auto");
    var ico = el("span", "os-pane-ico", def.ico); ico.setAttribute("aria-hidden", "true");
    function btn(txt, label, act) { var b = el("button", "", txt); b.type = "button"; b.setAttribute("aria-label", label); b.dataset.act = act; return b; }
    p.bMove = btn("✥", "Mover ou redimensionar " + def.title + " com o teclado. Enter para começar", "move");
    p.bDock = btn("⇱", "Acoplar " + def.title + " de volta ao menu", "dock"); p.bMin = btn("–", "Recolher " + def.title, "min"); p.bMax = btn("▢", "Maximizar " + def.title, "max"); p.bClose = btn("×", "Fechar " + def.title, "close");
    p.bDock.hidden = true; p.bMove.setAttribute("aria-pressed", "false");
    [p.bMove, p.bDock, p.bMin, p.bMax, p.bClose].forEach(function (b) { ctl.appendChild(b); });
    bar.appendChild(ico); bar.appendChild(el("span", "os-pane-title", def.title)); bar.appendChild(ctl); pane.appendChild(bar); pane.appendChild(body);
    nodes[0].parentNode.insertBefore(pane, nodes[0]);
    nodes.forEach(function (n) {
      body.appendChild(n);
      var h0 = (def.id === "trilhas" || def.id === "mapa") ? n.firstElementChild : null;                  // o título já está na barra; o original fica só para leitores de tela
      if (h0 && h0.classList.contains("menu-heading")) h0.classList.add("os-pane-vh");
    });
    if (saved) { p.state = saved.s || "open"; p.bh = saved.bh || 0; p.rect = saved.r || null; if (p.state === "max") p.state = "open"; if (p.state === "float" && !p.rect) p.state = "open"; }

    p.bMin.addEventListener("click", function () { if (p.state === "max") restore(p); setState(p, p.state === "min" ? "open" : "min"); refocus(p.bMin); });
    p.bMax.addEventListener("click", function () { if (p.state === "max") restore(p); else setState(p, "max"); refocus(p.bMax); });
    p.bClose.addEventListener("click", function () { setState(p, "closed"); if (p.chip) refocus(p.chip); });
    p.bDock.addEventListener("click", function () { setState(p, "open"); refocus(p.bMin); });
    bar.addEventListener("dblclick", function (e) { if (e.target.closest("button")) return; if (p.state === "max") restore(p); else setState(p, "max"); });
    pane.addEventListener("pointerdown", function () { if (p.state === "float") raise(p); });
    bar.addEventListener("pointerdown", function (e) { startDrag(p, e); });
    p.bMove.addEventListener("keydown", function (e) { moveKey(p, e); });
    p.bMove.addEventListener("blur", function () { if (!p.reparenting) endMove(p); });

    if (window.MutationObserver) { p.mo = new MutationObserver(function () { if (!body.children.length) vanish(p); }); p.mo.observe(body, { childList: true }); }   // ex.: "ENTENDI" remove a caixa de boas-vindas
    if (window.ResizeObserver) {
      p.ro = new ResizeObserver(function () {                                         // lembra o tamanho escolhido com a alça
        if (p.state === "float") { if (pane.offsetWidth > 0 && p.rect) { p.rect.w = pane.offsetWidth; p.rect.h = pane.offsetHeight; save(); } }   // só largura/altura: a posição é nossa e getBoundingClientRect sofre a animação de entrada (transform)
        else if (p.state === "open" && body.style.height) { var h = Math.round(body.getBoundingClientRect().height); if (h > 0 && Math.abs(h - (p.bh || def.h)) > 2) { p.bh = h; save(); } }
      });
      p.ro.observe(pane); p.ro.observe(body);
    }
    return p;
  }
  function vanish(p) {
    if (p.mo) p.mo.disconnect(); if (p.ro) p.ro.disconnect();
    if (p.el.parentNode) p.el.remove(); if (p.ph && p.ph.parentNode) p.ph.remove();
    if (p.chip && p.chip.parentNode) p.chip.remove();
    panes = panes.filter(function (x) { return x !== p; }); backdropSync();
  }

  /* ---------- área de trabalho, encaixe nas bordas e mosaico ---------- */
  function hostTop() {                                                                                        // onde a barra de tarefas (sticky) fica quando "presa" no topo: borda do contêiner + o padding dele
    var h = document.getElementById("viewport"); if (!h) return 54;
    return h.getBoundingClientRect().top + h.clientTop + (parseFloat(getComputedStyle(h).paddingTop) || 0);
  }
  function work() {                                                                                           // espaço das janelas: abaixo da barra de tarefas (fixa no topo da área) e acima do rodapé
    var top = Math.ceil(hostTop() + (dock ? dock.offsetHeight : 0)) + 6;
    return { x: 6, y: top, w: window.innerWidth - 12, h: window.innerHeight - top - 56 };
  }
  function dockToTop() {                                                                                      // leva a barra de tarefas ao topo da área (instantâneo) para que as janelas não a cubram
    var host = document.getElementById("viewport"); if (!dock || !host) return;
    big.style.minHeight = host.clientHeight + "px";
    try { host.scrollTo({ top: Math.max(0, host.scrollTop + dock.getBoundingClientRect().top - hostTop()), behavior: "instant" }); } catch (e) { /* sem rolagem: mantém a posição */ }
  }
  function snapRect(kind) {
    var a = work(), w = Math.floor((a.w - 6) / 2);
    return kind === "left" ? { x: a.x, y: a.y, w: w, h: a.h } : { x: a.x + w + 6, y: a.y, w: w, h: a.h };
  }
  function showSnap(kind) {
    var r = kind === "left" || kind === "right" ? snapRect(kind) : kind === "max" ? work() : null, v = document.querySelector(".os-snap");
    if (!r) { if (v) v.remove(); return; }
    if (!v) { v = el("div", "os-snap"); v.setAttribute("aria-hidden", "true"); document.body.appendChild(v); }
    v.style.left = r.x + "px"; v.style.top = r.y + "px"; v.style.width = r.w + "px"; v.style.height = r.h + "px";
  }
  function tile() {
    if (narrow()) return 0;
    dockToTop();
    var list = panes.filter(function (p) { return p.state !== "closed"; }), a = work(), g = 6, n = list.length, hw = Math.floor((a.w - g) / 2), hh = Math.floor((a.h - g) / 2), rs;
    if (!n) return 0;
    if (n === 1) rs = [a];
    else if (n === 2) rs = [{ x: a.x, y: a.y, w: hw, h: a.h }, { x: a.x + hw + g, y: a.y, w: hw, h: a.h }];
    else if (n === 3) rs = [{ x: a.x, y: a.y, w: hw, h: a.h }, { x: a.x + hw + g, y: a.y, w: hw, h: hh }, { x: a.x + hw + g, y: a.y + hh + g, w: hw, h: hh }];
    else rs = [{ x: a.x, y: a.y, w: hw, h: hh }, { x: a.x + hw + g, y: a.y, w: hw, h: hh }, { x: a.x, y: a.y + hh + g, w: hw, h: hh }, { x: a.x + hw + g, y: a.y + hh + g, w: hw, h: hh }];
    snd("snap"); list.forEach(function (p, i) { p.prev = null; p.rect = rs[i]; p.state = "float"; apply(p); });
    dockToTop();                                                                                              // o navegador pode ter reajustado a rolagem quando as janelas saíram da grade
    return n;
  }
  function say(t) { var l = dock && dock.querySelector(".os-dock-live"); if (l) l.textContent = t; }

  /* ---------- mover e redimensionar pelo teclado (botão ✥ da barra de título) ---------- */
  function place(p) { var e = p.el; e.style.left = p.rect.x + "px"; e.style.top = p.rect.y + "px"; e.style.width = p.rect.w + "px"; e.style.height = p.rect.h + "px"; }
  function beginMove(p) {
    if (narrow()) return;
    if (p.state !== "float") {
      var r = p.el.getBoundingClientRect(); p.rect = { x: r.left, y: r.top, w: r.width, h: Math.max(r.height, 240) };
      p.reparenting = true; p.state = "float"; apply(p); p.bMove.focus(); p.reparenting = false;      // mover o nó no DOM tira o foco: não conta como "sair" do modo
    }
    p.moving = true; p.bMove.setAttribute("aria-pressed", "true");
    say(p.def.title + ": modo mover. Setas movem, Shift mais setas redimensionam, Enter conclui.");
  }
  function endMove(p) {
    if (!p.moving) return;
    p.moving = false; p.bMove.setAttribute("aria-pressed", "false"); save(); say(p.def.title + ": posição definida.");
  }
  function moveKey(p, e) {
    var k = e.key, d = 20, dx = 0, dy = 0;
    if (!p.moving) { if (k === "Enter" || k === " ") { e.preventDefault(); beginMove(p); } return; }
    if (k === "ArrowLeft") dx = -d; else if (k === "ArrowRight") dx = d; else if (k === "ArrowUp") dy = -d; else if (k === "ArrowDown") dy = d;
    else if (k === "Enter" || k === " " || k === "Escape") { e.preventDefault(); e.stopPropagation(); endMove(p); return; }
    else return;
    e.preventDefault(); e.stopPropagation();
    if (e.shiftKey) { p.rect.w += dx; p.rect.h += dy; } else { p.rect.x += dx; p.rect.y += dy; }
    p.rect = clampRect(p.rect); place(p);
    say(Math.round(p.rect.x) + ", " + Math.round(p.rect.y) + " — " + Math.round(p.rect.w) + " por " + Math.round(p.rect.h));
  }

  /* ---------- arrastar pela barra: destaca a janela e a deixa flutuando ---------- */
  function startDrag(p, e) {
    if (e.target.closest("button") || e.button > 0 || p.state === "max" || narrow() || e.pointerType === "touch") return;
    var sx = e.clientX, sy = e.clientY, started = false, ox = 0, oy = 0, snap = null;
    function mv(ev) {
      if (!started) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        started = true;
        if (p.state !== "float") { var r = p.el.getBoundingClientRect(); p.rect = { x: r.left, y: r.top, w: r.width, h: Math.max(r.height, 240) }; p.state = "float"; apply(p); }
        var r2 = p.el.getBoundingClientRect(); ox = sx - r2.left; oy = sy - r2.top; p.el.classList.add("os-pane-drag");
      }
      var x = Math.max(4 - p.rect.w + 120, Math.min(window.innerWidth - 120, ev.clientX - ox)), y = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - oy));
      p.el.style.left = x + "px"; p.el.style.top = y + "px"; p.rect.x = x; p.rect.y = y;
      snap = ev.clientX < 6 ? "left" : ev.clientX > window.innerWidth - 6 ? "right" : ev.clientY < 6 ? "max" : null; showSnap(snap);   // encostar numa borda mostra onde a janela vai encaixar
    }
    function up() {
      document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
      if (!started) return;
      p.el.classList.remove("os-pane-drag"); showSnap(null);
      if (snap === "max") setState(p, "max");                                                                       // soltar no topo = maximizar
      else if (snap) { snd("snap"); dockToTop(); p.rect = snapRect(snap); apply(p); dockToTop(); }                                                         // soltar na lateral = metade da tela
      else { var r = p.el.getBoundingClientRect(); p.rect = { x: r.left, y: r.top, w: r.width, h: r.height }; save(); }
    }
    document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  }

  /* ---------- montagem no menu ---------- */
  function wrap(b) {
    big = b; big.id = "os-panes"; big.classList.add("os-panes");
    var kids = [].slice.call(big.children), saved = lsGet(KEY, {});
    DEFS.forEach(function (def) {
      var nodes = def.pick(kids); if (!nodes.length) return;
      panes.push(build(def, nodes, saved[def.id]));
    });
    if (!panes.length) return;
    buildDock();
    panes.forEach(function (p) { apply(p); });
  }
  function tryWrap() {
    var sc = document.getElementById("screen-content"), g = document.getElementById("menu-groups");
    if (!sc || sc.querySelector("#os-panes")) { stopWatch(); return; }
    if (!g || !document.getElementById("mod-map")) return;                          // o mapa é inserido de forma assíncrona por outra camada: espera
    wrap(g.parentElement); stopWatch();
  }
  function stopWatch() { if (mo) { mo.disconnect(); mo = null; } clearTimeout(tmr); clearTimeout(stopT); }
  function schedule() { clearTimeout(tmr); tmr = setTimeout(tryWrap, 40); }

  function teardown() {
    stopWatch(); clearTimeout(saveT);
    panes.forEach(function (p) { if (p.mo) p.mo.disconnect(); if (p.ro) p.ro.disconnect(); if (p.el.parentNode) p.el.remove(); if (p.ph && p.ph.parentNode) p.ph.remove(); });
    panes = []; if (bd) { bd.remove(); bd = null; } dock = null; big = null;
  }
  function mount() {
    teardown();
    var sc = document.getElementById("screen-content"); if (!sc) return;
    if (window.MutationObserver) { mo = new MutationObserver(schedule); mo.observe(sc, { childList: true, subtree: true }); stopT = setTimeout(stopWatch, 4000); }
    schedule();
  }

  /* ---------- atalhos e engates ---------- */
  document.addEventListener("keydown", function (e) {                                // Esc restaura a janela maximizada (antes do "Esc = menu" global)
    if (e.key !== "Escape") return;
    var m = panes.filter(function (p) { return p.state === "max"; })[0];
    if (m && !(typeof isModalOpen === "function" && isModalOpen())) { e.preventDefault(); e.stopImmediatePropagation(); restore(m); refocus(m.bMax); }
  }, true);
  window.addEventListener("resize", function () { clearTimeout(resT); resT = setTimeout(function () { panes.forEach(function (p) { if (p.state === "float") apply(p); }); }, 120); });

  var origHome = window.renderHomeInner;
  if (typeof origHome === "function") window.renderHomeInner = function () { origHome.apply(this, arguments); mount(); };
  var origTool = window.renderToolInner;
  if (typeof origTool === "function") window.renderToolInner = function () { teardown(); return origTool.apply(this, arguments); };

  if (window.__palActions) window.__palActions.push(["Janelas: organizar o menu", function () { organize(); }], ["Janelas: mosaico", function () { tile(); }]);   // sempre há um caminho de volta pelo teclado (Ctrl+K)
  window.OSDesk = {
    mount: mount, teardown: teardown, organize: organize, tile: tile,
    panes: function () { return panes.map(function (p) { return { id: p.def.id, state: p.state }; }); },
    setState: function (id, s) { var p = panes.filter(function (x) { return x.def.id === id; })[0]; if (p) { if (s === "restore") restore(p); else setState(p, s); } return !!p; }
  };
})();

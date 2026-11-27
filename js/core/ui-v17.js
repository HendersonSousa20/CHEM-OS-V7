/* CHEM.OS v17 — acabamento visual: marcador de célula no título do módulo e destaque da ação principal. */
(function () {
  "use strict";
  var sc = document.getElementById("screen-content"); if (!sc || !window.MutationObserver) return;
  var PRIMARY = /^\s*(CALCULAR|COMEÇAR|ANALISAR|SOMAR|CONVERTER|BALANCEAR|AJUSTAR|SIMULAR|GERAR|RESOLVER|PREVER|VERIFICAR|PESQUISAR)\b/i;
  function tile() {
    var h = sc.querySelector(".text-xl.font-bold, h2.text-xl"); if (!h || h.dataset.v17) return;
    var n = h.firstChild; if (!n || n.nodeType !== 3) return;
    var m = n.nodeValue.match(/^\s*(\d{1,2})\.\s*(?:\[([A-Z0-9]{2,4})\]\s*)?/); if (!m) return;
    h.dataset.v17 = "1";
    var t = document.createElement("span"); t.className = "mod-tile"; t.setAttribute("aria-hidden", "true"); t.dataset.n = m[1]; if (m[2]) t.dataset.tag = m[2];
    var sr = document.createElement("span"); sr.className = "sr-only"; sr.textContent = m[0];
    var rest = document.createElement("span"); rest.className = "mod-title-text";
    n.nodeValue = n.nodeValue.slice(m[0].length);
    while (n) { var next = n.nextSibling; rest.appendChild(n); n = next; }
    h.classList.add("mod-title"); h.append(t, sr, rest);
  }
  function primary() {
    sc.querySelectorAll(".dos-btn:not([data-v17])").forEach(function (b) {
      b.dataset.v17 = "1";
      if (!b.closest(".crumb, .hero-actions") && PRIMARY.test(b.textContent)) b.classList.add("btn-primary");
    });
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function homeMap() {
    var G = window.CHEM_GROUPS, H = window.MODULE_HELP;
    if (!G || !H || !sc.querySelector(".hero-title") || sc.querySelector("#mod-map")) return;
    var tr = sc.querySelector(".track"); if (!tr) return;
    var host = tr.parentElement, sec = document.createElement("section"), i = 0;
    sec.id = "mod-map"; sec.setAttribute("aria-label", "Todos os módulos");
    sec.innerHTML = '<div class="menu-heading">▣ TODOS OS MÓDULOS</div>' + G.map(function (g) {
      return '<div class="map-group"><div class="map-name">' + esc(g[0]) + '</div><div class="map-grid">' + g[1].map(function (n) {
        var nm = (H[n] && H[n][3]) || ("Módulo " + n);
        return '<button type="button" class="map-tile" style="--i:' + (i++) + '" onclick="renderTool(' + n + ')" aria-label="Módulo ' + n + ': ' + esc(nm) + '"><span class="map-n" aria-hidden="true">' + n + '</span><span class="map-t">' + esc(nm) + '</span></button>';
      }).join("") + "</div></div>";
    }).join("");
    host.after(sec);
  }
  function flash(list) {
    list.forEach(function (m) {
      var t = m.target.nodeType === 1 ? m.target : m.target.parentElement, box = t && t.closest && t.closest('[aria-live="polite"].dos-border');
      if (!box || !box.isConnected) return;
      box.classList.remove("res-flash"); void box.offsetWidth; box.classList.add("res-flash");
      box.addEventListener("animationend", function h() { box.classList.remove("res-flash"); box.removeEventListener("animationend", h); });
    });
  }
  new MutationObserver(flash).observe(sc, { childList: true, subtree: true, characterData: true });
  function syncStatic() {
    var M = window.CHEMOS_MAJOR, N = window.MODULE_MAX;
    if (M) { document.title = document.title.replace(/CHEM\.OS v\d+/, "CHEM.OS v" + M);
      var hb = document.querySelector("header[role=banner]"); if (hb) hb.querySelectorAll("div").forEach(function (d) { d.childNodes.forEach(function (n) { if (n.nodeType === 3 && /CHEM\.OS v\d+/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/CHEM\.OS v\d+/, "CHEM.OS v" + M); }); }); }
    if (N) { var cli = document.getElementById("cli-input"); if (cli) cli.placeholder = cli.placeholder.replace(/\(1-\d+\)/, "(1-" + N + ")");
      var lb = document.querySelector('label[for="cli-input"]'); if (lb) lb.textContent = lb.textContent.replace(/\(1 a \d+\)/, "(1 a " + N + ")"); }
  }
  syncStatic();
  var timer; function run() { clearTimeout(timer); timer = setTimeout(function () { tile(); primary(); homeMap(); }, 30); }
  new MutationObserver(run).observe(sc, { childList: true, subtree: true }); run();
})();

/* Ícones próprios do CHEM.OS: SVG de traço (24×24) na cor do tema, aplicados a botões e módulos. */
(function () {
  "use strict";
  const P = {
    balance: "M4 9h15l-4-4M20 15H5l4 4", scale: "M12 4v16M6 20h12M4 7h16M4 7l-2 6h6L6 7M18 7l-2 6h6l-2-6",
    mass: "M7 9h10l3 11H4zM12 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5", molecule: "M12 3l7.8 4.5v9L12 21l-7.800-4.5v-9zM12 8a4 4 0 1 0 .1 0",
    book: "M12 6C9 4 5 4 3 5v14c2-1 6-1 9 1 3-2 7-2 9-1V5c-2-1-6-1-9 1zM12 6v14", repeat: "M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5",
    pencil: "M4 20l1-5L16 4l4 4L9 19zM14 6l4 4", flask: "M9 3h6M10 3v6l-6 10a1.500 1.500 0 0 0 1.300 2h13.400a1.500 1.500 0 0 0 1.300-2L14 9V3M7 15h10",
    drop: "M12 3s7 7.500 7 12a7 7 0 0 1-14 0c0-4.500 7-12 7-12z", temp: "M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0M12 9v8",
    bolt: "M13 2L4 14h7l-1 8 9-12h-7z", chart: "M4 3v17h17M7 16l4-5 3 3 5-7", clock: "M12 3a9 9 0 1 0 .1 0M12 7v5l4 2",
    atom: "M12 10.500a1.500 1.500 0 1 0 .1 0M12 8c10 0 10 8 0 8S2 8 12 8M8.500 10c5-8.700 12-4.700 7 4s-12 4.700-7-4", shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4",
    table: "M3 4h18v16H3zM3 10h18M3 15h18M9 10v10M15 10v10", gas: "M4 4h16v16H4zM8 8h.1M15 10h.1M10 15h.1M16 16h.1", calc: "M5 3h14v18H5zM8 7h8M8 12h.1M12 12h.1M16 12h.1M8 16h.1M12 16h.1M16 16h.1",
    menu: "M4 6h16M4 12h16M4 18h16", search: "M10.500 4a6.500 6.500 0 1 0 .1 0M15.500 15.500L21 21", star: "M12 3l2.700 5.700 6.300.800-4.600 4.300 1.200 6.200-5.600-3.100-5.600 3.100 1.200-6.200L3 9.500l6.300-.8z",
    gear: "M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5", back: "M19 12H5M11 6l-6 6 6 6", note: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3", more: "M5 12h.1M12 12h.1M19 12h.1"
  };
  // A ordem importa: o primeiro padrão que casar com o nome escolhe o ícone.
  const RULES = [[/balanc|balance/i, "balance"], [/estequio|limitante|rendimento/i, "scale"], [/massa molar|mol e massa/i, "mass"], [/seguran|ghs|risco/i, "shield"], [/peri[óo]dic|element/i, "table"],
    [/mol[ée]cul|estrutur|editor|org[âa]n|pubchem|is[ôo]mer/i, "molecule"], [/guia|estud|gloss|trilha/i, "book"], [/revis|quiz|flash/i, "repeat"], [/caderno|nota|relat/i, "note"],
    [/\bph\b|[áa]cid|base|tamp[ãa]o|titula|solub|kps/i, "drop"], [/g[áa]s|gases|maxwell/i, "gas"], [/termo|temperat|calor|entalp|arrhenius|fase/i, "temp"], [/eletro|pilha|nernst|redox|galv|c[ée]lula/i, "bolt"],
    [/cin[ée]t|meia.vida|decaimento|tempo/i, "clock"], [/gr[áa]fic|estat|regress|calibra|beer|espectr|equil/i, "chart"], [/solu[çc]|dilu|preparo|laborat|experim/i, "flask"], [/at[ôo]m|qu[âa]nt|is[óo]top|nuclear|orbital/i, "atom"]];

  const svg = name => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${P[name] || P.calc}"/></svg>`;
  const forName = text => (RULES.find(r => r[0].test(text)) || [null, "calc"])[1];
  window.ChemIcons = { svg: svg, forName: forName };

  const DOCK = { "renderHome()": "menu", "openPalette()": "search", "showProgress()": "star", "showSettings()": "gear" };
  const TOOLBAR = [[/^← /, "back"], [/CADERNO/, "note"], [/MAIS$/, "more"]];

  function add(el, name) {
    if (el.querySelector("svg.ico")) return;
    el.insertAdjacentHTML("afterbegin", svg(name));
  }
  function decorate() {
    clean();
    // Mapa, trilhas e listas de módulos (botões); links dentro de texto ficam como estão.
    document.querySelectorAll('button[onclick^="renderTool("]:not(.os-app)').forEach(el => add(el, forName(el.getAttribute("aria-label") || el.textContent)));
    document.querySelectorAll("button[onclick]").forEach(el => {
      const name = DOCK[el.getAttribute("onclick")];
      if (name && el.querySelector("span") && !el.querySelector("svg.ico")) { el.firstChild.textContent = ""; add(el, name); }
    });
    // A barra inferior marca "Menu" quando a tela inicial está aberta.
    const home = document.querySelector('nav > button[onclick="renderHome()"]');
    if (home) { if (document.getElementById("start-paths")) home.setAttribute("aria-current", "page"); else home.removeAttribute("aria-current"); }
    document.querySelectorAll("#screen-content button").forEach(el => {
      const rule = TOOLBAR.find(r => r[0].test(el.textContent.trim()));
      if (rule && !el.querySelector("svg.ico")) { el.textContent = el.textContent.replace(/^\s*[←+⋯]\s*/, ""); add(el, rule[1]); }
    });
  }
  // Etiquetas internas ([LAB], [F+F]…) não dizem nada ao aluno. Só o texto visível é limpo.
  const TAG = /\[(SIM|EDT|LIV|LAB|F\+F|A\+F|B\+F|MED|ATM|DET|CASO|QUIZ|TST|REG|ION|ÍON|NOVO|!|AMB|ANL|ATM|BAT|BIO|CAR|CAT|CIN|CRI|CRM|EAN|ELE|ELQ|EQL|ESP|EST|FAS|FIM|GAS|GEO|INO|IÔN|LIG|MEC|MED|MOL|NOM|NUC|OMT|ORG|PH|POL|QNT|REA|RED|SOL|STA|TAB|TER|TRM)\]\s*/g;
  function clean() {
    const walker = document.createTreeWalker(document.getElementById("screen-content") || document.body, 4);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      TAG.lastIndex = 0;
      if (TAG.test(node.nodeValue)) node.nodeValue = node.nodeValue.replace(TAG, "");
    }
  }
  let queued = false;
  const schedule = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; decorate(); }, 30); };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  schedule();
})();

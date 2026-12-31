/* Testes de UX (jsdom): trilhas/descrições, ajuda por módulo, cálculo ao vivo, casas decimais, ajustes/modo leitura, barra inferior, progresso e camada de rede.
   Uso: npm run serve (outro terminal) e npm run test:ux */
const { JSDOM, VirtualConsole } = require("jsdom");
const BASE = process.env.CHEMOS_BASE || "http://localhost:8080/", sleep = ms => new Promise(r => setTimeout(r, ms));
const BP = w => {
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  Object.defineProperty(w.HTMLElement.prototype, "innerText", { get() { return this.textContent; }, set(v) { this.textContent = v; } });
  w.AudioContext = class { constructor() { this.currentTime = 0; this.destination = {}; } createOscillator() { return { connect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {} }, type: "" }; } createGain() { return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }; } };
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (t, k) => k === "canvas" ? {} : (k === "measureText" ? () => ({ width: 10 }) : (k in t ? t[k] : () => {})), set: (t, k, v) => (t[k] = v, true) });
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.fetch = (u, o = {}) => new Promise((res, rej) => { if (o.signal) o.signal.addEventListener("abort", () => rej(Object.assign(new Error("abort"), { name: "AbortError" }))); if (String(u).includes("ok")) setTimeout(() => res({ ok: true }), 20); });
};

let ok = 0, bad = 0; const check = (n, c, info = "") => { c ? ok++ : bad++; console.log(c ? "OK   " : "FALHA", n, info); };
(async () => {
  const dom = await JSDOM.fromURL(BASE + "index.html", { runScripts: "dangerously", resources: "usable", pretendToBeVisual: true, virtualConsole: new VirtualConsole(), beforeParse: BP });
  for (let i = 0; i < 80 && !(dom.window.document.getElementById("menu-filter") || dom.window.document.querySelector(".menu-item")); i++) await sleep(250); for (let i = 0; i < 160 && !dom.window.CHEMOS_READY; i++) await sleep(250); await sleep(400);
  const w = dom.window, d = w.document, sc = () => d.getElementById("screen-content"), txt = id => ((d.getElementById(id) || {}).textContent || "").replace(/\s+/g, " ").trim();
  // início
  w.renderHome(); await sleep(50);
  check("home: trilhas", d.querySelectorAll(".track").length === (w.TRACKS || []).length && d.querySelectorAll(".track").length >= 5, d.querySelectorAll(".track").length + " trilhas");
  check("home: descrição em todos os módulos", d.querySelectorAll("#menu-groups .menu-desc").length >= 34, d.querySelectorAll("#menu-groups .menu-desc").length + " descrições");
  check("home: boas-vindas na primeira visita", !!d.getElementById("welcome-box"));
  const f = d.getElementById("menu-filter"); f.value = "equilíbrio químico"; f.dispatchEvent(new w.Event("input", { bubbles: true }));
  check("busca encontra por descrição (ex.: 'constante de equilíbrio')", (f.value = "constante de equilíbrio", f.dispatchEvent(new w.Event("input", { bubbles: true })), d.querySelectorAll("#menu-groups .menu-item:not(.hidden)").length >= 1));
  // ajuda por módulo
  let missing = []; for (let n = 1; n <= w.MODULE_MAX; n++) { w.renderTool(n); if (!sc().querySelector(".mod-desc") || !sc().querySelector(".mod-help")) missing.push(n); }
  check("ajuda (descrição + teoria) em todos os 34 módulos", !missing.length, missing.join(",") || "");
  w.renderTool(6); check("glossário: Ka com dica", !!sc().querySelector("abbr.gloss"));
  // cálculo ao vivo: resultado ao abrir
  const init = {}; for (const n of [3, 5, 9, 10, 12, 14, 16, 18, 19, 27, 29, 30, 31]) { w.renderTool(n); await sleep(120); const r = [...d.querySelectorAll('#screen-content [id$="-result"]')].map(e => e.textContent).join(" ").replace(/\s+/g, " ").trim(); init[n] = r; }
  const weak = Object.entries(init).filter(([n, r]) => !r || /^(clique|digite|aguardando|preencha)/i.test(r) || (/inv[áa]lid|erro|informe/i.test(r.slice(0, 120)) || /\bNaN\b|\bundefined\b/.test(r)));
  check("ao vivo: resultado inicial válido nos módulos listados", !weak.length, weak.map(([n, r]) => n + ":" + r.slice(0, 40)).join(" | "));
  // ao vivo: atualiza ao digitar
  w.renderTool(5); await sleep(150); const before = [...d.querySelectorAll('#screen-content [id$="-result"]')].map(e => e.textContent).join("|");
  const c1 = d.getElementById("d-c1"); c1.value = String(parseFloat(c1.value || "1") * 2); c1.dispatchEvent(new w.Event("input", { bubbles: true })); await sleep(1000);
  const after = [...d.querySelectorAll('#screen-content [id$="-result"]')].map(e => e.textContent).join("|");
  check("ao vivo: diluição atualiza ao digitar", before !== after, before.slice(0, 40) + " → " + after.slice(0, 40));
  // casas decimais
  check("casas decimais: arredondamento de texto", w.ChemRound.roundText("pH = 2,872345 e 3.14159265 e 1.8e-5", 3) === "pH = 2,872 e 3.142 e 1.8e-5", w.ChemRound.roundText("pH = 2,872345 e 3.14159265 e 1.8e-5", 3));
  w.renderTool(6); await sleep(150); w.showSettings(); const sel = d.getElementById("set-dec"); sel.value = "2"; sel.dispatchEvent(new w.Event("change", { bubbles: true })); w.closeModal(); await sleep(50);
  const longNum = [...d.querySelectorAll('#screen-content [id$="-result"]')].map(e => e.textContent).join(" ").match(/\d+[.,]\d{3,}(?![\d]|[eE])/);
  check("casas decimais: resultados com no máximo 2 casas", !longNum, longNum ? longNum[0] : "");
  w.showSettings(); d.getElementById("set-dec").value = "auto"; d.getElementById("set-dec").dispatchEvent(new w.Event("change", { bubbles: true })); w.closeModal();
  // modo leitura sobrevive à troca de tema
  w.showSettings(); d.querySelector('#settings-body [data-act="read"]').click(); w.setTheme("amber");
  check("modo leitura persiste após trocar de tema", d.documentElement.classList.contains("reading-mode"));
  w.showSettings(); d.querySelector('#settings-body [data-act="read"]').click(); w.closeModal(); w.setTheme("green");
  check("modo leitura desligável", !d.documentElement.classList.contains("reading-mode"));
  // barra inferior, ações recolhidas, progresso
  check("barra inferior com 4 botões", d.querySelectorAll("#mobile-nav button").length === 4);
  w.renderTool(4); const bar = sc().querySelector("div.mb-2"); check("ações recolhidas em 'MAIS'", !!bar.querySelector(".bar-more .dos-btn") && !!bar.querySelector(".bar-more-toggle"), bar.querySelectorAll(".bar-more .dos-btn").length + " botões agrupados");
  bar.querySelector(".bar-more-toggle").click(); check("botão MAIS abre o grupo", bar.querySelector(".bar-more").classList.contains("open"));
  w.showProgress(); check("painel de progresso", /visitados/.test(txt("modal-body")), txt("modal-body").slice(0, 60)); w.closeModal();
  // conversor de unidade por campo, trilha, balanceador, atalho ?
  w.renderTool(11); await sleep(100);
  const gp = d.getElementById("gi-p"), ub = gp.nextElementSibling; check("campo de pressão tem botão ⇄ atm", !!ub && ub.classList.contains("unit-btn") && /atm/.test(ub.textContent), ub && ub.textContent);
  ub.click(); const uv = d.getElementById("uc-val"), uf = d.getElementById("uc-from"); uf.value = "mmHg"; uv.value = "760"; uv.dispatchEvent(new w.Event("input", { bubbles: true }));
  check("conversão 760 mmHg → 1 atm", /760 mmHg = 1 atm/.test(txt("uc-out")), txt("uc-out"));
  d.getElementById("uc-use").click(); await sleep(30); check("USAR NO CAMPO escreve o valor convertido", d.getElementById("gi-p").value === "1" && d.getElementById("modal").classList.contains("hidden"), d.getElementById("gi-p").value);
  const kt = d.getElementById("gi-t"); kt.nextElementSibling.click(); d.getElementById("uc-from").value = "°C"; d.getElementById("uc-val").value = "25"; d.getElementById("uc-val").dispatchEvent(new w.Event("input", { bubbles: true }));
  check("conversão 25 °C → 298,15 K", /25 °C = 298,15 K/.test(txt("uc-out")), txt("uc-out")); w.closeModal();
  w.renderTool(4); await sleep(50); d.getElementById("p-conc").nextElementSibling.click(); d.getElementById("uc-from").value = "mmol/L"; d.getElementById("uc-val").value = "500"; d.getElementById("uc-val").dispatchEvent(new w.Event("input", { bubbles: true }));
  check("conversão 500 mmol/L → 0,5 mol/L", /500 mmol\/L = 0,5 mol\/L/.test(txt("uc-out")), txt("uc-out")); w.closeModal();
  w.renderTool(3); await sleep(50); const tn = sc().querySelector(".track-nav"); check("trilha: módulo 3 tem próximo (Mol e massa)", !!tn && /Mol e massa/.test(tn.textContent) && !/←/.test(tn.textContent), tn && tn.textContent.slice(0, 80));
  w.renderTool(1); await sleep(50); check("trilha: último módulo da trilha mostra o fim", /fim da trilha/.test(sc().querySelector(".track-nav").textContent));
  w.renderTool(1); await sleep(100); d.getElementById("eq-input").value = "C3H8 + O2 -> CO2 + H2O"; w.runBalancer(); await sleep(500); const bp = d.querySelector(".steps-panel");
  check("passo a passo do balanceador (conferência de átomos)", !!bp && /C: esquerda 1 × 3 = 3 · direita 3 × 1 = 3 ✓/.test(bp.textContent) && /H: esquerda 1 × 8 = 8 · direita 4 × 2 = 8 ✓/.test(bp.textContent), bp ? bp.textContent.replace(/\s+/g, " ").slice(60, 200) : "painel ausente");
  d.getElementById("eq-input").value = "Fe3+ + e- -> Fe2+"; w.runBalancer(); await sleep(500); check("balanceador: sem painel quando a reação falha", !d.querySelector(".steps-panel"));
  let helped = false; const oh = w.showHelp; w.showHelp = () => { helped = true; }; d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "?", bubbles: true })); w.showHelp = oh; check("atalho ? abre a ajuda", helped);
  // separador decimal
  const sp = w.ChemRound.sepText("pH 2.87; 1.8e-5; CuSO4.5H2O; 2,2-dimetil; 1.2.3; v1.5H", "comma");
  check("vírgula decimal: converte números e preserva fórmulas, localizadores e versões", sp === "pH 2,87; 1,8e-5; CuSO4.5H2O; 2,2-dimetil; 1.2.3; v1.5H", sp);
  w.renderTool(10); await sleep(300); const t10 = txt("buffer-result");
  check("vírgula decimal: resultado do tampão com vírgula", /pH = 4,94/.test(t10) && !/\d\.\d/.test(t10.replace(/\[|\]/g, "")), t10.slice(0, 60));
  w.showSettings(); d.getElementById("set-sep").value = "auto"; d.getElementById("set-sep").dispatchEvent(new w.Event("change", { bubbles: true })); w.closeModal(); w.renderTool(10); await sleep(300);
  check("separador 'como vem do módulo' mantém o ponto", /pH = 4\.94/.test(txt("buffer-result")), txt("buffer-result").slice(0, 60));
  w.showSettings(); d.getElementById("set-sep").value = "comma"; d.getElementById("set-sep").dispatchEvent(new w.Event("change", { bubbles: true })); w.closeModal();
  // passo a passo
  const stepCase = async (name, n, vals, run, expect) => {
    w.renderTool(n); await sleep(100); Object.entries(vals).forEach(([k, val]) => { d.getElementById(k).value = val; }); w[run](); await sleep(500);
    const p = d.querySelector(".steps-panel"); check(`passo a passo: ${name}`, !!p && p.textContent.includes(expect), p ? p.textContent.replace(/\s+/g, " ").slice(0, 110) : "painel ausente");
  };
  await stepCase("diluição (V₁ = 250 × 1 ÷ 18 = 13,889 mL)", 5, { "d-c1": "18", "d-v1": "", "d-c2": "1", "d-v2": "250" }, "runDilution", "13,889");
  await stepCase("preparo (7,305 g)", 4, { "p-mm": "58.44", "p-conc": "0.5", "p-vol": "250", "p-purity": "100" }, "runPrep", "7,305");
  await stepCase("ácido fraco (pH ≈ 2,87)", 6, { "wa-conc": "0.1", "wa-ka": "1.8e-5" }, "runWeakAcidPH", "2,875");
  await stepCase("tampão (pH 5,06)", 10, { "buf-pka": "4.76", "buf-base": "0.2", "buf-acid": "0.1" }, "runBufferCalc", "5,061");
  await stepCase("gás ideal (22,41 L)", 11, { "gi-p": "1", "gi-v": "", "gi-n": "1", "gi-t": "273.15" }, "runIdealGasLaw", "22,41");
  await stepCase("Nernst (E = 1,1 V)", 12, { "ner-e0": "1.10", "ner-n": "2", "ner-q": "1", "ner-t": "298.15" }, "runNernst", "1,1");
  await stepCase("cinética ordem 1 (t½ = 13,863; [A] = 0,6065)", 14, { "kin-order": "1", "kin-k": "0.05", "kin-a0": "1", "kin-t": "10" }, "runKinetics", "0,6065");
  await stepCase("Beer-Lambert (A = 1,5)", 17, { "bl-a": "", "bl-eps": "15000", "bl-b": "1", "bl-c": "0.0001" }, "runBeerLambert", "1,5");
  await stepCase("Kps 1:2 (s = 0,015874 mol/L)", 19, { "ksp-p": "1", "ksp-q": "2", "ksp-value": "1.6e-5", "ksp-common": "0" }, "runSolubility", "0,015874");
  await stepCase("titulação forte-forte (25 mL)", 16, { "tit-ca": "0.1", "tit-va": "25", "tit-cb": "0.1", "tit-vmax": "50" }, "runTitrationCurve", "25 mL");
  await stepCase("titulação ácido fraco (pH 8,72 no equivalente)", 18, { "tf-ca": "0.1", "tf-va": "25", "tf-ka": "1.8e-5", "tf-cb": "0.1", "tf-vmax": "50" }, "runWeakTitrationCurve", "8,72");
  await stepCase("massa molar (K₄[Fe(CN)₆] = 368,3)", 3, { "molar-input": "K4[Fe(CN)6]" }, "runMolarMass", "368,3");
  await stepCase("termoquímica (ΔG° = −817,8 kJ/mol)", 9, { "thermo-eq": "CH4(g) + 2O2(g) -> CO2(g) + 2H2O(l)", "thermo-temp": "298.15" }, "runThermochemistry", "817,8");
  await stepCase("Kc (N₂ + 3H₂ ⇌ 2NH₃ → 0,023704)", 15, { "eq-kc-eq": "N2 + 3H2 -> 2NH3", "eq-kc-concs": "0.5, 1.5, 0.2" }, "runEquilibriumKc", "0,023704");
  await stepCase("estequiometria (H₂ + O₂ → H₂O; limitante O₂; 22,52 g)", 8, { "stoich-eq": "2H2 + O2 -> 2H2O", "stoich-masses": "4; 20", "stoich-actual": "" }, "runStoichiometry", "Reagente limitante: O2");
  w.showAbout(); check("sobre e limitações abre com fontes e avisos", /Pauling/.test(txt("modal-body")) && /OPSIN/.test(txt("modal-body")) && /revis/.test(txt("modal-body"))); w.closeModal();
  w.showSettings(); check("ajustes tem botão Sobre", !!d.querySelector('#settings-body [data-act="about"]')); w.closeModal();
  w.renderTool(5); await sleep(100); ["d-c1", "d-v1", "d-c2", "d-v2"].forEach(k => d.getElementById(k).value = ""); w.runDilution(); await sleep(400);
  check("passo a passo some quando os campos são inválidos", !d.querySelector(".steps-panel"));
  // rede: indicador, cancelar, offline
  const p = w.fetch("http://example.org/hang").then(() => "resolvido", e => e.name); await sleep(30);
  check("rede: indicador aparece durante a consulta", d.getElementById("net-bar") && d.getElementById("net-bar").style.display === "flex" && w.ChemNet.pending === 1);
  d.getElementById("net-cancel").click(); const r1 = await p; await sleep(20);
  check("rede: CANCELAR aborta a consulta e esconde o indicador", r1 === "AbortError" && d.getElementById("net-bar").style.display === "none", r1);
  Object.defineProperty(w.navigator, "onLine", { value: false, configurable: true });
  const off = await w.fetch("http://example.org/x").then(() => "ok", e => e.message);
  check("rede: mensagem clara quando está offline", /Sem conexão/.test(off), off.slice(0, 50));
  // regressão: a barra "modelos prontos" do editor (módulo 21) vazava para fora da tela e se duplicava a cada visita
  for (let i = 0; i < 3; i++) { w.renderTool(21); await sleep(30); }
  check("editor: barra de modelos única e dentro da tela", d.querySelectorAll("#se-tpl").length === 1 && !!d.querySelector("#se-tpl").closest("#screen-content"), d.querySelectorAll("#se-tpl").length + " barra(s)");
  w.renderTool(22); await sleep(30); w.renderHome(); await sleep(30);
  check("editor: a barra não aparece em outras telas", d.querySelectorAll("#se-tpl").length === 0, d.querySelectorAll("#se-tpl").length + " barra(s)");
  // v18.2: a janela abre sempre no topo; a paleta destaca o termo, conta resultados e não interpreta HTML digitado
  w.renderHome(); await sleep(60); w.showHelp(); await sleep(30);
  const hbox = d.querySelector("#modal .dos-border");
  check("modal: a Ajuda abre no topo (sem rolar até o último botão)", hbox.scrollTop === 0, "scrollTop=" + hbox.scrollTop);
  w.closeModal(); w.openPalette(); await sleep(30);
  const pq = d.getElementById("pal-q"); pq.value = "dilui"; pq.dispatchEvent(new w.Event("input")); await sleep(30);
  const first = d.querySelector("#pal-list button");
  check("paleta: destaca o trecho digitado (sem diferenciar acento/maiúscula)", !!first && /<mark>dilui<\/mark>/i.test(first.innerHTML), first && first.innerHTML);
  check("paleta: mostra a contagem de resultados", /resultado|Mostrando/.test(d.getElementById("pal-hint").textContent), d.getElementById("pal-hint").textContent);
  pq.value = "<b>x</b>"; pq.dispatchEvent(new w.Event("input")); await sleep(30);
  check("paleta: HTML digitado não vira marcação", d.querySelectorAll("#pal-list b").length === 0, d.getElementById("pal-list").innerHTML.slice(0, 80));
  w.closeModal();
  // v18.4: camada de sistema operacional (boot, terminal, janelas, barra de título, menu de contexto)
  check("SO: a tela de boot não bloqueia testes automatizados", !d.getElementById("os-boot"), "overlay presente");
  const run = c => w.OS.exec(c).join("\n");
  check("SO terminal: mass H2SO4 = 98,072 g/mol", /98,072 g\/mol/.test(run("mass H2SO4")), run("mass H2SO4"));
  check("SO terminal: mass mostra composição percentual", /H\s+2 × 1,008/.test(run("mass H2SO4")) && /%/.test(run("mass H2SO4")), run("mass H2SO4"));
  check("SO terminal: elem Fe e elem ouro", /Ferro.*Z = 26/.test(run("elem Fe")) && /Ouro.*Z = 79/.test(run("elem ouro")), run("elem Fe") + " | " + run("elem ouro"));
  check("SO terminal: fórmula/elemento inválidos dão erro claro", /erro/.test(run("mass Xx2")) && /não encontrado/.test(run("elem Zzz")), run("mass Xx2") + " | " + run("elem Zzz"));
  check("SO terminal: ls lista 58 módulos e filtra por nome", run("ls").split("\n").length === 58 && /Titulação forte-forte/.test(run("ls titul")), run("ls titul"));
  check("SO terminal: comando desconhecido orienta a usar help", /não encontrado.*help/.test(run("xyzzy")), run("xyzzy"));
  check("SO terminal: help lista todos os comandos", w.OS.commands().every(c => run("help").indexOf(c) >= 0), run("help").slice(0, 60));
  w.OS.exec("theme azul"); check("SO terminal: theme azul troca o tema", d.body.classList.contains("theme-blue"), d.body.className);
  w.setTheme("green");
  w.OS.openTerminal(); await sleep(30);
  const tw = d.getElementById("os-win-term");
  check("SO janela: terminal tem papel de diálogo, nome e campo rotulado", !!tw && tw.getAttribute("role") === "dialog" && !!tw.getAttribute("aria-label") && !!tw.querySelector("input[aria-label]"), tw && tw.outerHTML.slice(0, 80));
  check("SO janela: abrir de novo reaproveita a mesma janela", (w.OS.openTerminal(), w.OS.windows().filter(x => x === "term").length === 1), w.OS.windows().join());
  d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); await sleep(30);
  check("SO janela: Esc fecha a janela do topo", !d.getElementById("os-win-term"), w.OS.windows().join());
  w.renderTool(3); await sleep(60);
  const tb = d.querySelector(".os-titlebar");
  check("SO barra de título: módulo mostra número, nome e 3 controles rotulados", !!tb && /03 · Massa molar/.test(tb.textContent) && tb.querySelectorAll("button[aria-label]").length === 3, tb && tb.textContent);
  check("SO barra de título: não duplica ao reabrir o módulo", (w.renderTool(3), d.querySelectorAll(".os-titlebar").length === 1), d.querySelectorAll(".os-titlebar").length + " barras");
  w.OS.focusMode(true); check("SO modo foco: liga e desliga a classe no corpo", d.body.classList.contains("os-focus") && !w.OS.focusMode(false) && !d.body.classList.contains("os-focus"), d.body.className);
  const inp = d.getElementById("molar-input"), ev1 = new w.MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  inp.dispatchEvent(ev1); check("SO menu de contexto: respeita o menu nativo em campos de texto", !ev1.defaultPrevented && !d.getElementById("os-ctx"), "prevented=" + ev1.defaultPrevented);
  const ev2 = new w.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 50, clientY: 50 }); d.getElementById("screen-content").dispatchEvent(ev2); await sleep(30);
  check("SO menu de contexto: abre em área vazia com itens de menu", ev2.defaultPrevented && d.querySelectorAll("#os-ctx [role=menuitem]").length >= 10, "itens=" + d.querySelectorAll("#os-ctx [role=menuitem]").length);
  d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); d.getElementById("os-ctx") && d.getElementById("os-ctx").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await sleep(30);
  check("SO menu de contexto: Esc fecha", !d.getElementById("os-ctx"), "ainda aberto");
  w.renderHome(); await sleep(60);
  // v18.5: janelas do menu inicial (minimizar, maximizar, fechar, barra de tarefas, persistência)
  w.localStorage.clear(); w.renderHome(); await sleep(450);
  const P = id => d.querySelector(`[data-pane=${id}]`), st = id => (w.OSDesk.panes().find(x => x.id === id) || {}).state;
  const ACT = { 2: "min", 3: "max", 4: "close" };
  const clickIn = (id, n) => P(id).querySelector(`.os-pane-ctl button[data-act=${ACT[n]}]`).dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  check("Janelas: o menu tem 4 janelas com papel, nome e 5 controles rotulados", w.OSDesk.panes().length === 4 && [...d.querySelectorAll(".os-pane")].every(p => p.getAttribute("role") === "region" && !!p.getAttribute("aria-label") && p.querySelectorAll(".os-pane-bar button[aria-label]").length === 5), w.OSDesk.panes().map(x => x.id).join());
  check("Janelas: os nós originais foram movidos (ids e ouvintes preservados)", !!d.querySelector(".os-pane #menu-filter") && !!d.querySelector(".os-pane #mod-map") && !!d.querySelector(".os-pane #welcome-box") && d.querySelectorAll(".os-pane .menu-item").length >= 34, "itens=" + d.querySelectorAll(".os-pane .menu-item").length);
  check("Janelas: barra de tarefas tem um botão por janela mais Mosaico e Organizar", d.querySelectorAll(".os-dock-chip").length === 6, d.querySelectorAll(".os-dock-chip").length + " botões");
  clickIn("trilhas", 2); await sleep(20);
  check("Janelas: minimizar recolhe e marca aria-expanded=false", st("trilhas") === "min" && P("trilhas").classList.contains("os-pane-min") && P("trilhas").querySelector("[data-act=min]").getAttribute("aria-expanded") === "false", st("trilhas"));
  clickIn("trilhas", 2); await sleep(20);
  check("Janelas: clicar de novo expande", st("trilhas") === "open" && !P("trilhas").classList.contains("os-pane-min"), st("trilhas"));
  clickIn("mapa", 3); await sleep(20);
  check("Janelas: maximizar abre como modal (no body, com fundo escurecido)", st("mapa") === "max" && P("mapa").parentNode === d.body && !!d.querySelector(".os-pane-backdrop"), st("mapa"));
  d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); await sleep(20);
  check("Janelas: Esc restaura a janela maximizada para o lugar de origem", st("mapa") === "open" && P("mapa").parentNode.id === "os-panes" && !d.querySelector(".os-pane-backdrop"), st("mapa") + " / " + P("mapa").parentNode.id);
  clickIn("lista", 4); await sleep(20);
  const chipLista = [...d.querySelectorAll(".os-dock-chip")].find(c => /Todos os módulos/.test(c.textContent));
  check("Janelas: fechar esconde a janela e o botão da barra de tarefas mostra 'fechada'", st("lista") === "closed" && P("lista").hidden && chipLista.getAttribute("aria-pressed") === "false" && /fechada/.test(chipLista.getAttribute("aria-label")), st("lista"));
  chipLista.dispatchEvent(new w.MouseEvent("click", { bubbles: true })); await sleep(20);
  check("Janelas: o botão da barra de tarefas reabre a janela fechada", st("lista") === "open" && !P("lista").hidden, st("lista"));
  const shown = () => [...d.querySelectorAll("#menu-groups .menu-item")].filter(e => !e.hidden && e.style.display !== "none" && !e.classList.contains("hidden")).length;
  const n0 = shown(), fi = d.getElementById("menu-filter"); fi.value = "titul"; fi.dispatchEvent(new w.Event("input", { bubbles: true })); await sleep(40);
  check("Janelas: o filtro de módulos continua funcionando dentro da janela", shown() > 0 && shown() < n0, n0 + " → " + shown()); fi.value = ""; fi.dispatchEvent(new w.Event("input", { bubbles: true }));
  clickIn("mapa", 2); await sleep(250); w.renderHome(); await sleep(450);
  check("Janelas: o estado (mapa recolhido) é lembrado ao voltar ao menu", st("mapa") === "min", st("mapa"));
  d.querySelector(".os-dock-org").dispatchEvent(new w.MouseEvent("click", { bubbles: true })); await sleep(20);
  check("Janelas: Organizar restaura todas as janelas", w.OSDesk.panes().every(x => x.state === "open"), w.OSDesk.panes().map(x => x.state).join());
  w.OSDesk.setState("trilhas", "max"); w.renderTool(3); await sleep(60);
  check("Janelas: ao sair do menu, janelas e fundo maximizados são removidos", d.querySelectorAll(".os-pane, .os-pane-backdrop").length === 0, d.querySelectorAll(".os-pane").length + " janelas");
  w.renderHome(); await sleep(450);
  d.querySelector("#welcome-box button").dispatchEvent(new w.MouseEvent("click", { bubbles: true })); await sleep(60);
  check("Janelas: 'ENTENDI' remove a caixa e a janela de boas-vindas some junto", !P("welcome") && w.OSDesk.panes().length === 3 && d.querySelectorAll(".os-dock-chip").length === 5, w.OSDesk.panes().length + " janelas");
  // v18.6: mosaico, modo mover pelo teclado e barra de tarefas sempre acessível
  w.renderHome(); await sleep(450); w.OSDesk.organize();
  const nTile = w.OSDesk.tile(); await sleep(30);
  check("Janelas: Mosaico ladrilha as janelas abertas sem apagar a barra de tarefas", nTile >= 3 && w.OSDesk.panes().every(x => x.state === "float") && !!d.querySelector(".os-dock"), nTile + " janelas");
  w.OSDesk.organize(); await sleep(30);
  const mv = P("trilhas").querySelector("[data-act=move]"), key = (k, sh) => mv.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, shiftKey: !!sh, bubbles: true, cancelable: true }));
  key("Enter"); await sleep(20);
  check("Janelas: Enter no botão ✥ inicia o modo mover (aria-pressed) e destaca a janela", mv.getAttribute("aria-pressed") === "true" && st("trilhas") === "float", mv.getAttribute("aria-pressed") + " / " + st("trilhas"));
  const x0 = parseFloat(P("trilhas").style.left), w0 = parseFloat(P("trilhas").style.width);
  key("ArrowRight"); key("ArrowRight"); const x1 = parseFloat(P("trilhas").style.left); key("ArrowRight", true); const w1 = parseFloat(P("trilhas").style.width);
  check("Janelas: setas movem 20 px e Shift+setas redimensionam", x1 - x0 === 40 && w1 - w0 === 20, `dx=${x1 - x0} dw=${w1 - w0}`);
  check("Janelas: a mudança é anunciada para leitores de tela", /\d+, \d+ — \d+ por \d+/.test(d.querySelector(".os-dock-live").textContent), d.querySelector(".os-dock-live").textContent);
  key("Enter"); await sleep(20);
  check("Janelas: Enter conclui o modo mover", mv.getAttribute("aria-pressed") === "false", mv.getAttribute("aria-pressed"));
  w.OSDesk.organize();
  // v18.7: som (motor de áudio, preferências, terminal, laboratório). Sem placa de som no teste: a API precisa existir e nunca quebrar.
  const S = w.Sound;
  check("Som: o motor existe e todos os 27 sons têm nome", !!S && S.events().length === 27 && S.events().every(n => typeof n === "string"), S && S.events().length);
  check("Som: 5 paletas (uma por tema)", Object.keys(S.palettes()).sort().join() === "amber,blue,green,mono,paper", Object.keys(S.palettes()).join());
  check("Som: bips antigos são interpretados (erro, sucesso, sino, nota, batida)", S.classify(300, .08) === "error" && S.classify(1200, .08) === "success" && S.classify(900, .05) === "chime" && S.classify(600, .04) === "tick" && S.classify(250, .02) === "thud",
    [S.classify(300, .08), S.classify(1200, .08), S.classify(900, .05), S.classify(600, .04), S.classify(250, .02)].join());
  let threw = null; try { w.playBeep(800, .03); w.playBeep(); S.play("success"); S.play("naoexiste"); S.legacy(440, .05); S.cut(50); S.refresh(); } catch (e) { threw = e; }
  check("Som: playBeep e Sound.play nunca lançam erro (mesmo sem Web Audio)", !threw, threw && threw.message);
  w.toggleSound(); const sb = d.getElementById("sound-btn");
  check("Som: o botão AUDIO liga, sincroniza o rótulo e salva a preferência", /ON/.test(sb.textContent) && sb.getAttribute("aria-pressed") === "true" && w.loadPrefs().sound === true, sb.textContent);
  w.toggleSound();
  check("Som: o botão AUDIO desliga de volta", /OFF/.test(sb.textContent) && w.loadPrefs().sound === false, sb.textContent);
  S.set({ vol: .4, pal: "blue", amb: false });
  check("Som: volume, paleta e categorias são salvos nas preferências", w.loadPrefs().sndVol === .4 && w.loadPrefs().sndPal === "blue" && w.loadPrefs().sndAmb === false && S.get().vol === .4 && S.get().pal === "blue", JSON.stringify(S.get()));
  const sx = c => w.OS.exec(c).join("\n");
  sx("sound vol 55"); check("Som terminal: sound vol 55 ajusta o volume", S.get().vol === .55, S.get().vol);
  check("Som terminal: volume fora da faixa é recusado", /uso: sound vol/.test(sx("sound vol 300")) && S.get().vol === .55, sx("sound vol 300"));
  sx("sound pal madeira"); check("Som terminal: sound pal aceita o nome em português", S.get().pal === "paper", S.get().pal);
  check("Som terminal: sound pal inválida lista as opções", /paletas:/.test(sx("sound pal xyz")), sx("sound pal xyz"));
  check("Som terminal: sound list mostra os 27 sons", sx("sound list").split("\n").length === 27, sx("sound list").split("\n").length);
  check("Som terminal: sound test erro identifica o som pelo nome", /tocando: error/.test(sx("sound test erro")) && /desconhecido/.test(sx("sound test xyz")), sx("sound test erro"));
  check("Som terminal: sound sem argumentos mostra o estado", /volume: 55%/.test(sx("sound")) && /uso: sound/.test(sx("sound")), sx("sound").slice(0, 80));
  S.set({ vol: .7, pal: "auto", amb: true });
  w.SoundLab.open(); await sleep(40);
  const lab = d.getElementById("os-win-lab");
  check("Som laboratório: janela com papel de diálogo, volume e paleta rotulados", !!lab && lab.getAttribute("role") === "dialog" && !!lab.querySelector("input[type=range][aria-label]") && !!lab.querySelector("select[aria-label]"), lab && lab.getAttribute("role"));
  check("Som laboratório: um botão para cada um dos 27 sons", lab.querySelectorAll(".snd-grid button").length === 27, lab.querySelectorAll(".snd-grid button").length);
  check("Som laboratório: o osciloscópio é decorativo (sem rótulo para leitor de tela)", lab.querySelector("canvas").getAttribute("aria-hidden") === "true" && !!lab.querySelector("canvas").getAttribute("role"), "canvas");
  lab.querySelector(".snd-grid button").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); await sleep(30);
  check("Som laboratório: Esc fecha a janela", !d.getElementById("os-win-lab"), w.OS.windows().join());
  w.renderHome(); await sleep(450);
  check("Som menu: chips 'som' e 'laboratório' na faixa de selos, com estado acessível", !!d.getElementById("snd-toggle") && d.getElementById("snd-toggle").getAttribute("aria-pressed") === "false" && !!d.getElementById("snd-lab") && !!d.getElementById("snd-lab").getAttribute("aria-label"), "chips");
  d.getElementById("snd-toggle").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  check("Som menu: o chip liga o som e sincroniza com o botão do cabeçalho", d.getElementById("snd-toggle").getAttribute("aria-pressed") === "true" && /ON/.test(d.getElementById("sound-btn").textContent), d.getElementById("snd-toggle").getAttribute("aria-pressed"));
  w.toggleSound();
  // v18.8: motor de moléculas 3D (estilo, reações, comando mol). Sem canvas no teste: a API e os controles precisam funcionar.
  w.renderHome(); await sleep(500);
  const ME = w.MolEngine, ms = d.getElementById("mol-style"), mr = d.getElementById("mol-react");
  check("Moléculas: chips de estilo e de reações no menu, com estado acessível", !!ms && !!mr && !!ms.getAttribute("aria-label") && ms.getAttribute("aria-pressed") === "true" && mr.getAttribute("aria-pressed") === "true", ms && ms.textContent);
  check("Moléculas: o estilo padrão é 3D", ME.style() === "3d" && /3D/.test(ms.textContent), ME.style());
  ms.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  check("Moléculas: o chip troca para 2D, salva a preferência e atualiza o rótulo", ME.style() === "2d" && w.loadPrefs().molStyle === "2d" && /2D/.test(ms.textContent) && ms.getAttribute("aria-pressed") === "false", ME.style() + " " + ms.textContent);
  ms.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  check("Moléculas: o chip volta para 3D", ME.style() === "3d" && w.loadPrefs().molStyle === "3d", ME.style());
  mr.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  check("Moléculas: o chip desliga as reações (preferência salva) e liga de novo", ME.reactOn() === false && w.loadPrefs().molReact === false && (mr.dispatchEvent(new w.MouseEvent("click", { bubbles: true })), ME.reactOn() === true && w.loadPrefs().molReact === true), String(ME.reactOn()));
  const mx = c => w.OS.exec(c).join("\n");
  check("Moléculas terminal: o comando mol existe e mostra o estado", w.OS.commands().includes("mol") && /39 moléculas, 7 reações/.test(mx("mol")), mx("mol").slice(0, 100));
  check("Moléculas terminal: mol style 2d / 3d e validação", /estilo: 2d/.test(mx("mol style 2d")) && ME.style() === "2d" && /estilo: 3d/.test(mx("mol style 3d")) && /uso: mol style/.test(mx("mol style xyz")), mx("mol style xyz"));
  check("Moléculas terminal: mol react off/on", /desligadas/.test(mx("mol react off")) && ME.reactOn() === false && /ligadas/.test(mx("mol react on")) && ME.reactOn() === true, "reações");
  check("Moléculas terminal: mol list mostra as 39 moléculas", mx("mol list").split("\n").length === 39 && /Cafeína/.test(mx("mol list")), mx("mol list").split("\n").length);
  check("Moléculas terminal: sem a animação ativa, spawn e react explicam em vez de falhar", /volte ao menu/.test(mx("mol spawn cafeina")) && /só acontecem no menu/.test(mx("mol react")), mx("mol react"));
  check("Moléculas: API de reações lista id, equação com seta e ΔH negativo (exotérmicas)", ME.reactions().length === 7 && ME.reactions().every(r => /→/.test(r.eq) && r.dh < 0), ME.reactions().map(r => r.id + ":" + r.dh).join());
  console.log(`\n${ok} passaram, ${bad} falharam`); process.exit(bad ? 1 : 0);
})();

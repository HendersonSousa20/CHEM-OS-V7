/* Lançador do menu inicial: relógio, aplicativos com ícone e recentes, como a tela inicial de um sistema. */
(function () {
  "use strict";
  const APPS = [["Calcular", [["balance", "Balancear", 1], ["mass", "Massa molar", 3], ["scale", "Estequiometria", 8], ["molecule", "Moléculas", 21]]],
    ["Estudar e dar aula", [["book", "Guia", 24], ["repeat", "Revisão", 49], ["pencil", "Atividade", 0], ["flask", "Laboratório", 23]]]];
  const tile = (icon, name, m) => `<button class="os-app" data-app="${m}"><span class="os-ico" aria-hidden="true">${window.ChemIcons.svg(icon)}</span><span class="os-name">${escapeHTML(name)}</span></button>`;
  const grid = (title, tiles) => `<div class="font-bold text-sm mb-1">${title}</div><div class="os-grid">${tiles}</div>`;

  function recents() {
    try {
      const seen = new Set();
      const list = JSON.parse(localStorage.getItem("chemos-history")).filter(h => Number(h.m) && !seen.has(h.m) && seen.add(h.m)).slice(0, 4);
      return list.length ? grid("Recentes", list.map(h => tile(window.ChemIcons.forName(String(h.title)), String(h.title).replace(/^\d+\.\s*(\[\w+\]\s*)?/, "").toLowerCase(), Number(h.m))).join("")) : "";
    } catch (e) { return ""; }
  }

  function tick() {
    const el = document.getElementById("os-clock");
    if (!el) return;
    const now = new Date();
    el.textContent = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + " · " + now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  }

  window.launcherHTML = function () {
    setTimeout(tick, 0);
    return `<div id="os-clock" class="text-sm mb-2"></div>` + recents() + APPS.map(([title, list]) => grid(title, list.map(a => tile(...a)).join(""))).join("");
  };
  setInterval(tick, 15000);

  // Guarda o convite de instalação para o botão em Ajustes.
  window.addEventListener("beforeinstallprompt", ev => { ev.preventDefault(); window.__installPrompt = ev; });

  document.addEventListener("click", function (ev) {
    const app = ev.target.closest && ev.target.closest(".os-app");
    if (!app) return;
    const m = Number(app.dataset.app), screen = document.getElementById("screen-content");
    if (m) window.renderTool(m); else window.openActivityEditor();
    screen.classList.remove("os-open");
    void screen.offsetWidth; // reinicia a animação de abertura
    screen.classList.add("os-open");
    screen.addEventListener("animationend", () => screen.classList.remove("os-open"), { once: true });
  });
})();

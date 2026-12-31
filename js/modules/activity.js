/* Modo Atividade: o professor gera um link, o aluno responde e devolve um código. Sem servidor.
   A nota é recalculada no aparelho do professor; o código do aluno só leva as respostas. */
(function () {
  "use strict";
  const KEY = "chemos-activity", MAX = 40;
  const $ = id => document.getElementById(id);
  const enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const dec = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/")))));
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
  const button = (text, fn) => { const b = el("button", text, "dos-btn mr-1 mb-1"); b.onclick = fn; b.style.margin = "0 .5rem .5rem 0"; b.style.minHeight = "2.75rem"; return b; };
  const field = (parent, label, tag) => { const l = el("label", label, "block mb-2"), i = el(tag || "input", "", "dos-input w-full p-1"); l.append(i); parent.append(l); return i; };
  const bank = key => [...(GC_QUIZZES[key] || []), ...((GC_EXTRA[key] || {}).q || [])];

  // Item de atividade: "topico#n" (pergunta do guia) ou [enunciado, [alternativas], correta] (do professor).
  function resolve(item) {
    if (Array.isArray(item)) return { text: String(item[0]), options: item[1].map(String), correct: item[2], own: true };
    const [key, n] = String(item).split("#"), q = bank(key)[n];
    return q ? { text: q.q, options: q.options, correct: q.correct } : null;
  }
  // Conteúdo do guia é do próprio app (pode ter <sub>); texto do professor nunca vira HTML.
  const rich = (node, q, value) => { if (q.own) node.textContent = value; else node.innerHTML = value; return node; };
  const mark = qs => { let h = 0; for (const c of JSON.stringify(qs.map(q => [q.text, q.options, q.correct]))) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };
  const draft = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.q)) return d; } catch (e) { /* sem rascunho */ } return { t: "", q: [] }; };
  const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* armazenamento bloqueado */ } };

  function page(title) {
    const s = $("screen-content"); s.innerHTML = "";
    s.append(el("div", title, "text-xl font-bold border-b border-current pb-1 mb-3"));
    return s;
  }

  // QR do link, para o professor projetar. Links longos não cabem ou ficam ilegíveis na tela.
  function showQr(box, link) {
    box.textContent = "Gerando QR code…";
    window.loadQr().then(qrcode => {
      const qr = qrcode(0, "M"); qr.addData(link); qr.make(); // lança erro se o link não couber
      box.innerHTML = `<div id="atv-qr" role="img" aria-label="QR code do link da atividade" style="background:#fff;max-width:22rem;margin:.5rem 0">${qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true })}</div>`;
      if (link.length > 800) box.append(el("p", "Este QR é denso: projete grande ou, se os celulares não lerem, envie o link."));
    }).catch(() => { box.textContent = "Não foi possível gerar o QR code (o link pode ser longo demais). Envie o link."; });
  }

  function teacher() {
    const s = page("MODO ATIVIDADE — PROFESSOR"), d = draft();
    s.append(button("← VOLTAR À REVISÃO", () => window.renderTool(49)));
    const title = field(s, "Título da atividade"); title.value = d.t; title.oninput = () => { d.t = title.value; save(d); };
    const topic = field(s, "Perguntas do guia: escolha um tópico", "select");
    topic.append(new Option("—", ""), ...GC_TOPICS.map(t => new Option(t.title, t.key)));
    const list = el("div"), chosen = el("div", "", "dos-border p-2 mb-3"); s.append(list);
    const refresh = () => {
      chosen.innerHTML = ""; chosen.append(el("div", `Na atividade: ${d.q.length} de ${MAX} pergunta(s)`, "font-bold"));
      d.q.forEach((item, i) => {
        const q = resolve(item); if (!q) return;
        const row = el("div", "", "flex gap-2 justify-between mb-1");
        row.append(rich(el("span"), q, `${i + 1}. ${q.text}`), button("remover", () => { d.q.splice(i, 1); save(d); refresh(); topic.onchange(); }));
        chosen.append(row);
      });
    };
    topic.onchange = () => {
      list.innerHTML = "";
      if (topic.value) bank(topic.value).forEach((q, n) => {
        const id = `${topic.value}#${n}`, l = el("label", "", "flex gap-2 mb-1"), box = el("input"), t = el("span");
        box.type = "checkbox"; box.checked = d.q.includes(id); t.innerHTML = q.q;
        box.onchange = () => {
          if (box.checked && d.q.length >= MAX) box.checked = false;
          d.q = d.q.filter(x => x !== id); if (box.checked) d.q.push(id); save(d); refresh();
        };
        l.append(box, t); list.append(l);
      });
    };
    const own = el("details", "", "mb-3"); own.append(el("summary", "Escrever uma pergunta própria"));
    const text = field(own, "Enunciado", "textarea"), opts = [1, 2, 3, 4].map(i => field(own, `Alternativa ${i}${i > 2 ? " (opcional)" : ""}`));
    const right = field(own, "Alternativa correta", "select"); [1, 2, 3, 4].forEach((n, i) => right.append(new Option(n, i)));
    const warn = el("div"); warn.setAttribute("aria-live", "polite");
    own.append(button("ADICIONAR", () => {
      const filled = opts.map((o, i) => ({ v: o.value.trim(), i })).filter(o => o.v), c = filled.findIndex(o => o.i === Number(right.value));
      if (!text.value.trim() || filled.length < 2 || c < 0 || d.q.length >= MAX) { warn.textContent = "Preencha o enunciado, ao menos duas alternativas e marque uma preenchida como correta."; return; }
      d.q.push([text.value.trim(), filled.map(o => o.v), c]); save(d); refresh();
      [text, ...opts].forEach(x => { x.value = ""; }); warn.textContent = "Pergunta adicionada.";
    }), warn);
    s.append(own, chosen);
    const out = el("div");
    s.append(button("GERAR LINK", () => {
      out.innerHTML = "";
      if (!d.q.length) { out.textContent = "Escolha ao menos uma pergunta."; return; }
      const link = field(out, "Envie este link aos alunos", "textarea"); link.readOnly = true;
      link.value = location.href.split("#")[0] + "#atv=" + enc({ t: d.t || "Atividade", q: d.q });
      out.append(button("COPIAR", () => { link.select(); if (navigator.clipboard) navigator.clipboard.writeText(link.value).catch(() => {}); else document.execCommand("copy"); }));
      const qrBox = el("div"); qrBox.setAttribute("aria-live", "polite"); out.append(qrBox); showQr(qrBox, link.value);
    }), button("VER RESULTADOS", () => results(d)), button("LIMPAR", () => { if (confirm("Apagar as perguntas escolhidas?")) { save({ t: "", q: [] }); teacher(); } }), out);
    refresh();
  }

  function results(d) {
    const s = page("RESULTADOS DA TURMA"), qs = d.q.map(resolve).filter(Boolean);
    const codes = field(s, "Cole os códigos dos alunos, um por linha", "textarea"); codes.rows = 6;
    const out = el("div", "", "overflow-x-auto");
    s.append(button("CORRIGIR", () => {
      const students = new Map(); let bad = 0;
      codes.value.split(/\s+/).filter(Boolean).forEach(code => {
        try {
          const r = dec(code);
          if (r.m !== mark(qs) || !Array.isArray(r.r) || r.r.length !== qs.length) throw new Error("outra atividade");
          const name = String(r.n).slice(0, 60); students.set(name.toLowerCase(), { name, hits: qs.map((q, i) => r.r[i] === q.correct) });
        } catch (e) { bad++; }
      });
      out.innerHTML = "";
      if (bad) out.append(el("p", `${bad} código(s) inválido(s) ou de outra atividade foram ignorados.`));
      if (!students.size) return;
      const rows = [...students.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), table = el("table", "", "mb-2");
      rows.forEach(r => { const tr = el("tr"), n = r.hits.filter(Boolean).length; tr.append(el("td", r.name, "pr-3"), el("td", `${n}/${qs.length}`, "pr-3 font-bold"), el("td", r.hits.map(h => h ? "✔" : "✘").join(" "))); table.append(tr); });
      const rate = qs.map((q, i) => ({ i, p: Math.round(100 * rows.filter(r => r.hits[i]).length / rows.length) })).sort((a, b) => a.p - b.p);
      out.append(table, el("div", "Questões com menos acertos:", "font-bold"), ...rate.slice(0, 3).map(x => el("div", `Questão ${x.i + 1}: ${x.p} % de acerto`)));
      // Célula que começa com = + - @ viraria fórmula na planilha.
      const cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      out.append(button("BAIXAR CSV", () => {
        const csv = [["Aluno", "Acertos", ...qs.map((q, i) => "Q" + (i + 1))], ...rows.map(r => [r.name, r.hits.filter(Boolean).length, ...r.hits.map(Number)])].map(l => l.map(cell).join(";")).join("\r\n");
        const a = el("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" })); a.download = "resultados.csv"; a.click(); URL.revokeObjectURL(a.href);
      }));
    }), button("VOLTAR", teacher), out);
  }

  function student(data) {
    const s = page("ATIVIDADE"), qs = data.q.map(resolve);
    s.append(el("h2", String(data.t).slice(0, 120), "font-bold mb-2"));
    const name = field(s, "Seu nome"); name.maxLength = 60;
    const answers = qs.map(() => -1);
    const cards = qs.map((q, i) => {
      const card = el("fieldset", "", "dos-border p-3 mb-2"); const legend = rich(el("legend", "", "font-bold"), q, `${i + 1}. ${q.text}`); legend.style.cssText = "float:left;width:100%;margin-bottom:.5rem"; card.append(legend);
      q.options.map((v, k) => ({ v, k })).sort(() => Math.random() - 0.5).forEach(o => {
        const l = el("label", "", "flex gap-2 mb-1"), radio = el("input"); radio.type = "radio"; radio.name = "atv" + i; radio.onchange = () => { answers[i] = o.k; };
        l.style.cssText = "clear:both;display:flex;gap:.75rem;align-items:center;min-height:2.75rem"; radio.style.cssText = "width:1.25rem;height:1.25rem;flex:none";
        l.append(radio, rich(el("span"), q, o.v)); card.append(l);
      });
      s.append(card); return card;
    });
    const out = el("div"); out.setAttribute("aria-live", "polite");
    const send = button("ENTREGAR", () => {
      const missing = answers.filter(a => a < 0).length;
      if (!name.value.trim() || missing) { out.textContent = !name.value.trim() ? "Escreva seu nome." : `Faltam ${missing} pergunta(s).`; return; }
      send.disabled = name.disabled = true; cards.forEach(c => { c.disabled = true; });
      qs.forEach((q, i) => cards[i].append(rich(el("div", "", "font-bold"), q, (answers[i] === q.correct ? "✔ Correto" : "✘ Resposta certa: " + q.options[q.correct]))));
      out.innerHTML = ""; out.append(el("div", `Você acertou ${answers.filter((a, i) => a === qs[i].correct).length} de ${qs.length}.`, "font-bold mb-2"));
      const code = field(out, "Copie este código e envie ao professor", "textarea"); code.readOnly = true;
      code.value = enc({ m: mark(qs), n: name.value.trim(), r: answers });
    });
    s.append(send, out);
  }

  const failed = msg => { page("ATIVIDADE").append(el("p", msg)); };
  window.openActivityEditor = () => window.loadGuide().then(() => { history.pushState(null, "", "#atividade"); window.__offRoute = true; teacher(); }).catch(() => failed("Não foi possível carregar o guia. Verifique a conexão."));
  function fromLink(hash) {
    const m = String(hash).match(/^#atv=([\w-]+)$/); if (!m) return;
    window.loadGuide().then(() => {
      const data = dec(m[1]);
      if (!Array.isArray(data.q) || !data.q.length || data.q.length > MAX || !data.q.every(i => { const q = resolve(i); return q && q.options[q.correct] !== undefined; })) throw new Error("atividade inválida");
      student(data);
      history.replaceState(null, "", m[0]); // recarregar a página mantém a atividade
    }).catch(() => failed("Este link de atividade está incompleto ou é de outra versão. Peça um novo ao professor."));
  }
  // O boot apaga o hash ao desenhar o menu; ux-extras2.js guarda o original em __bootHash.
  document.addEventListener("chemos:ready", () => fromLink(window.__bootHash || location.hash));
  window.addEventListener("hashchange", () => fromLink(location.hash));
})();

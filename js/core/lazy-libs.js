/* Bibliotecas pesadas carregadas sob demanda (a partir de vendor/, hospedadas junto do app; funcionam offline). */
(function () {
  "use strict";
  var pending = {};
  function loadScript(src) {
    if (!pending[src]) pending[src] = new Promise(function (resolve, reject) {
      var s = document.createElement("script"); s.src = src; s.async = false; // mantém a ordem de execução
      s.onload = function () { resolve(); };
      s.onerror = function () { delete pending[src]; s.remove(); reject(new Error("Falha ao carregar " + src)); };
      document.head.appendChild(s);
    });
    return pending[src];
  }
  window.loadFsrs = function () { return window.FSRS ? Promise.resolve(window.FSRS) : loadScript("vendor/ts-fsrs.umd.js").then(function () { return window.FSRS; }); };
  var ocl;
  window.loadOpenChemLib = function () {
    return ocl || (ocl = import(new URL("vendor/openchemlib.js", document.baseURI).href).catch(function (e) { ocl = null; throw e; }));
  };
  var guide;
  // Guia de estudos: a lista de arquivos está no index.html (script[data-lazy]); no build vira um só.
  window.loadGuide = function () {
    return guide || (guide = Promise.all(Array.prototype.map.call(document.querySelectorAll("script[data-lazy]"), function (s) { return loadScript(s.getAttribute("data-lazy")); }))
      .then(function () { window.GUIDE_READY = true; }, function (e) { guide = null; throw e; }));
  };
  window.loadQr = function () { return window.qrcode ? Promise.resolve(window.qrcode) : loadScript("vendor/qrcode.js").then(function () { return window.qrcode; }); };
  window.loadJsPdf = function () { return window.jspdf && window.jspdf.jsPDF ? Promise.resolve(window.jspdf) : loadScript("vendor/jspdf.umd.min.js").then(function () { return window.jspdf; }); };
})();

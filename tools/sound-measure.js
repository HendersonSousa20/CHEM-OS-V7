/* Mede todos os sons do CHEM.OS sem ouvir: renderiza cada evento em cada paleta com OfflineAudioContext.
   Como usar: abra o site, cole este arquivo no console do navegador (F12) e rode. Mostra uma tabela com
   pico (dBFS), volume médio (RMS), duração audível e a cauda final (deve ser silêncio). */
(async function () {
  const names = Sound.events(), pals = Object.keys(Sound.palettes()), sr = 44100, rows = [];
  const args = { tick: { freq: 600 }, chime: { freq: 900 }, molForm: { n: 6, ords: [0, .2, .4, .6, .8, 1], form: 1.6, pan: .3, depth: 1 }, molPing: { pan: -.4, depth: 1 } };
  for (const pal of pals) for (const n of names) {
    const secs = n === "boot" ? 4.2 : n === "shutdown" ? 2.2 : 2.6, oc = new OfflineAudioContext(2, Math.ceil(sr * secs), sr), e = Sound.make(oc, { force: true, pal, vol: .7 });
    e.play(n, Object.assign({ t: .02, force: true }, args[n] || {}));
    const b = await oc.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1); let pk = 0, ss = 0, nan = 0, last = 0, i;
    for (i = 0; i < L.length; i++) { if (!isFinite(L[i]) || !isFinite(R[i])) { nan++; continue; } pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); ss += (L[i] * L[i] + R[i] * R[i]) / 2; if (Math.abs(L[i]) > .003 || Math.abs(R[i]) > .003) last = i; }
    const n50 = Math.floor(sr * .05); let ts = 0; for (i = L.length - n50; i < L.length; i++) ts += (L[i] * L[i] + R[i] * R[i]) / 2;
    rows.push({ paleta: pal, som: n, "pico dBFS": +(20 * Math.log10(pk || 1e-9)).toFixed(1), "RMS dB": +(10 * Math.log10(ss / L.length || 1e-12)).toFixed(1), "duração s": +(last / sr).toFixed(2), "cauda dB": +(10 * Math.log10(ts / n50 || 1e-12)).toFixed(0), NaN: nan });
  }
  console.table(rows);
  const worst = Math.max(...rows.map(r => r["pico dBFS"]));
  console.log(`pico mais alto: ${worst} dBFS (limite do limitador: -4; nunca deve passar de 0) · NaN: ${rows.reduce((a, r) => a + r.NaN, 0)}`);
})();

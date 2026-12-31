# Bibliotecas de terceiros

Hospedadas junto do app (sem CDN): funcionam offline e não dependem de servidores externos.
Atualize com `npm run vendor` depois de mudar a versão no package.json.

| Arquivo | Biblioteca | Versão | Licença | Uso |
|---|---|---|---|---|
| ts-fsrs.umd.js | [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | 5.4.2 | MIT | Revisão espaçada (módulo 49) |
| openchemlib.js | [OpenChemLib JS](https://github.com/cheminfo/openchemlib-js) | 9.26.0 | BSD-3-Clause | Laboratório de moléculas (módulo 21) |
| qrcode.js | [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | 1.5.2 | MIT | QR code da atividade (módulo 49) |
| jspdf.umd.min.js | [jsPDF](https://github.com/parallax/jsPDF) | 4.2.1 | MIT | Exportar o relatório do laboratório virtual em PDF (carregado sob demanda por `js/core/lazy-libs.js`) |

# Som do CHEM.OS

Todo o áudio é **sintetizado em tempo real** com Web Audio (nenhum arquivo de áudio: continua offline e leve).
O som vem **desligado** por padrão; liga-se pelo botão `AUDIO` do cabeçalho, pelo chip **som** do menu, pelo
Laboratório de som ou pelo comando `sound on`. A escolha é lembrada.

## Como é construído (`js/core/sound-engine.js`)

- **Paletas por tema** — verde = *Terminal* (onda quadrada), âmbar = *Analógico* (serra com desafinação), azul = *Holograma*
  (sinos FM, muita reverberação), mono = *Mecânico* (triângulo, seco), papel = *Madeira* (seno com harmônicos de marimba).
  No modo automático a paleta segue o tema.
- **Escala musical** — toda nota é quantizada para uma escala (pentatônica menor/maior ou lídia). Sons que se sobrepõem
  nunca ficam dissonantes.
- **Reverb de convolução** gerado por código (ruído com cauda exponencial que escurece) e **envio por voz**: sons "ao fundo"
  ficam mais úmidos.
- **Compressor + limitador** no fim da cadeia: o pico fica abaixo de 0 dBFS mesmo com 60 sons ao mesmo tempo a 100% de volume.
- **Ambiente generativo** no menu: pad de acordes (progressões I–vi–IV–V ou i–VI–III–VII conforme a paleta) + brilhos
  aleatórios. Para ao abrir um módulo, com a aba oculta ou com a opção desligada.
- **Moléculas tocam** — cada molécula que se forma dispara um arpejo (um átomo = uma nota, na ordem em que aparecem) e
  um sino ao ficar pronta; o pan estéreo acompanha a posição na tela e o plano de fundo soa mais distante.
- **Bips antigos** — os 28 `playBeep(freq, duração)` dos módulos são interpretados: grave e longo = erro, agudo e longo =
  sucesso, agudo = sino, o resto = nota da escala.

## O que é controlável

Volume, paleta (automática ou fixa) e liga/desliga de **Ambiente, Moléculas, Digitação e Cliques**, no
**Laboratório de som** (menu, botão direito, Ctrl+K ou `sound lab`). Terminal: `sound`, `sound on|off`, `sound vol 60`,
`sound pal azul`, `sound test sucesso`, `sound list`.

## Como medir sem ouvir

`tools/sound-measure.js`: cole no console do navegador. Renderiza os 26 sons das 5 paletas (130 renders) com
`OfflineAudioContext` e mostra pico, RMS, duração e cauda. Valores de referência desta versão (volume 70%):
efeitos de janela/navegação entre −6 e −10 dBFS, teclas e cliques entre −20 e −30 dBFS, ambiente em torno de −32 dB RMS,
pico global −3,3 dBFS, sem NaN, sem DC e com cauda silenciosa.

## Acessibilidade

- Som desligado por padrão e nunca necessário para usar o app (toda informação continua visual).
- Controles do laboratório são elementos nativos, rotulados; o osciloscópio é decorativo (`aria-hidden`).
- O navegador só libera áudio após um gesto do usuário: o motor destrava no primeiro toque/tecla.

# Motor de moléculas do menu

Fundo vivo da tela inicial (`js/core/mol-engine.js`, canvas 2D, sem dependências). Controles no menu: chips **moléculas**,
**estilo** (3D/2D) e **reações**; terminal: `mol` (veja abaixo).

## Biblioteca (`js/data/molecule-lib.js`, gerada)

39 moléculas, de H₂ à cafeína e ao ibuprofeno, com **geometria 3D real** (RDKit: ETKDG + MMFF, o confôrmero de menor
energia; moléculas triatômicas ou menores usam a geometria experimental). Para regenerar ou acrescentar uma molécula:

```
pip install rdkit
# edite a lista SPEC em tools/gen-molecules.py (id, nome, SMILES, fórmula, tudo-explícito?, peso)
python3 tools/gen-molecules.py
```

O gerador confere que a contagem de átomos bate com a fórmula. As **massas não são gravadas**: o motor usa o mesmo
`parseFormula` do módulo Massa molar. Os testes (`tests/audit.js`) conferem fórmula, valências, conectividade e
comprimentos de ligação (3D em Å e 2D) de cada molécula.

## Estilos

- **3D bola-e-vareta:** perspectiva, esferas sombreadas (sprites na cor do tema), raios por elemento, ligações simples,
  duplas e triplas, algoritmo do pintor para a profundidade, letra do elemento nos átomos maiores.
- **2D esquemático:** fórmula estrutural esquelética (carbonos implícitos, rótulos como OH/NH₂, ligação dupla de anel pelo lado de dentro).

## Reações encenadas

Sete reações reais (formação da água, combustão do metano e do etanol, síntese da amônia, oxidação do CO, hidrogenação do
eteno, decomposição da água oxigenada). Cada cena: reagentes se formam → aproximam-se → colidem (clarão, anel de choque,
centelhas, som) → os **mesmos átomos** viajam até os produtos (casamento guloso por elemento e proximidade) → produtos se
afastam. A equação e o **ΔH** (calculado a partir das entalpias de formação em fase gasosa, kJ/mol) aparecem no alto.
**Clicar** numa molécula da cena abre o **Balanceador** com a equação (sem coeficientes, ele os descobre).
Acontecem a cada ~26–40 s, só em telas ≥ 760 px de largura, e nunca com "reduzir movimento".

## Física e interação

Movimento browniano, colisões elásticas entre moléculas do mesmo plano (massa ∝ número de átomos), arrastar e lançar com o
mouse (no toque, o gesto continua sendo rolar), cursor que afasta, paralaxe com a rolagem, vibração térmica dos átomos.
Clicar numa molécula (sem arrastar) abre a Massa molar com a fórmula.

## Terminal

`mol` · `mol style 3d|2d` · `mol react [id]` (força uma reação agora) · `mol react on|off` · `mol spawn <nome>` · `mol list`

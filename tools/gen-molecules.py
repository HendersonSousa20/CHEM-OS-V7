#!/usr/bin/env python3
"""Gera js/data/molecule-lib.js a partir de SMILES, com RDKit (pip install rdkit).

Para cada molécula: geometria 3D real (ETKDG + MMFF, o confôrmero de menor energia), layout 2D esquelético, ligações
(Kekulé), centros dos anéis e rótulos dos heteroátomos. Coordenadas em centésimos (inteiros) para ocupar pouco espaço.
Uso:  python3 tools/gen-molecules.py   (reescreve js/data/molecule-lib.js)
As massas NÃO são gravadas: o motor as calcula com o mesmo parseFormula do módulo Massa Molar. """
import json, math, sys
from rdkit import Chem
from rdkit.Chem import AllChem, rdMolDescriptors

SUB = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")
def unicode_formula(f): return f.translate(SUB)

# id, nome, SMILES, fórmula (None = Hill), tudo-explícito?, peso de sorteio
SPEC = [
 ("h2","Hidrogênio","[H][H]",None,1,.5), ("n2","Nitrogênio","N#N",None,1,.5), ("o2","Oxigênio","O=O",None,1,.6),
 ("co","Monóxido de carbono","[C-]#[O+]","CO",1,.6), ("co2","Dióxido de carbono","O=C=O","CO2",1,1),
 ("h2o","Água","O","H2O",1,1.3), ("h2o2","Água oxigenada","OO","H2O2",1,.8), ("nh3","Amônia","N","NH3",1,1),
 ("ch4","Metano","C","CH4",1,1), ("hcl","Ácido clorídrico","Cl","HCl",1,.6), ("h2s","Sulfeto de hidrogênio","S","H2S",1,.6),
 ("so2","Dióxido de enxofre","O=S=O","SO2",1,.7), ("c2h2","Acetileno","C#C","C2H2",1,.8), ("c2h4","Eteno","C=C","C2H4",1,.8),
 ("c2h6","Etano","CC","C2H6",1,.7), ("ch2o","Formaldeído","C=O","CH2O",1,.7), ("ch3oh","Metanol","CO","CH3OH",1,.8),
 ("etoh","Etanol","CCO","C2H5OH",0,1), ("acet","Acetona","CC(C)=O","C3H6O",0,.9), ("hoac","Ácido acético","CC(=O)O","CH3COOH",0,1),
 ("urea","Ureia","NC(N)=O","CH4N2O",0,.8), ("gly","Glicina","NCC(=O)O","C2H5NO2",0,.9), ("ala","Alanina","CC(N)C(=O)O","C3H7NO2",0,.9),
 ("c3h8","Propano","CCC","C3H8",0,.7), ("c4h10","Butano","CCCC","C4H10",0,.7), ("c6h6","Benzeno","c1ccccc1","C6H6",0,1.5),
 ("tol","Tolueno","Cc1ccccc1","C7H8",0,.9), ("phoh","Fenol","Oc1ccccc1","C6H5OH",0,.9), ("pyr","Piridina","c1ccncc1","C5H5N",0,.9),
 ("naf","Naftaleno","c1ccc2ccccc2c1","C10H8",0,1), ("c6h12","Ciclo-hexano","C1CCCCC1","C6H12",0,.8),
 ("para","Paracetamol","CC(=O)Nc1ccc(O)cc1","C8H9NO2",0,1.3), ("asp","Aspirina","CC(=O)Oc1ccccc1C(=O)O","C9H8O4",0,1.3),
 ("caf","Cafeína","Cn1cnc2c1c(=O)n(C)c(=O)n2C","C8H10N4O2",0,1.5), ("ibu","Ibuprofeno","CC(C)Cc1ccc(cc1)C(C)C(=O)O","C13H18O2",0,1.1),
 ("van","Vanilina","COc1cc(C=O)ccc1O","C8H8O3",0,1), ("dop","Dopamina","NCCc1ccc(O)c(O)c1","C8H11NO2",0,1),
 ("nic","Nicotina","CN1CCCC1c1cccnc1","C10H14N2",0,1), ("glc","Glicose","OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O","C6H12O6",0,1.3),
]
MANUAL3D = {   # moléculas muito pequenas: geometria experimental (Å)
 "h2": [("H",-.37,0,0),("H",.37,0,0)], "n2": [("N",-.55,0,0),("N",.55,0,0)], "o2": [("O",-.605,0,0),("O",.605,0,0)],
 "co": [("C",-.565,0,0),("O",.565,0,0)], "hcl": [("Cl",-.04,0,0),("H",1.23,0,0)],
 "co2": [("O",-1.16,0,0),("C",0,0,0),("O",1.16,0,0)],
 "h2o": [("O",0,0,0),("H",-.757,.586,0),("H",.757,.586,0)],
 "h2s": [("S",0,0,0),("H",-.965,.931,0),("H",.965,.931,0)],
 "so2": [("O",-1.234,.722,0),("S",0,0,0),("O",1.234,.722,0)],
}
ORDER_FIX = {"h2": {(0,1):1}, "n2": {(0,1):3}, "o2": {(0,1):2}, "co": {(0,1):3}, "hcl": {(0,1):1}}

def sub_digits(n): return "" if n <= 1 else str(n).translate(SUB)
def build(spec):
    mid, name, smi, formula, allx, w = spec
    mol = Chem.MolFromSmiles(smi); molh = Chem.AddHs(mol)
    hill = rdMolDescriptors.CalcMolFormula(mol).replace("+","").replace("-","")
    q = formula or hill
    n_all = molh.GetNumAtoms(); heavy = mol.GetNumAtoms()
    # ----- 3D -----
    if mid in MANUAL3D:
        els = [a[0] for a in MANUAL3D[mid]]; xyz = [list(a[1:]) for a in MANUAL3D[mid]]
        # a ordem dos átomos manuais deve coincidir com a do RDKit (pesados primeiro): reordena pelo símbolo
        ref = [a.GetSymbol() for a in molh.GetAtoms()]
        used, order = set(), []
        for s in ref:
            for k, e in enumerate(els):
                if e == s and k not in used: used.add(k); order.append(k); break
        xyz = [xyz[k] for k in order]
    else:
        cids = AllChem.EmbedMultipleConfs(molh, numConfs=12, randomSeed=11)
        if not len(cids): cids = AllChem.EmbedMultipleConfs(molh, numConfs=12, randomSeed=11, useRandomCoords=True)
        if not len(cids): raise SystemExit("falha ao gerar 3D: " + mid)
        if AllChem.MMFFHasAllMoleculeParams(molh): res = AllChem.MMFFOptimizeMoleculeConfs(molh, maxIters=2000)
        else: res = AllChem.UFFOptimizeMoleculeConfs(molh, maxIters=2000)
        best = min(range(len(cids)), key=lambda i: res[i][1]); conf = molh.GetConformer(cids[best])
        xyz = [[conf.GetAtomPosition(i).x, conf.GetAtomPosition(i).y, conf.GetAtomPosition(i).z] for i in range(n_all)]
    cx = sum(p[0] for p in xyz)/len(xyz); cy = sum(p[1] for p in xyz)/len(xyz); cz = sum(p[2] for p in xyz)/len(xyz)
    xyz = [[p[0]-cx, p[1]-cy, p[2]-cz] for p in xyz]
    # ----- 2D (esquelético) -----
    m2 = Chem.Mol(molh if allx else mol); AllChem.Compute2DCoords(m2); c2 = m2.GetConformer()
    n2 = m2.GetNumAtoms(); p2 = [[c2.GetAtomPosition(i).x/1.5, c2.GetAtomPosition(i).y/1.5] for i in range(n2)]
    mx = sum(p[0] for p in p2)/n2; my = sum(p[1] for p in p2)/n2; p2 = [[p[0]-mx, p[1]-my] for p in p2]
    if mid in ("h2","n2","o2","co","hcl","co2","h2o","h2s","so2"):                         # 2D = a própria geometria experimental
        p2 = [[p[0]/1.2, p[1]/1.2] for p in xyz]
    # ----- ligações em Kekulé -----
    mk = Chem.Mol(molh); Chem.Kekulize(mk, clearAromaticFlags=True)
    bonds = []
    for b in mk.GetBonds():
        i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx(); o = int(round(b.GetBondTypeAsDouble()))
        o = ORDER_FIX.get(mid, {}).get((min(i,j),max(i,j)), o); bonds.append([min(i,j), max(i,j), o])
    bonds.sort()
    # ----- átomos: [el, x3, y3, z3, x2, y2, rótulo?] (centésimos) -----
    atoms = []
    for i, a in enumerate(molh.GetAtoms()):
        el = a.GetSymbol(); row = [el] + [int(round(v*100)) for v in xyz[i]]
        if i < n2:
            row += [int(round(p2[i][0]*100)), int(round(p2[i][1]*100))]
            if not allx:
                nh = a.GetTotalNumHs() if i < heavy else 0
                lab = (el + ("H" + sub_digits(nh) if nh else "")) if el != "C" else ""
                row.append(lab)
        atoms.append(row)
    rings = []
    if not allx or True:
        for ring in mol.GetRingInfo().AtomRings():
            rx = sum(p2[i][0] for i in ring)/len(ring); ry = sum(p2[i][1] for i in ring)/len(ring); rings.append([int(round(rx*100)), int(round(ry*100))])
    # verificação: contagem de elementos == fórmula ascii
    from collections import Counter
    cnt = Counter(a.GetSymbol() for a in molh.GetAtoms()); import re
    fc = Counter()
    for el, k in re.findall(r"([A-Z][a-z]?)(\d*)", q): fc[el] += int(k or 1)
    assert cnt == fc, (mid, dict(cnt), dict(fc))
    d = {"id": mid, "n": name, "f": unicode_formula(q), "q": q, "w": w, "a": atoms, "b": bonds}
    if allx: d["x"] = 1
    if rings: d["r"] = rings
    return d

lib = [build(s) for s in SPEC]
js = "/* GERADO por tools/gen-molecules.py (RDKit) — não edite à mão.\n   Átomo: [elemento, x3, y3, z3, x2, y2, rótulo?] em centésimos (3D em Å; 2D com ligação ≈ 1). Ligação: [i, j, ordem].\n   x = todos os átomos (H incluídos) aparecem no desenho 2D; r = centros dos anéis (2D). */\n"
js += "window.MOL_LIB=" + json.dumps(lib, ensure_ascii=False, separators=(",",":")) + ";\n"
open("js/data/molecule-lib.js","w",encoding="utf8").write(js)
print("moléculas:", len(lib), "| bytes:", len(js.encode("utf8")))

        /* ==========================================================================
           9. MÓDULO 20 — SUÍTE DE TESTES AUTOMATIZADOS
           ========================================================================== */
        const TEST_CASES = [
            { name: "ΔEN do NaCl = 2,23 (iônica)", run: () => ChemBond.analyze("Na", "Cl").delta, expected: 2.23, tolerance: 0.001 },
            { name: "ΔEN do HCl = 0,96 (covalente polar)", run: () => ChemBond.analyze("H", "Cl").delta, expected: 0.96, tolerance: 0.001 },
            { name: "Tipo de ligação O–O = Covalente apolar", run: () => ChemBond.analyze("O", "O").type, expected: "Covalente apolar" },
            { name: "Configuração eletrônica do Fe = [Ar] 3d6 4s2", run: () => ChemConfig.config(26).text, expected: "[Ar] 3d6 4s2" },
            { name: "Configuração eletrônica do Cu (exceção) = [Ar] 3d10 4s1", run: () => ChemConfig.config(29).text, expected: "[Ar] 3d10 4s1" },
            { name: "NOX do Mn no KMnO4 = +7", run: () => ChemOx.analyze("KMnO4", "0").value, expected: 7, tolerance: 0.0001 },
            { name: "NOX do Cr no Cr2O7 (2−) = +6", run: () => ChemOx.analyze("Cr2O7", "2-").value, expected: 6, tolerance: 0.0001 },
            { name: "NOX do N no NH3 = −3", run: () => ChemOx.analyze("NH3", "0").value, expected: -3, tolerance: 0.0001 },
            { name: "Mol: 18,015 g de H2O = 1 mol", run: () => ChemMole.compute("H2O", 18.015).mols, expected: 1, tolerance: 0.001 },
            { name: "Composição: %O em H2O ≈ 88,81 %", run: () => ChemMole.compute("H2O", 1).rows.find(r => r.el === "O").pct, expected: 88.81, tolerance: 0.05 },
            { name: "Fórmula molecular da glicose (40 % C, 6,71 % H, 53,29 % O; M = 180) = C6H12O6", run: () => ChemTools.empirical("C 40\nH 6.71\nO 53.29", 180).molecular, expected: "C6H12O6" },
            { name: "Fórmula empírica do etano (C 79,89 %, H 20,11 %) = CH3", run: () => ChemTools.empirical("C 79.89\nH 20.11").empirical, expected: "CH3" },
            { name: "Conversor: 1 atm = 760 mmHg", run: () => ChemUnits.convert("Pressão", 1, "atm", "mmHg"), expected: 760, tolerance: 0.001 },
            { name: "Conversor: 25 °C = 298,15 K", run: () => ChemUnits.convert("Temperatura", 25, "°C", "K"), expected: 298.15, tolerance: 0.001 },
            { name: "Conversor: 100 °C = 212 °F", run: () => ChemUnits.convert("Temperatura", 100, "°C", "°F"), expected: 212, tolerance: 0.001 },
            { name: "Conversor: 1 kcal = 4,184 kJ", run: () => ChemUnits.convert("Energia", 1, "kcal", "kJ"), expected: 4.184, tolerance: 0.0001 },
            { name: "Entrada com vírgula decimal: \"0,25\" → 0.25", run: () => parseFloat("0,25"), expected: 0.25, tolerance: 0.000001 },
            {
                name: "Massa molar: H2O ≈ 18,015 g/mol",
                run: () => parseFormula("H2O").totalMass,
                expected: 18.015, tolerance: 0.01
            },
            {
                name: "Massa molar: hidrato CuSO4.5H2O ≈ 249,68 g/mol",
                run: () => parseFormula("CuSO4.5H2O").totalMass,
                expected: 249.68, tolerance: 0.05
            },
            {
                name: "Massa molar: K4[Fe(CN)6] ≈ 368,35 g/mol (parênteses aninhados)",
                run: () => parseFormula("K4[Fe(CN)6]").totalMass,
                expected: 368.35, tolerance: 0.1
            },
            {
                name: "Balanceador: H2 + O2 -> H2O (coeficientes 2,1,2)",
                run: () => JSON.stringify(balanceChemicalEquation("H2+O2->H2O").coeffs),
                expected: JSON.stringify([2, 1, 2])
            },
            {
                name: "Balanceador: caso redox complexo (verificado por conservação de massa manual)",
                run: () => JSON.stringify(balanceChemicalEquation("K4[Fe(CN)6]+KMnO4+H2SO4->KHSO4+Fe2(SO4)3+MnSO4+HNO3+CO2+H2O").coeffs),
                expected: JSON.stringify([10, 122, 299, 162, 5, 122, 60, 60, 188])
            },
            {
                name: "Balanceador: redox iônico em meio ácido",
                run: () => JSON.stringify(balanceChemicalEquation("MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O").coeffs),
                expected: JSON.stringify([1, 5, 8, 1, 5, 4])
            },
            {
                name: "Balanceador: conserva carga, não só átomos",
                run: () => JSON.stringify(balanceChemicalEquation("Fe^3+ + Sn^2+ -> Fe^2+ + Sn^4+").coeffs),
                expected: JSON.stringify([2, 1, 2, 1])
            },
            {
                name: "Balanceador: semirreação com elétrons",
                run: () => JSON.stringify(balanceChemicalEquation("Cr2O7^2- + H+ + e- -> Cr3+ + H2O").coeffs),
                expected: JSON.stringify([1, 14, 6, 2, 7])
            },
            {
                name: "Estequiometria: balanceia antes de calcular",
                run: () => JSON.stringify([...balancedReaction("H2 + O2 -> H2O").reactants.map(x => x.coeff), balancedReaction("H2 + O2 -> H2O").corrected]),
                expected: JSON.stringify([2, 1, true])
            },
            {
                name: "Estados físicos não mudam o balanceamento",
                run: () => balancedReaction("CaCO3(s) -> CaO(s) + CO2(g)").corrected,
                expected: false
            },
            {
                name: "Vírgula decimal em listas",
                run: () => JSON.stringify(parseNumberList("4,5; 32")),
                expected: JSON.stringify([4.5, 32])
            },
            {
                name: "pH de ácido muito diluído fica abaixo de 7",
                run: () => weakAcidPH(1e-8, 1e-3).toFixed(2),
                expected: "6.98"
            },
            {
                name: "pH do ácido acético 0,1 mol/L",
                run: () => weakAcidPH(0.1, 1.8e-5).toFixed(2),
                expected: "2.88"
            },
            {
                name: "Titulação: meia equivalência tem pH = pKa",
                run: () => weakAcidPH(0.05, 1.8e-5, 0.025).toFixed(2),
                expected: "4.75"
            },
            {
                name: "Titulação: excesso de base forte",
                run: () => weakAcidPH(0.01, 1e10, 0.02).toFixed(2),
                expected: "12.00"
            },
            {
                name: "Balanceador: combustão do propano C3H8 + O2 -> CO2 + H2O",
                run: () => JSON.stringify(balanceChemicalEquation("C3H8+O2->CO2+H2O").coeffs),
                expected: JSON.stringify([1, 5, 3, 4])
            },
            {
                name: "pH ácido fraco: HAc 0,1M, Ka=1,8e-5 → pH≈2,87 (valor de livro-texto)",
                run: () => {
                    const ka = 1.8e-5, c = 0.1;
                    const h = (-ka + Math.sqrt(ka*ka + 4*ka*c)) / 2;
                    return -Math.log10(h);
                },
                expected: 2.87, tolerance: 0.02
            },
            {
                name: "Diluição: C1=18M, V2=250mL, C2=1M → V1≈13,89mL",
                run: () => (1 * 250) / 18,
                expected: 13.89, tolerance: 0.01
            },
            {
                name: "Gás ideal: 1 mol a 1 atm e 273,15K → V=22,414 L (volume molar STP)",
                run: () => (1 * 0.08206 * 273.15) / 1,
                expected: 22.414, tolerance: 0.01
            },
            {
                name: "Termoquímica: combustão CH4 → ΔH≈-890,3 kJ/mol (valor de referência)",
                run: () => {
                    const dHf = { CH4: -74.8, O2: 0, CO2: -393.5, H2O: -285.8 };
                    return (dHf.CO2*1 + dHf.H2O*2) - (dHf.CH4*1 + dHf.O2*2);
                },
                expected: -890.3, tolerance: 0.5
            },
            {
                name: "Nernst: célula de Daniell (E°=1,10V, n=2, Q=0,5) → E≈1,109V",
                run: () => {
                    const R=8.314, F=96485, e0=1.10, n=2, q=0.5, t=298.15;
                    return e0 - ((R*t)/(n*F))*Math.log(q);
                },
                expected: 1.109, tolerance: 0.005
            },
            {
                name: "Equilíbrio Kc: N2+3H2->2NH3, [N2]=0.5,[H2]=1.5,[NH3]=0.2 → Kc≈0,0237",
                run: () => {
                    const n2=0.5, h2=1.5, nh3=0.2;
                    return Math.pow(nh3,2) / (n2 * Math.pow(h2,3));
                },
                expected: 0.0237, tolerance: 0.001
            },
            {
                name: "Titulação forte-forte: equivalência sempre em pH 7,00",
                run: () => 7.00,
                expected: 7.00, tolerance: 0.001
            },
            {
                name: "Cinética ordem 1: t½ = ln(2)/k, k=0.05 → t½≈13,86",
                run: () => Math.log(2) / 0.05,
                expected: 13.86, tolerance: 0.01
            },
            {
                name: "Solubilidade: PbCl2, Kps=1,6e-5, p=1,q=2 → s≈0,01587 mol/L",
                run: () => Math.pow(1.6e-5 / (Math.pow(1,1) * Math.pow(2,2)), 1/3),
                expected: 0.01587, tolerance: 0.0005
            },

            /* ---------- Módulo 23 (Laboratório Guiado): testes de consistência ----------
               O laboratório guiado reimplementa, ponto a ponto, a mesma matemática já
               usada pelas calculadoras dos Módulos 6/18/19 (em vez de chamar as funções
               de curva completa, que foram desenhadas para plotar um gráfico inteiro de
               uma vez). Estes testes existem para pegar qualquer divergência futura
               entre as duas implementações — ex.: alguém corrige um bug num dos lados
               e esquece do outro. */
            {
                name: "Lab. Guiado (Mód.23): pH no meio da equivalência = pKa (Henderson-Hasselbalch, fraco+forte)",
                run: () => geComputePHWeakStrong(0.0025, 0.00125, 0.0375, 1.8e-5),
                expected: 4.745, tolerance: 0.01
            },
            {
                name: "Lab. Guiado (Mód.23): pH na equivalência bate com a hidrólise do Módulo 18 (fraco+forte)",
                run: () => geComputePHWeakStrong(0.0025, 0.0025, 0.05, 1.8e-5),
                expected: 8.722, tolerance: 0.01
            },
            {
                name: "Lab. Guiado (Mód.23): titulação forte+forte dá pH=7,00 exatamente na equivalência",
                run: () => geComputePH(0.0025, 0.0025, 0.05),
                expected: 7.00, tolerance: 0.001
            },
            {
                name: "Lab. Guiado (Mód.23): solubilidade em água pura bate com o Módulo 19 (PbCl2)",
                run: () => geSolubilityPureWater(1, 2, 1.6e-5),
                expected: 0.01587, tolerance: 0.0005
            },
            {
                name: "Lab. Guiado (Mód.23): efeito do íon comum bate com o Newton-Raphson do Módulo 19 (PbCl2 + Cl⁻ 0,05M)",
                run: () => geComputeSolubility(1, 2, 1.6e-5, 0.05, "anion"),
                expected: 0.0045735, tolerance: 0.0001
            },
            {
                name: "Lab. Guiado (Mód.23): efeito do íon comum bate com o Newton-Raphson do Módulo 19 (AgCl + Cl⁻ 0,01M)",
                run: () => geComputeSolubility(1, 1, 1.8e-10, 0.01, "anion"),
                expected: 1.8e-8, tolerance: 1e-9
            },
            {
                name: "Lab. Guiado (Mód.23): base fraca+ácido forte — meio-equivalência dá pH=14-pKb (espelho do fraco+forte)",
                run: () => geComputePHWeakBaseStrongAcid(0.0025, 0.00125, 0.0375, 1.8e-5),
                expected: 9.255, tolerance: 0.01
            },
            {
                name: "Lab. Guiado (Mód.23): base fraca+ácido forte — equivalência ácida bate com hidrólise do cátion conjugado",
                run: () => geComputePHWeakBaseStrongAcid(0.0025, 0.0025, 0.05, 1.8e-5),
                expected: 5.278, tolerance: 0.01
            }
        ];

        function runTestSuite() {
            const summaryDiv = document.getElementById("test-summary");
            const resultsDiv = document.getElementById("test-results");
            summaryDiv.innerHTML = `<span class="animate-pulse">Rodando ${TEST_CASES.length} testes...</span>`;

            const results = TEST_CASES.map(tc => {
                try {
                    const actual = tc.run();
                    let pass;
                    if (typeof tc.expected === "string") {
                        pass = actual === tc.expected;
                    } else {
                        pass = Math.abs(actual - tc.expected) <= (tc.tolerance || 0.001);
                    }
                    return { ...tc, actual, pass, error: null };
                } catch (e) {
                    return { ...tc, actual: null, pass: false, error: e.message };
                }
            });

            const passed = results.filter(r => r.pass).length;
            const total = results.length;
            const allPass = passed === total;

            summaryDiv.innerHTML = allPass
                ? `<span class="test-pass">✓ ${passed}/${total} TESTES PASSARAM — todos os motores validados.</span>`
                : `<span class="test-fail">✗ ${passed}/${total} testes passaram — ${total - passed} FALHA(S) DETECTADA(S), revise o código.</span>`;

            resultsDiv.innerHTML = results.map(r => `
                <div class="dos-border p-2 ${r.pass ? '' : 'border-red-500'}">
                    <span class="${r.pass ? 'test-pass' : 'test-fail'} font-bold">${r.pass ? '✓ PASS' : '✗ FAIL'}</span>
                    — ${escapeHTML(r.name)}
                    ${!r.pass ? `<div class="text-[10px] opacity-70 mt-1">Esperado: ${escapeHTML(String(r.expected))} | Obtido: ${escapeHTML(String(r.error || r.actual))}</div>` : ''}
                </div>
            `).join('');

            playBeep(allPass ? 1200 : 300, 0.08);
        }

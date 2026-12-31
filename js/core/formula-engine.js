        /* ==========================================================================
           2. MOTOR DE ÁLGEBRA LINEAR / BALANCIADOR DE EQUAÇÕES
           ========================================================================== */
        function parseFormula(formula) {
            let clean = formula.replace(/[[{]/g, '(').replace(/[\]}]/g, ')').replace(/\s+/g, '').replace(/[*·]/g, '.');
            let parts = clean.split('.');
            let counts = {};
            let totalMass = 0;

            function parseSub(str, multiplier = 1) {
                let stack = [{}];
                let i = 0;
                while (i < str.length) {
                    if (str[i] === '(') {
                        stack.push({});
                        i++;
                    } else if (str[i] === ')') {
                        i++;
                        let matchNum = str.slice(i).match(/^(\d+(\.\d+)?)/);
                        let mult = matchNum ? parseFloat(matchNum[1]) : 1;
                        if (matchNum) i += matchNum[1].length;
                        let top = stack.pop();
                        let curr = stack[stack.length - 1];
                        for (let el in top) { curr[el] = (curr[el] || 0) + top[el] * mult; }
                    } else {
                        let matchElem = str.slice(i).match(/^([A-Z][a-z]?)/);
                        if (!matchElem) { i++; continue; }
                        let el = matchElem[1];
                        i += el.length;
                        let matchCnt = str.slice(i).match(/^(\d+(\.\d+)?)/);
                        let cnt = matchCnt ? parseFloat(matchCnt[1]) : 1;
                        if (matchCnt) i += matchCnt[1].length;
                        let curr = stack[stack.length - 1];
                        curr[el] = (curr[el] || 0) + cnt;
                    }
                }
                let res = stack[0];
                for (let el in res) { counts[el] = (counts[el] || 0) + res[el] * multiplier; }
            }

            parseSub(parts[0], 1);
            if (parts.length > 1) {
                for (let p = 1; p < parts.length; p++) {
                    let hMatch = parts[p].match(/^(\d*)(\D.*)?$/);
                    let hMult = hMatch && hMatch[1] ? parseFloat(hMatch[1]) : 1;
                    let hFormula = hMatch && hMatch[2] ? hMatch[2] : parts[p];
                    parseSub(hFormula, hMult);
                }
            }

            for (let el in counts) {
                if (ATOMIC_WEIGHTS[el]) { totalMass += ATOMIC_WEIGHTS[el] * counts[el]; }
            }
            return { totalMass, counts };
        }

        function gcd(a, b) {
            a = Math.abs(a); b = Math.abs(b);
            while (b) { let t = b; b = a % b; a = t; }
            return a;
        }

        function ratCreate(num, den = 1) {
            if (den === 0) return [0, 1];
            if (num === 0) return [0, 1];
            if (den < 0) { num = -num; den = -den; }
            let g = gcd(num, den);
            return [num / g, den / g];
        }

        function ratSub(a, b) { return ratCreate(a[0]*b[1] - b[0]*a[1], a[1]*b[1]); }
        function ratMul(a, b) { return ratCreate(a[0]*b[0], a[1]*b[1]); }
        function ratDiv(a, b) { return ratCreate(a[0]*b[1], a[1]*b[0]); }
        function ratIsZero(a) { return a[0] === 0; }

        function solveLinearSystem(matrix) {
            let m = matrix.length;
            let n = matrix[0].length;
            let k = n - 1;

            let M = matrix.map(row => row.map(cell => [...cell]));
            let lead = 0;

            for (let r = 0; r < m; r++) {
                if (k <= lead) break;
                let i = r;
                while (i < m && ratIsZero(M[i][lead])) { i++; }
                if (i === m) { lead++; r--; continue; }

                let temp = M[r]; M[r] = M[i]; M[i] = temp;

                let val = M[r][lead];
                for (let j = lead; j < n; j++) { M[r][j] = ratDiv(M[r][j], val); }

                for (let j = 0; j < m; j++) {
                    if (j !== r && !ratIsZero(M[j][lead])) {
                        let mult = M[j][lead];
                        for (let c = lead; c < n; c++) { M[j][c] = ratSub(M[j][c], ratMul(mult, M[r][c])); }
                    }
                }
                lead++;
            }

            let solution = new Array(k).fill(null);
            for (let r = 0; r < m; r++) {
                let firstLead = -1;
                for (let c = 0; c < k; c++) {
                    if (!ratIsZero(M[r][c])) { firstLead = c; break; }
                }
                if (firstLead !== -1) {
                    let allZero = true;
                    for (let c = firstLead + 1; c < k; c++) {
                        if (!ratIsZero(M[r][c])) { allZero = false; break; }
                    }
                    if (allZero) { solution[firstLead] = M[r][k]; }
                }
            }

            for (let i = 0; i < k; i++) { if (solution[i] === null) return null; }
            return solution;
        }

        /* Separa uma espécie da sua carga: Fe^3+, SO4^2-, Fe2+, MnO4-, H+, e-.
           Sem "^", dígitos finais só são carga em íon de um único elemento (Fe2+);
           nos demais são índice (NO3-, NH4+). */
        function splitCharge(species) {
            species = species.replace(/\((s|l|g|aq)\)$/i, ""); // o estado físico não entra na fórmula
            let m = species.match(/\^(\d*)([+-])$/) || species.match(/^[A-Z][a-z]?(\d+)([+-])$/);
            let digits = "", sign = "";
            if (m) { digits = m[1]; sign = m[2]; }
            else if ((m = species.match(/([+-])$/))) sign = m[1];
            if (!sign) return { formula: species, charge: 0 };
            const cut = m[0].startsWith("^") ? m[0].length : digits.length + 1;
            return { formula: species.slice(0, -cut), charge: (sign === "+" ? 1 : -1) * (Number(digits) || 1) };
        }

        // Um "+" é carga (e não separador) se vem depois de "^n", antes de outro "+" ou no fim do lado.
        function splitSpecies(side) {
            const out = [];
            let current = "";
            for (let i = 0; i < side.length; i++) {
                const isSeparator = side[i] === "+" && !/\^\d*$/.test(current) && i + 1 < side.length && side[i + 1] !== "+";
                if (isSeparator) { out.push(current); current = ""; }
                else current += side[i];
            }
            out.push(current);
            return out.filter(Boolean);
        }

        function balanceChemicalEquation(equationStr) {
            let eq = equationStr.replace(/\s+/g, '').replace(/[−–]/g, '-');
            let sides = eq.split(/->|=|→|➔/);
            if (sides.length !== 2) throw new Error("A equação deve conter '->' ou '='.");

            let leftComps = splitSpecies(sides[0]);
            let rightComps = splitSpecies(sides[1]);
            let allComps = [...leftComps, ...rightComps];
            let numReactants = leftComps.length;
            let n = allComps.length;

            // A carga entra no sistema como mais uma grandeza conservada (a "linha da carga").
            let parsedComps = allComps.map(c => {
                const { formula, charge } = splitCharge(c);
                const counts = formula === "e" ? {} : { ...parseFormula(formula).counts };
                if (charge) counts["carga"] = charge;
                return counts;
            });
            let elements = Array.from(new Set(parsedComps.flatMap(c => Object.keys(c))));
            let m = elements.length;

            let A = elements.map(elem => parsedComps.map((comp, j) => {
                let cnt = comp[elem] || 0;
                return j < numReactants ? cnt : -cnt;
            }));

            let bestCoeffs = null;

            for (let refCol = 0; refCol < n; refCol++) {
                let augmented = elements.map((_, rIdx) => {
                    let row = [];
                    for (let cIdx = 0; cIdx < n; cIdx++) {
                        if (cIdx === refCol) continue;
                        row.push(ratCreate(A[rIdx][cIdx]));
                    }
                    row.push(ratCreate(-A[rIdx][refCol]));
                    return row;
                });

                let sol = solveLinearSystem(augmented);
                if (!sol) continue;

                let fullSol = [];
                let solIdx = 0;
                for (let cIdx = 0; cIdx < n; cIdx++) {
                    if (cIdx === refCol) { fullSol.push(ratCreate(1)); }
                    else { fullSol.push(sol[solIdx++]); }
                }

                let currentLcm = 1;
                for (let cIdx = 0; cIdx < n; cIdx++) {
                    let den = fullSol[cIdx][1];
                    currentLcm = (currentLcm * den) / gcd(currentLcm, den);
                }

                let candidate = fullSol.map(rat => Math.round((rat[0] * currentLcm) / rat[1]));

                if (candidate.some(v => v <= 0)) continue;

                let verified = true;
                for (let elemIdx = 0; elemIdx < m; elemIdx++) {
                    let leftSum = 0, rightSum = 0;
                    for (let j = 0; j < n; j++) {
                        let cnt = parsedComps[j][elements[elemIdx]] || 0;
                        if (j < numReactants) leftSum += cnt * candidate[j];
                        else rightSum += cnt * candidate[j];
                    }
                    if (leftSum !== rightSum) { verified = false; break; }
                }

                if (verified) { bestCoeffs = candidate; break; }
            }

            if (!bestCoeffs) throw new Error("Não foi possível balancear a reação com esta combinação.");

            let balancedLeft = leftComps.map((c, i) => (bestCoeffs[i] > 1 ? bestCoeffs[i] : '') + c).join(' + ');
            let balancedRight = rightComps.map((c, i) => (bestCoeffs[numReactants + i] > 1 ? bestCoeffs[numReactants + i] : '') + c).join(' + ');

            return { text: `${balancedLeft} ➔ ${balancedRight}`, coeffs: bestCoeffs, leftComps, rightComps, numReactants };
        }

        /* Lista de números digitada: separa por ";", espaço ou vírgula seguida de espaço; a vírgula colada é decimal. */
        function parseNumberList(text) {
            return String(text).trim().split(/\s*;\s*|,\s+|\s+/).filter(Boolean).map(v => Number(v.replace(",", ".")));
        }

        /* Lê "aA + bB -> cC" (com íons e estados) e devolve os coeficientes balanceados. */
        function balancedReaction(text) {
            const sides = String(text).replace(/\s+/g, "").replace(/[−–]/g, "-").split(/->|=|→|➔|⇌/);
            if (sides.length !== 2 || !sides[0] || !sides[1]) throw new Error("Equação deve ter reagentes, '->' e produtos.");
            const read = side => splitSpecies(side).map(s => {
                const m = s.match(/^(\d*)(.+)$/), formula = m[2], state = formula.match(/\((s|l|g|aq)\)$/i), phase = state ? state[1].toLowerCase() : "";
                return { coeff: Number(m[1]) || 1, formula, phase };
            });
            const reactants = read(sides[0]), products = read(sides[1]), all = reactants.concat(products);
            const typed = all.map(x => x.coeff);
            let coeffs;
            try { coeffs = balanceChemicalEquation(`${reactants.map(x => x.formula).join("+")}->${products.map(x => x.formula).join("+")}`).coeffs; }
            catch (e) {
                // Sem solução única: só vale o que o usuário escreveu se conservar átomos e carga.
                const totals = {};
                all.forEach((x, i) => {
                    const { formula, charge } = splitCharge(x.formula), sign = i < reactants.length ? 1 : -1;
                    const counts = formula === "e" ? {} : { ...parseFormula(formula).counts, carga: charge };
                    Object.keys(counts).forEach(k => { totals[k] = (totals[k] || 0) + sign * x.coeff * counts[k]; });
                });
                if (Object.values(totals).some(v => Math.abs(v) > 1e-9)) throw new Error("Não consegui balancear. Confira as fórmulas.");
                coeffs = typed;
            }
            // 4H2 + 2O2 é proporcional à equação balanceada: não conta como correção.
            const corrected = coeffs.some((c, i) => c * typed[0] !== typed[i] * coeffs[0]);
            all.forEach((x, i) => { x.coeff = coeffs[i]; });
            const show = list => list.map(x => (x.coeff > 1 ? x.coeff : "") + x.formula).join(" + ");
            return { reactants, products, corrected, text: `${show(reactants)} ➔ ${show(products)}` };
        }

        /* pH de ácido fraco monoprótico (25 °C) por balanço de carga, incluindo a autoionização da água. */
        function weakAcidPH(c, ka, na = 0) { // na: base forte já adicionada (mol/L), para titulações
            let low = -16, high = 2;
            for (let i = 0; i < 100; i++) {
                const mid = (low + high) / 2, h = 10 ** mid;
                if (h + na - 1e-14 / h - ka * c / (ka + h) > 0) high = mid; else low = mid;
            }
            return -(low + high) / 2;
        }

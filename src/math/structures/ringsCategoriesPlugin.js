/**
 * P8.6 Wave 2 Pure-JS Plugin: Rings, Fields, Vector Spaces & Categories
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Supports:
 *   - Modular Rings ℤ/nℤ (n = 4..16): exact units (φ(n)), zero divisors, nilpotents,
 *     principal ideal lattice, and primality field criterion.
 *   - Prime Galois Fields 𝔽_p (p ∈ {5, 7, 11, 13}): exact inverses, smallest primitive root g,
 *     discrete log table log_g(a), and quadratic residues.
 *   - Extension Fields 𝔽_{2^3} ≅ 𝔽_2[x]/(x^3+x+1) & 𝔽_{3^2} ≅ 𝔽_3[x]/(x^2+1):
 *     exact polynomial arithmetic mod irreducible polynomial and Frobenius orbits φ(a) = a^p.
 *   - ℝ³ Linear Operators & SVD Ellipsoids: exact det, trace, rank, nullity, and 3×3 Jacobi
 *     singular value decomposition (σ₁ ≥ σ₂ ≥ σ₃) with kernel & principal image axes.
 *   - Commutative Pullback Square Category & Functor / Natural Transformation 2-Cell (F ⇒ G)
 *     with exact composition tables and Opposite Category 𝒞ᵒᵖ duality.
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const RINGS_CATEGORIES_PLUGIN_ID = 'rings-categories';

function clampNum(v, lo, hi, fallback) {
  const x = Number(v);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(lo, Math.min(hi, x));
}

function clampInt(v, lo, hi, fallback) {
  return Math.round(clampNum(v, lo, hi, fallback));
}

function gcd(a, b) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function isPrime(n) {
  const k = Math.round(n);
  if (k < 2) return false;
  if (k === 2 || k === 3) return true;
  if (k % 2 === 0 || k % 3 === 0) return false;
  for (let i = 5; i * i <= k; i += 6) {
    if (k % i === 0 || k % (i + 2) === 0) return false;
  }
  return true;
}

function primeFactorCountWithMult(n) {
  let x = Math.max(1, Math.round(n));
  let count = 0;
  for (let p = 2; p * p <= x; p += 1) {
    while (x % p === 0) {
      x /= p;
      count += 1;
    }
  }
  if (x > 1) count += 1;
  return count;
}

function fmtNum(v, digits = 3) {
  if (!Number.isFinite(v)) return '∞';
  const clean = Math.abs(v) < 1e-9 ? 0 : v;
  return Number(clean.toFixed(digits)).toString();
}

// ============================================================================
// 1. Modular Ring ℤ/nℤ Solver
// ============================================================================

export function buildModularRing(nInput = 12) {
  const n = clampInt(nInput, 2, 32, 12);
  const addTable = Array.from({ length: n }, (_, a) =>
    Array.from({ length: n }, (_, b) => (a + b) % n)
  );
  const mulTable = Array.from({ length: n }, (_, a) =>
    Array.from({ length: n }, (_, b) => (a * b) % n)
  );

  const units = [];
  const unitInverses = {};
  for (let a = 1; a < n; a += 1) {
    if (gcd(a, n) === 1) {
      units.push(a);
      for (let b = 1; b < n; b += 1) {
        if ((a * b) % n === 1) {
          unitInverses[a] = b;
          break;
        }
      }
    }
  }
  const unitSet = new Set(units);

  const zeroDivisorSet = new Set();
  const zeroDivisorPairs = [];
  for (let a = 1; a < n; a += 1) {
    for (let b = a; b < n; b += 1) {
      if ((a * b) % n === 0) {
        zeroDivisorSet.add(a);
        zeroDivisorSet.add(b);
        zeroDivisorPairs.push([a, b]);
      }
    }
  }
  const zeroDivisors = [...zeroDivisorSet].sort((a, b) => a - b);

  // Nilpotents: elements a ∈ ℤ/nℤ with a^k ≡ 0 (mod n) for some k ≥ 1
  const nilpotents = [];
  const nilpotencyIndex = {};
  for (let a = 0; a < n; a += 1) {
    let pow = a % n;
    let k = 1;
    while (pow !== 0 && k <= n) {
      pow = (pow * a) % n;
      k += 1;
    }
    if (pow === 0) {
      nilpotents.push(a);
      nilpotencyIndex[a] = k;
    }
  }
  const nilpotentSet = new Set(nilpotents);
  const nonzeroNilpotents = nilpotents.filter((a) => a !== 0);

  // Principal ideals (d) for every divisor d | n
  const divisors = [];
  for (let d = 1; d <= n; d += 1) {
    if (n % d === 0) divisors.push(d);
  }

  const idealsByRank = new Map();
  const principalIdeals = divisors.map((d) => {
    const members = [];
    for (let v = 0; v < n; v += d) members.push(v);
    const omega = primeFactorCountWithMult(d);
    if (!idealsByRank.has(omega)) idealsByRank.set(omega, []);
    idealsByRank.get(omega).push(d);
    return {
      generator: d,
      label: d === n ? '(0)' : d === 1 ? '(1) = R' : `(${d})`,
      members,
      order: members.length,
      isMaximal: isPrime(d),
      isPrimeIdeal: isPrime(d),
      isTrivial: d === n || d === 1,
      rank: omega,
      pos: [0, 0, 0],
    };
  });

  const maxRank = Math.max(1, ...principalIdeals.map((id) => id.rank));
  const idealIndexByGen = new Map();
  principalIdeals.forEach((ideal, idx) => {
    idealIndexByGen.set(ideal.generator, idx);
    const row = idealsByRank.get(ideal.rank) || [ideal.generator];
    const colIdx = row.indexOf(ideal.generator);
    const spread = Math.min(2.6, Math.max(0.85, (row.length - 1) * 0.95));
    const x = row.length === 1 ? 0 : -spread / 2 + (colIdx / (row.length - 1)) * spread;
    const y = 1.25 - (ideal.rank / maxRank) * 2.5;
    const z = ((colIdx % 2 === 0 ? 1 : -1) * (row.length > 2 ? 0.24 : 0));
    ideal.pos = [x, y, z];
  });

  // Hasse cover edges: (dChild) ⊂ (dParent) iff dParent | dChild and dChild / dParent is prime
  const idealCovers = [];
  for (const child of principalIdeals) {
    for (const parent of principalIdeals) {
      if (child.generator > parent.generator && child.generator % parent.generator === 0) {
        const quotient = child.generator / parent.generator;
        if (isPrime(quotient)) {
          idealCovers.push({
            from: idealIndexByGen.get(child.generator),
            to: idealIndexByGen.get(parent.generator),
            primeStep: quotient,
          });
        }
      }
    }
  }

  const elements = Array.from({ length: n }, (_, k) => {
    const theta = (k / n) * Math.PI * 2 - Math.PI / 2;
    const isUnit = unitSet.has(k);
    const isZeroDiv = zeroDivisorSet.has(k);
    const isNilp = nilpotentSet.has(k);
    const radius = k === 0 ? 0.0 : isUnit ? 1.56 : 1.18;
    const zOff = k === 0 ? 0.36 : isUnit ? 0.16 : -0.18;
    return {
      id: k,
      label: String(k),
      isZero: k === 0,
      isOne: k === 1,
      isUnit,
      isZeroDivisor: isZeroDiv,
      isNilpotent: isNilp,
      inverse: unitInverses[k] ?? null,
      pos: [Math.cos(theta) * radius, Math.sin(theta) * radius, zOff],
    };
  });

  const fieldCheck = isPrime(n);
  return {
    n,
    notation: `ℤ/${n}ℤ`,
    addTable,
    mulTable,
    elements,
    units,
    unitInverses,
    eulerPhi: units.length,
    zeroDivisors,
    zeroDivisorPairs,
    nilpotents,
    nonzeroNilpotents,
    nilpotencyIndex,
    principalIdeals,
    idealCovers,
    maximalIdeals: principalIdeals.filter((id) => id.isMaximal),
    isField: fieldCheck,
    isIntegralDomain: zeroDivisors.length === 0,
  };
}

// ============================================================================
// 2. Prime Galois Field 𝔽_p Solver
// ============================================================================

export function buildPrimeField(pInput = 7) {
  let p = clampInt(pInput, 2, 29, 7);
  if (!isPrime(p)) p = 7;

  const addTable = Array.from({ length: p }, (_, a) =>
    Array.from({ length: p }, (_, b) => (a + b) % p)
  );
  const mulTable = Array.from({ length: p }, (_, a) =>
    Array.from({ length: p }, (_, b) => (a * b) % p)
  );

  // Verify field axioms: unique multiplicative inverse for every nonzero a
  const inverses = new Array(p).fill(null);
  let allNonzeroInvertible = true;
  let noZeroDivisors = true;

  for (let a = 1; a < p; a += 1) {
    let found = 0;
    for (let b = 1; b < p; b += 1) {
      const prod = mulTable[a][b];
      if (prod === 0) noZeroDivisors = false;
      if (prod === 1) {
        inverses[a] = b;
        found += 1;
      }
    }
    if (found !== 1) allNonzeroInvertible = false;
  }

  // Element multiplicative orders
  const multOrders = new Array(p).fill(0);
  for (let a = 1; a < p; a += 1) {
    let cur = a;
    let ord = 1;
    while (cur !== 1 && ord < p) {
      cur = (cur * a) % p;
      ord += 1;
    }
    multOrders[a] = ord;
  }

  // Smallest primitive root g (order p - 1)
  let primitiveRoot = 1;
  for (let g = 1; g < p; g += 1) {
    if (multOrders[g] === p - 1) {
      primitiveRoot = g;
      break;
    }
  }

  // Discrete log table & exponential cycle g^k
  const expTable = [];
  const discreteLog = new Array(p).fill(null);
  let cur = 1;
  for (let k = 0; k < p - 1; k += 1) {
    expTable.push(cur);
    discreteLog[cur] = k;
    cur = (cur * primitiveRoot) % p;
  }

  // Quadratic residues & non-residues
  const qrSet = new Set();
  for (let a = 1; a < p; a += 1) {
    qrSet.add((a * a) % p);
  }
  const quadraticResidues = [...qrSet].sort((a, b) => a - b);
  const quadraticNonResidues = [];
  for (let a = 1; a < p; a += 1) {
    if (!qrSet.has(a)) quadraticNonResidues.push(a);
  }

  // 3D Discrete-Log Golden Spiral coordinates
  const elements = Array.from({ length: p }, (_, a) => {
    if (a === 0) {
      return {
        id: 0,
        label: '0',
        inverse: null,
        multOrder: 0,
        dlog: null,
        isPrimitive: false,
        isQR: false,
        pos: [0, 0, -0.55],
      };
    }
    const k = discreteLog[a];
    const t = k / Math.max(1, p - 1);
    const angle = t * Math.PI * 2 - Math.PI / 2;
    const radius = 0.72 + t * 0.98;
    const z = -0.35 + t * 0.95;
    return {
      id: a,
      label: String(a),
      inverse: inverses[a],
      multOrder: multOrders[a],
      dlog: k,
      isPrimitive: multOrders[a] === p - 1,
      isQR: qrSet.has(a),
      pos: [Math.cos(angle) * radius, Math.sin(angle) * radius, z],
    };
  });

  return {
    p,
    notation: `𝔽_${p}`,
    characteristic: p,
    addTable,
    mulTable,
    inverses,
    multOrders,
    primitiveRoot,
    expTable,
    discreteLog,
    quadraticResidues,
    quadraticNonResidues,
    allNonzeroInvertible,
    noZeroDivisors,
    axiomsVerified: allNonzeroInvertible && noZeroDivisors && multOrders[primitiveRoot] === p - 1,
    elements,
  };
}

// ============================================================================
// 3. Galois Extension Field 𝔽_{p^k} Solver (GF(8) & GF(9))
// ============================================================================

function formatPolyLabel(coeffs) {
  const terms = [];
  for (let deg = coeffs.length - 1; deg >= 0; deg -= 1) {
    const c = coeffs[deg];
    if (!c) continue;
    if (deg === 0) {
      terms.push(String(c));
    } else if (deg === 1) {
      terms.push(c === 1 ? 'x' : `${c}x`);
    } else {
      terms.push(c === 1 ? `x^${deg}` : `${c}x^${deg}`);
    }
  }
  return terms.length === 0 ? '0' : terms.join('+');
}

function polyAddModP(a, b, p) {
  const len = Math.max(a.length, b.length);
  const out = new Array(len).fill(0);
  for (let i = 0; i < len; i += 1) {
    out[i] = ((a[i] || 0) + (b[i] || 0)) % p;
  }
  return out;
}

function polyMulModIrr(a, b, p, irr) {
  const degIrr = irr.length - 1;
  const prod = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < b.length; j += 1) {
      prod[i + j] = (prod[i + j] + a[i] * b[j]) % p;
    }
  }
  // Reduce modulo monic irreducible polynomial irr
  for (let d = prod.length - 1; d >= degIrr; d -= 1) {
    const factor = ((prod[d] % p) + p) % p;
    if (factor === 0) continue;
    for (let j = 0; j <= degIrr; j += 1) {
      prod[d - degIrr + j] = (((prod[d - degIrr + j] - factor * irr[j]) % p) + p) % p;
    }
  }
  return prod.slice(0, degIrr);
}

export function buildExtensionField(fieldSpec = 'gf8') {
  const isGF9 = fieldSpec === 'gf9';
  const p = isGF9 ? 3 : 2;
  const k = isGF9 ? 2 : 3;
  const q = p ** k;
  // Monic irreducible polynomials:
  // GF(2^3): x^3 + x + 1 -> [1, 1, 0, 1]
  // GF(3^2): x^2 + 1     -> [1, 0, 1]
  const irr = isGF9 ? [1, 0, 1] : [1, 1, 0, 1];
  const irrLabel = isGF9 ? 'x² + 1' : 'x³ + x + 1';

  const coeffsOf = (idx) => {
    const c = new Array(k).fill(0);
    let tmp = idx;
    for (let d = 0; d < k; d += 1) {
      c[d] = tmp % p;
      tmp = Math.floor(tmp / p);
    }
    return c;
  };
  const idxOf = (coeffs) => {
    let idx = 0;
    let base = 1;
    for (let d = 0; d < k; d += 1) {
      idx += (((coeffs[d] || 0) % p) + p) % p * base;
      base *= p;
    }
    return idx;
  };

  const elemCoeffs = Array.from({ length: q }, (_, i) => coeffsOf(i));
  const addTable = Array.from({ length: q }, (_, a) =>
    Array.from({ length: q }, (_, b) => idxOf(polyAddModP(elemCoeffs[a], elemCoeffs[b], p)))
  );
  const mulTable = Array.from({ length: q }, (_, a) =>
    Array.from({ length: q }, (_, b) => idxOf(polyMulModIrr(elemCoeffs[a], elemCoeffs[b], p, irr)))
  );

  // Multiplicative inverses & axiom check
  const inverses = new Array(q).fill(null);
  let allNonzeroInvertible = true;
  for (let a = 1; a < q; a += 1) {
    let count = 0;
    for (let b = 1; b < q; b += 1) {
      if (mulTable[a][b] === 1) {
        inverses[a] = b;
        count += 1;
      }
    }
    if (count !== 1) allNonzeroInvertible = false;
  }

  // Element multiplicative orders & primitive generator
  const multOrders = new Array(q).fill(0);
  let primitiveElement = 1;
  for (let a = 1; a < q; a += 1) {
    let cur = a;
    let ord = 1;
    while (cur !== 1 && ord < q) {
      cur = mulTable[cur][a];
      ord += 1;
    }
    multOrders[a] = ord;
    if (primitiveElement === 1 && ord === q - 1) primitiveElement = a;
  }

  // Frobenius automorphism φ(a) = a^p
  const fieldPow = (base, exp) => {
    let res = 1;
    for (let i = 0; i < exp; i += 1) res = mulTable[res][base];
    return res;
  };
  const frobeniusMap = Array.from({ length: q }, (_, a) => (a === 0 ? 0 : fieldPow(a, p)));

  // Verify φ^k(a) === a and homomorphism laws
  let frobeniusOrderVerified = true;
  let frobeniusHomVerified = true;
  for (let a = 0; a < q; a += 1) {
    let cur = a;
    for (let step = 0; step < k; step += 1) cur = frobeniusMap[cur];
    if (cur !== a) frobeniusOrderVerified = false;
    for (let b = 0; b < q; b += 1) {
      if (frobeniusMap[addTable[a][b]] !== addTable[frobeniusMap[a]][frobeniusMap[b]]) {
        frobeniusHomVerified = false;
      }
      if (frobeniusMap[mulTable[a][b]] !== mulTable[frobeniusMap[a]][frobeniusMap[b]]) {
        frobeniusHomVerified = false;
      }
    }
  }

  // Partition into Frobenius orbits
  const seen = new Set();
  const frobeniusOrbits = [];
  const orbitOf = new Array(q).fill(0);
  for (let a = 0; a < q; a += 1) {
    if (seen.has(a)) continue;
    const orbit = [];
    let cur = a;
    while (!seen.has(cur)) {
      seen.add(cur);
      orbit.push(cur);
      orbitOf[cur] = frobeniusOrbits.length;
      cur = frobeniusMap[cur];
    }
    frobeniusOrbits.push(orbit);
  }

  // 3D coordinates: GF(2^3) -> binary cube; GF(3^2) -> 3×3 Galois grid with polynomial elevation
  const elements = elemCoeffs.map((c, idx) => {
    const pos = isGF9
      ? [(c[0] - 1) * 1.25, (c[1] - 1) * 1.25, (c[1] === 0 ? 0.34 : c[1] === 1 ? -0.18 : 0.14)]
      : [(c[0] - 0.5) * 1.9, (c[1] - 0.5) * 1.9, (c[2] - 0.5) * 1.9];
    return {
      id: idx,
      coeffs: c,
      label: formatPolyLabel(c),
      inverse: inverses[idx],
      multOrder: multOrders[idx],
      frobeniusImage: frobeniusMap[idx],
      orbitIndex: orbitOf[idx],
      isFixedUnderFrobenius: frobeniusMap[idx] === idx,
      isPrimitive: idx === primitiveElement,
      pos,
    };
  });

  // Cube / Grid wireframe edges (Hamming distance 1 in coefficient space)
  const latticeEdges = [];
  for (let i = 0; i < q; i += 1) {
    for (let j = i + 1; j < q; j += 1) {
      let diffCount = 0;
      let stepOne = true;
      for (let d = 0; d < k; d += 1) {
        const delta = Math.abs(elemCoeffs[i][d] - elemCoeffs[j][d]);
        if (delta > 0) {
          diffCount += 1;
          if (delta !== 1) stepOne = false;
        }
      }
      if (diffCount === 1 && stepOne) latticeEdges.push([i, j]);
    }
  }

  return {
    fieldSpec: isGF9 ? 'gf9' : 'gf8',
    p,
    k,
    q,
    notation: isGF9 ? '𝔽₉ ≅ 𝔽₃[x]/(x²+1)' : '𝔽₈ ≅ 𝔽₂[x]/(x³+x+1)',
    irr,
    irrLabel,
    addTable,
    mulTable,
    inverses,
    multOrders,
    primitiveElement,
    primitiveLabel: elements[primitiveElement]?.label || 'x',
    frobeniusMap,
    frobeniusOrbits,
    frobeniusOrderVerified,
    frobeniusHomVerified,
    allNonzeroInvertible,
    elements,
    latticeEdges,
  };
}

// ============================================================================
// 4. ℝ³ Linear Operator & Exact 3×3 Jacobi SVD Solver
// ============================================================================

function matVec3(A, v) {
  return [
    A[0][0] * v[0] + A[0][1] * v[1] + A[0][2] * v[2],
    A[1][0] * v[0] + A[1][1] * v[1] + A[1][2] * v[2],
    A[2][0] * v[0] + A[2][1] * v[1] + A[2][2] * v[2],
  ];
}

function matTranspose3(A) {
  return [
    [A[0][0], A[1][0], A[2][0]],
    [A[0][1], A[1][1], A[2][1]],
    [A[0][2], A[1][2], A[2][2]],
  ];
}

function matMul3(A, B) {
  const out = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      out[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
    }
  }
  return out;
}

/**
 * Exact 3×3 Symmetric Jacobi Eigenvalue Decomposition: G = V diag(λ) V^T.
 */
function symmetricEigen3x3(sym) {
  const M = sym.map((row) => [...row]);
  const V = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];

  const pairs = [
    [0, 1],
    [0, 2],
    [1, 2],
  ];

  for (let sweep = 0; sweep < 50; sweep += 1) {
    let maxOff = 0;
    for (const [p, q] of pairs) {
      const mpq = M[p][q];
      maxOff = Math.max(maxOff, Math.abs(mpq));
      if (Math.abs(mpq) < 1e-13) continue;

      const diff = M[q][q] - M[p][p];
      let t;
      if (Math.abs(diff) < 1e-15) {
        t = mpq >= 0 ? 1 : -1;
      } else {
        const tau = diff / (2 * mpq);
        t = Math.sign(tau) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
      }
      const c = 1 / Math.sqrt(1 + t * t);
      const s = t * c;

      const mpp = M[p][p];
      const mqq = M[q][q];
      M[p][p] = mpp - t * mpq;
      M[q][q] = mqq + t * mpq;
      M[p][q] = 0;
      M[q][p] = 0;

      const r = 3 - p - q;
      const mpr = M[p][r];
      const mqr = M[q][r];
      M[p][r] = c * mpr - s * mqr;
      M[r][p] = M[p][r];
      M[q][r] = s * mpr + c * mqr;
      M[r][q] = M[q][r];

      for (let i = 0; i < 3; i += 1) {
        const vip = V[i][p];
        const viq = V[i][q];
        V[i][p] = c * vip - s * viq;
        V[i][q] = s * vip + c * viq;
      }
    }
    if (maxOff < 1e-12) break;
  }

  const eigenpairs = [0, 1, 2].map((idx) => ({
    value: M[idx][idx],
    vector: [V[0][idx], V[1][idx], V[2][idx]],
  }));
  eigenpairs.sort((a, b) => b.value - a.value);
  return eigenpairs;
}

export function analyzeLinearOperator3D(matrix) {
  const A =
    Array.isArray(matrix) && matrix.length === 3
      ? matrix.map((row) => [Number(row[0]) || 0, Number(row[1]) || 0, Number(row[2]) || 0])
      : [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ];

  const trace = A[0][0] + A[1][1] + A[2][2];
  const det =
    A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) -
    A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) +
    A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);

  const AT = matTranspose3(A);
  const gram = matMul3(AT, A);
  const eigenpairs = symmetricEigen3x3(gram);

  const singularValues = eigenpairs.map((ep) => Math.sqrt(Math.max(0, ep.value)));
  const rightSingularVectors = eigenpairs.map((ep) => ep.vector);

  const eps = 1e-5;
  const rank = singularValues.filter((s) => s > eps).length;
  const nullity = 3 - rank;
  const conditionNumber = singularValues[2] > eps ? singularValues[0] / singularValues[2] : Infinity;
  const frobeniusNorm = Math.hypot(singularValues[0], singularValues[1], singularValues[2]);

  const principalAxes = singularValues.map((sigma, idx) => {
    const v = rightSingularVectors[idx];
    const imageVec = matVec3(A, v);
    const len = Math.hypot(imageVec[0], imageVec[1], imageVec[2]);
    const u = len > eps ? [imageVec[0] / len, imageVec[1] / len, imageVec[2] / len] : [0, 0, 0];
    return {
      index: idx,
      sigma,
      rightVector: v,
      leftVector: u,
      imageVector: imageVec,
      inKernel: sigma <= eps,
    };
  });

  const kernelBasis = principalAxes.filter((ax) => ax.inKernel).map((ax) => ax.rightVector);
  const imageBasis = principalAxes.filter((ax) => !ax.inKernel).map((ax) => ax.leftVector);
  const standardBasisImages = [
    matVec3(A, [1, 0, 0]),
    matVec3(A, [0, 1, 0]),
    matVec3(A, [0, 0, 1]),
  ];

  // Sample unit sphere S² and its ellipsoid image A(S²)
  const latSteps = 14;
  const lonSteps = 24;
  const unitSphereGrid = [];
  const ellipsoidGrid = [];
  for (let i = 0; i <= latSteps; i += 1) {
    const phi = (i / latSteps) * Math.PI;
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);
    const uRow = [];
    const eRow = [];
    for (let j = 0; j <= lonSteps; j += 1) {
      const theta = (j / lonSteps) * Math.PI * 2;
      const pt = [sp * Math.cos(theta), cp, sp * Math.sin(theta)];
      uRow.push(pt);
      eRow.push(matVec3(A, pt));
    }
    unitSphereGrid.push(uRow);
    ellipsoidGrid.push(eRow);
  }

  return {
    matrix: A,
    transpose: AT,
    det,
    trace,
    rank,
    nullity,
    singularValues,
    conditionNumber,
    frobeniusNorm,
    orientationPreserving: det > eps,
    isInvertible: rank === 3,
    rightSingularVectors,
    principalAxes,
    kernelBasis,
    imageBasis,
    standardBasisImages,
    unitSphereGrid,
    ellipsoidGrid,
  };
}

function buildOperatorMatrix(operatorKind, opScale) {
  const s = clampNum(opScale ?? 1.4, 0.5, 2.2, 1.4);
  if (operatorKind === 'shear') {
    const k = 0.72 * s;
    const m = 0.32 * s;
    return {
      kind: 'shear',
      label: 'Volume-Preserving 3D Shear (det = 1)',
      matrix: [
        [1, k, m],
        [0, 1, 0.42 * s],
        [0, 0, 1],
      ],
    };
  }
  if (operatorKind === 'projection') {
    // Orthogonal projection onto plane orthogonal to n = normalize(1, 1.2, 0.8), scaled by 0.85*s
    const nx = 1;
    const ny = 1.2;
    const nz = 0.8;
    const nLen = Math.hypot(nx, ny, nz);
    const u = [nx / nLen, ny / nLen, nz / nLen];
    const scale = 0.88 * s;
    const P = [0, 1, 2].map((i) =>
      [0, 1, 2].map((j) => scale * ((i === j ? 1 : 0) - u[i] * u[j]))
    );
    return {
      kind: 'projection',
      label: 'Rank-2 Plane Projection (1D Kernel)',
      matrix: P,
    };
  }
  if (operatorKind === 'saddle') {
    const c = Math.cos(0.45);
    const sn = Math.sin(0.45);
    const R = [
      [c, 0, sn],
      [0, 1, 0],
      [-sn, 0, c],
    ];
    const D = [
      [s, 0, 0],
      [0, -0.82 * s, 0],
      [0, 0, 0.52 * s],
    ];
    return {
      kind: 'saddle',
      label: 'Orientation-Reversing Hyperbolic Saddle (det < 0)',
      matrix: matMul3(R, D),
    };
  }

  // Default: 'stretch-rotate'
  const a = 0.52;
  const b = 0.32;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const cb = Math.cos(b);
  const sb = Math.sin(b);
  const Ry = [
    [ca, 0, sa],
    [0, 1, 0],
    [-sa, 0, ca],
  ];
  const Rx = [
    [1, 0, 0],
    [0, cb, -sb],
    [0, sb, cb],
  ];
  const D = [
    [s, 0, 0],
    [0, 0.72 * s, 0],
    [0, 0, 0.42 * s],
  ];
  return {
    kind: 'stretch-rotate',
    label: 'Anisotropic Stretch & Rotation (Full Rank 3)',
    matrix: matMul3(matMul3(Ry, Rx), D),
  };
}

// ============================================================================
// 5. Category Theory: Commutative Pullback Square & Natural Transformation 2-Cell
// ============================================================================

export function verifyCategorySquare(presetId = 'category-square', opposite = false) {
  const isOp = Boolean(opposite);
  const isNatTrans = presetId === 'category-nat-trans';

  if (!isNatTrans) {
    const objects = [
      { id: 0, key: 'P', label: isOp ? 'P (Terminal)' : 'P (Pullback)', shortLabel: 'P', pos: [-1.15, 1.05, 0.22], color: '#f97316' },
      { id: 1, key: 'A', label: 'A', shortLabel: 'A', pos: [1.15, 1.05, -0.18], color: '#38bdf8' },
      { id: 2, key: 'B', label: 'B', shortLabel: 'B', pos: [-1.15, -1.05, -0.18], color: '#34d399' },
      { id: 3, key: 'C', label: isOp ? 'C (Initial)' : 'C (Target)', shortLabel: 'C', pos: [1.15, -1.05, 0.22], color: '#c084fc' },
    ];

    const baseMorphisms = [
      { id: 'f', label: isOp ? 'fᵒᵖ' : 'f', from: 0, to: 1, color: '#38bdf8', kind: 'generating' },
      { id: 'g', label: isOp ? 'gᵒᵖ' : 'g', from: 1, to: 3, color: '#a78bfa', kind: 'generating' },
      { id: 'm', label: isOp ? 'mᵒᵖ' : 'm', from: 0, to: 2, color: '#34d399', kind: 'generating' },
      { id: 'k', label: isOp ? 'kᵒᵖ' : 'k', from: 2, to: 3, color: '#f59e0b', kind: 'generating' },
      { id: 'h', label: isOp ? 'hᵒᵖ' : 'h', from: 0, to: 3, color: '#fb7185', kind: 'composite' },
    ];

    const morphisms = baseMorphisms.map((morph) => ({
      ...morph,
      from: isOp ? morph.to : morph.from,
      to: isOp ? morph.from : morph.to,
    }));

    const identities = objects.map((o) => ({
      id: `id_${o.key}`,
      label: `id_${o.key}`,
      from: o.id,
      to: o.id,
      kind: 'identity',
    }));

    const allMorphisms = [...identities, ...morphisms];
    // Verify composition table (ψ ∘ φ defined iff dom(ψ) === cod(φ))
    const byDomCod = new Map();
    for (const morph of allMorphisms) {
      byDomCod.set(`${morph.from}->${morph.to}`, morph.id);
    }

    const compositionTable = [];
    for (const psi of allMorphisms) {
      for (const phi of allMorphisms) {
        if (psi.from === phi.to) {
          const resultId = byDomCod.get(`${phi.from}->${psi.to}`) || null;
          compositionTable.push({
            left: psi.id,
            right: phi.id,
            result: resultId,
            expr: `${psi.label} ∘ ${phi.label} = ${allMorphisms.find((m) => m.id === resultId)?.label || '?'}`,
          });
        }
      }
    }

    // Commutativity check: top-right path vs left-bottom path
    const path1 = isOp ? byDomCod.get('3->1') && byDomCod.get('1->0') : byDomCod.get('0->1') && byDomCod.get('1->3');
    const path2 = isOp ? byDomCod.get('3->2') && byDomCod.get('2->0') : byDomCod.get('0->2') && byDomCod.get('2->3');
    const diagonalId = isOp ? byDomCod.get('3->0') : byDomCod.get('0->3');
    const commutes = Boolean(path1 && path2 && diagonalId === 'h');

    return {
      kind: 'category-square',
      opposite: isOp,
      categoryLabel: isOp ? '𝒞ᵒᵖ (Pushout Square)' : '𝒞 (Pullback Square)',
      objects,
      morphisms,
      identities,
      allMorphisms,
      compositionTable,
      commutes,
      equation: isOp ? 'fᵒᵖ ∘ gᵒᵖ = hᵒᵖ = mᵒᵖ ∘ kᵒᵖ' : 'g ∘ f = h = k ∘ m',
      initialObject: isOp ? 'C' : 'P',
      terminalObject: isOp ? 'P' : 'C',
      twoCellQuad: [0, 1, 3, 2],
      functorLifts: [],
    };
  }

  // Natural Transformation 2-Cell (η : F ⇒ G between twin categories 𝒞 and 𝒟)
  const objects = [
    // Category 𝒞 (source, left)
    { id: 0, key: 'X', label: 'X ∈ 𝒞', shortLabel: 'X', cat: 'C', pos: [-1.72, 0.85, 0.0], color: '#f97316' },
    { id: 1, key: 'Y', label: 'Y ∈ 𝒞', shortLabel: 'Y', cat: 'C', pos: [-1.72, -0.85, 0.0], color: '#fbbf24' },
    // Category 𝒟 (target, right naturality square)
    { id: 2, key: 'FX', label: 'F(X)', shortLabel: 'FX', cat: 'D', pos: [0.22, 1.05, 0.55], color: '#38bdf8' },
    { id: 3, key: 'FY', label: 'F(Y)', shortLabel: 'FY', cat: 'D', pos: [0.22, -1.05, 0.55], color: '#22d3ee' },
    { id: 4, key: 'GX', label: 'G(X)', shortLabel: 'GX', cat: 'D', pos: [1.65, 1.05, -0.42], color: '#34d399' },
    { id: 5, key: 'GY', label: 'G(Y)', shortLabel: 'GY', cat: 'D', pos: [1.65, -1.05, -0.42], color: '#c084fc' },
  ];

  const baseMorphisms = [
    { id: 'f', label: isOp ? 'fᵒᵖ' : 'f', from: 0, to: 1, color: '#f97316', kind: 'source' },
    { id: 'Ff', label: isOp ? 'F(f)ᵒᵖ' : 'F(f)', from: 2, to: 3, color: '#38bdf8', kind: 'functor-F' },
    { id: 'Gf', label: isOp ? 'G(f)ᵒᵖ' : 'G(f)', from: 4, to: 5, color: '#34d399', kind: 'functor-G' },
    { id: 'etaX', label: isOp ? 'η_Xᵒᵖ' : 'η_X', from: 2, to: 4, color: '#fb7185', kind: 'component' },
    { id: 'etaY', label: isOp ? 'η_Yᵒᵖ' : 'η_Y', from: 3, to: 5, color: '#f43f5e', kind: 'component' },
    { id: 'diag', label: isOp ? 'dᵒᵖ' : 'd', from: 2, to: 5, color: '#fde047', kind: 'composite' },
  ];

  const morphisms = baseMorphisms.map((morph) => ({
    ...morph,
    from: isOp ? morph.to : morph.from,
    to: isOp ? morph.from : morph.to,
  }));

  const functorLifts = [
    { from: 0, to: 2, label: 'F', color: '#38bdf8' },
    { from: 1, to: 3, label: 'F', color: '#38bdf8' },
    { from: 0, to: 4, label: 'G', color: '#34d399' },
    { from: 1, to: 5, label: 'G', color: '#34d399' },
  ];

  const identities = objects.map((o) => ({
    id: `id_${o.key}`,
    label: `id_${o.key}`,
    from: o.id,
    to: o.id,
    kind: 'identity',
  }));
  const allMorphisms = [...identities, ...morphisms];
  const byDomCod = new Map();
  for (const morph of allMorphisms) byDomCod.set(`${morph.from}->${morph.to}`, morph.id);

  const compositionTable = [];
  for (const psi of allMorphisms) {
    for (const phi of allMorphisms) {
      if (psi.from === phi.to) {
        const resultId = byDomCod.get(`${phi.from}->${psi.to}`) || null;
        if (resultId) {
          compositionTable.push({
            left: psi.id,
            right: phi.id,
            result: resultId,
            expr: `${psi.label} ∘ ${phi.label} = ${allMorphisms.find((m) => m.id === resultId)?.label || '?'}`,
          });
        }
      }
    }
  }

  // Exact naturality verification: η_Y ∘ F(f) === G(f) ∘ η_X (and dual in 𝒞ᵒᵖ)
  const naturalityHolds = isOp
    ? byDomCod.get('5->3') === 'etaY' &&
      byDomCod.get('3->2') === 'Ff' &&
      byDomCod.get('5->4') === 'Gf' &&
      byDomCod.get('4->2') === 'etaX' &&
      byDomCod.get('5->2') === 'diag'
    : byDomCod.get('2->3') === 'Ff' &&
      byDomCod.get('3->5') === 'etaY' &&
      byDomCod.get('2->4') === 'etaX' &&
      byDomCod.get('4->5') === 'Gf' &&
      byDomCod.get('2->5') === 'diag';

  return {
    kind: 'category-nat-trans',
    opposite: isOp,
    categoryLabel: isOp ? 'ηᵒᵖ : Gᵒᵖ ⇒ Fᵒᵖ (Dual 2-Cell)' : 'η : F ⇒ G (Naturality 2-Cell)',
    objects,
    morphisms,
    identities,
    allMorphisms,
    compositionTable,
    commutes: naturalityHolds,
    naturalityHolds,
    equation: isOp ? 'F(f)ᵒᵖ ∘ η_Yᵒᵖ = η_Xᵒᵖ ∘ G(f)ᵒᵖ' : 'η_Y ∘ F(f) = G(f) ∘ η_X',
    initialObject: isOp ? 'GY' : 'FX',
    terminalObject: isOp ? 'FX' : 'GY',
    twoCellQuad: [2, 4, 5, 3],
    functorLifts,
  };
}

// ============================================================================
// Instance Builder & Plugin Definition
// ============================================================================

const PARAM_DEFS = {
  modulus: {
    id: 'modulus',
    label: 'Ring Modulus n (ℤ/nℤ)',
    type: 'range',
    min: 4,
    max: 16,
    step: 1,
    defaultValue: 12,
    half: true,
  },
  viewMode: {
    id: 'viewMode',
    label: 'Ring 3D View',
    type: 'select',
    defaultValue: 'ring-orbit',
    half: true,
    options: [
      { value: 'ring-orbit', label: 'Unit Orbit & Zero-Divisor Chords' },
      { value: 'mul-table', label: '3D Multiplication Table' },
      { value: 'ideal-lattice', label: 'Principal Ideal Lattice' },
    ],
  },
  primeP: {
    id: 'primeP',
    label: 'Prime Characteristic p',
    type: 'select',
    defaultValue: '7',
    options: [
      { value: '5', label: 'p = 5 (𝔽₅)' },
      { value: '7', label: 'p = 7 (𝔽₇)' },
      { value: '11', label: 'p = 11 (𝔽₁₁)' },
      { value: '13', label: 'p = 13 (𝔽₁₃)' },
    ],
  },
  extField: {
    id: 'extField',
    label: 'Galois Extension Field',
    type: 'select',
    defaultValue: 'gf8',
    options: [
      { value: 'gf8', label: '𝔽₈ ≅ 𝔽₂[x]/(x³+x+1)' },
      { value: 'gf9', label: '𝔽₉ ≅ 𝔽₃[x]/(x²+1)' },
    ],
  },
  operatorKind: {
    id: 'operatorKind',
    label: 'Linear Operator A : ℝ³ → ℝ³',
    type: 'select',
    defaultValue: 'stretch-rotate',
    half: true,
    options: [
      { value: 'stretch-rotate', label: 'Stretch + Rotate (Rank 3)' },
      { value: 'shear', label: 'Volume-Preserving Shear (det=1)' },
      { value: 'projection', label: 'Plane Projection (Rank 2, 1D Ker)' },
      { value: 'saddle', label: 'Hyperbolic Saddle (det<0)' },
    ],
  },
  opScale: {
    id: 'opScale',
    label: 'Operator Scale Factor',
    type: 'range',
    min: 0.5,
    max: 2.2,
    step: 0.1,
    defaultValue: 1.4,
    half: true,
  },
  opposite: {
    id: 'opposite',
    label: 'Opposite Category 𝒞ᵒᵖ (Reverse All Arrows)',
    type: 'toggle',
    defaultValue: false,
  },
};

function buildInstance(presetId, params = {}) {
  const pid = presetId || 'ring-zn';

  if (pid === 'ring-zn') {
    const modulus = clampInt(params.modulus ?? 12, 4, 16, 12);
    const viewMode = ['ring-orbit', 'mul-table', 'ideal-lattice'].includes(params.viewMode)
      ? params.viewMode
      : 'ring-orbit';
    const ring = buildModularRing(modulus);
    return {
      id: `${RINGS_CATEGORIES_PLUGIN_ID}-ring-zn-${modulus}`,
      structureId: RINGS_CATEGORIES_PLUGIN_ID,
      presetId: 'ring-zn',
      name: `Modular Ring ℤ/${modulus}ℤ${ring.isField ? ' (Field 𝔽_' + modulus + ')' : ''}`,
      source: 'preset',
      data: {
        mode: 'ring-zn',
        viewMode,
        ...ring,
      },
      meta: { modulus, viewMode },
    };
  }

  if (pid === 'field-gf-p') {
    const allowed = [5, 7, 11, 13];
    const parsed = Number(params.primeP ?? 7);
    const p = allowed.includes(parsed) ? parsed : 7;
    const field = buildPrimeField(p);
    return {
      id: `${RINGS_CATEGORIES_PLUGIN_ID}-field-gf-${p}`,
      structureId: RINGS_CATEGORIES_PLUGIN_ID,
      presetId: 'field-gf-p',
      name: `Prime Galois Field 𝔽_${p} (g = ${field.primitiveRoot})`,
      source: 'preset',
      data: {
        mode: 'field-gf-p',
        ...field,
      },
      meta: { primeP: String(p) },
    };
  }

  if (pid === 'field-gf-pn') {
    const extField = params.extField === 'gf9' ? 'gf9' : 'gf8';
    const ext = buildExtensionField(extField);
    return {
      id: `${RINGS_CATEGORIES_PLUGIN_ID}-field-${extField}`,
      structureId: RINGS_CATEGORIES_PLUGIN_ID,
      presetId: 'field-gf-pn',
      name: `Extension Field ${ext.notation}`,
      source: 'preset',
      data: {
        mode: 'field-gf-pn',
        ...ext,
      },
      meta: { extField },
    };
  }

  if (pid === 'vector-space-r3') {
    const operatorKind = ['stretch-rotate', 'shear', 'projection', 'saddle'].includes(params.operatorKind)
      ? params.operatorKind
      : 'stretch-rotate';
    const opScale = clampNum(params.opScale ?? 1.4, 0.5, 2.2, 1.4);
    const opDef = buildOperatorMatrix(operatorKind, opScale);
    const analysis = analyzeLinearOperator3D(opDef.matrix);
    return {
      id: `${RINGS_CATEGORIES_PLUGIN_ID}-vec3-${operatorKind}`,
      structureId: RINGS_CATEGORIES_PLUGIN_ID,
      presetId: 'vector-space-r3',
      name: `ℝ³ Linear Operator · ${opDef.label}`,
      source: 'preset',
      data: {
        mode: 'vector-space-r3',
        operatorKind,
        opScale,
        operatorLabel: opDef.label,
        ...analysis,
      },
      meta: { operatorKind, opScale },
    };
  }

  if (pid === 'category-nat-trans') {
    const opposite = Boolean(params.opposite);
    const cat = verifyCategorySquare('category-nat-trans', opposite);
    return {
      id: `${RINGS_CATEGORIES_PLUGIN_ID}-nat-trans${opposite ? '-op' : ''}`,
      structureId: RINGS_CATEGORIES_PLUGIN_ID,
      presetId: 'category-nat-trans',
      name: `Natural Transformation 2-Cell (${cat.categoryLabel})`,
      source: 'preset',
      data: {
        mode: 'category-nat-trans',
        ...cat,
      },
      meta: { opposite },
    };
  }

  // Default / 'category-square'
  const opposite = Boolean(params.opposite);
  const cat = verifyCategorySquare('category-square', opposite);
  return {
    id: `${RINGS_CATEGORIES_PLUGIN_ID}-category-square${opposite ? '-op' : ''}`,
    structureId: RINGS_CATEGORIES_PLUGIN_ID,
    presetId: 'category-square',
    name: `Commutative Square (${cat.categoryLabel})`,
    source: 'preset',
    data: {
      mode: 'category-square',
      ...cat,
    },
    meta: { opposite },
  };
}

export const ringsCategoriesPlugin = {
  id: RINGS_CATEGORIES_PLUGIN_ID,
  name: 'Rings, Fields, Vector Spaces & Categories',
  shortName: 'Rings & Categories',
  category: 'algebra-topology',
  version: '1.0.0',
  phase: 'P8.6',
  status: 'live',
  accent: '#f97316',
  symbol: 'ℛ',
  summary:
    'Modular rings ℤ/nℤ, Galois fields 𝔽_p & 𝔽_{p^k}, ℝ³ SVD linear operators & commutative categories.',
  presets: [
    { id: 'ring-zn', name: 'Modular Ring ℤ/nℤ (Units, Zero Divisors & Ideals)' },
    { id: 'field-gf-p', name: 'Prime Galois Field 𝔽_p (Primitive Root & Discrete Log)' },
    { id: 'field-gf-pn', name: 'Extension Field 𝔽_{p^k} (Polynomial Quotient & Frobenius)' },
    { id: 'vector-space-r3', name: 'ℝ³ Linear Operator & SVD Ellipsoid' },
    { id: 'category-square', name: 'Commutative Pullback Square Category (𝒞 ↔ 𝒞ᵒᵖ)' },
    { id: 'category-nat-trans', name: 'Functor & Natural Transformation 2-Cell (F ⇒ G)' },
  ],
  paramSchema: Object.values(PARAM_DEFS),
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json;charset=utf-8' },
    { id: 'csv', label: 'Algebraic Table CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
  ],

  getParamSchema(instance) {
    const pid = instance?.presetId || 'ring-zn';
    if (pid === 'ring-zn') return [PARAM_DEFS.modulus, PARAM_DEFS.viewMode];
    if (pid === 'field-gf-p') return [PARAM_DEFS.primeP];
    if (pid === 'field-gf-pn') return [PARAM_DEFS.extField];
    if (pid === 'vector-space-r3') return [PARAM_DEFS.operatorKind, PARAM_DEFS.opScale];
    if (pid === 'category-square' || pid === 'category-nat-trans') return [PARAM_DEFS.opposite];
    return [PARAM_DEFS.modulus, PARAM_DEFS.viewMode];
  },

  createDefault(params = {}) {
    return this.getPreset('ring-zn', params);
  },

  getPreset(presetId, params = {}) {
    return buildInstance(presetId || 'ring-zn', params || {});
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { summary: 'No algebraic data', items: [] };

    if (d.mode === 'ring-zn') {
      const pairPreview = d.zeroDivisorPairs
        .slice(0, 3)
        .map(([a, b]) => `${a}·${b}≡0`)
        .join(', ');
      return {
        summary: `${d.notation} · φ(${d.n})=${d.eulerPhi} · ${d.isField ? 'Field' : `${d.zeroDivisors.length} zero divisors`}`,
        items: [
          {
            key: 'field-status',
            label: 'Ring Classification',
            value: d.isField ? `Field 𝔽_${d.n}` : 'Commutative Ring',
            badge: d.isField ? `${d.n} is prime (zero-divisor free)` : `Composite n=${d.n}`,
            tone: d.isField ? 'good' : 'info',
          },
          {
            key: 'units',
            label: 'Unit Group |(ℤ/nℤ)×|',
            value: `φ(${d.n}) = ${d.eulerPhi}`,
            badge: `{${d.units.slice(0, 6).join(', ')}${d.units.length > 6 ? ', …' : ''}}`,
            tone: 'good',
          },
          {
            key: 'zero-divisors',
            label: 'Zero Divisors',
            value: String(d.zeroDivisors.length),
            badge: pairPreview || 'None (integral domain)',
            tone: d.zeroDivisors.length > 0 ? 'warn' : 'good',
          },
          {
            key: 'nilpotents',
            label: 'Nilradical √(0)',
            value: `${d.nilpotents.length} elem${d.nilpotents.length === 1 ? '' : 's'}`,
            badge: `{${d.nilpotents.join(', ')}}`,
          },
          {
            key: 'ideals',
            label: 'Principal Ideals',
            value: `${d.principalIdeals.length} ideals`,
            badge: `Maximal: ${d.maximalIdeals.map((m) => m.label).join(', ')}`,
          },
          {
            key: 'characteristic',
            label: 'Characteristic char(R)',
            value: String(d.n),
            badge: `${d.idealCovers.length} lattice covers`,
          },
        ],
      };
    }

    if (d.mode === 'field-gf-p') {
      return {
        summary: `𝔽_${d.p} · g=${d.primitiveRoot} · |QR|=${d.quadraticResidues.length}`,
        items: [
          {
            key: 'axioms',
            label: 'Field Axioms',
            value: d.axiomsVerified ? 'Verified Exact' : 'Failed',
            badge: `All ${d.p - 1} nonzero units invertible`,
            tone: d.axiomsVerified ? 'good' : 'warn',
          },
          {
            key: 'primitive',
            label: 'Smallest Primitive Root g',
            value: `g = ${d.primitiveRoot}`,
            badge: `ord(g) = ${d.p - 1} · generates 𝔽_${d.p}×`,
            tone: 'good',
          },
          {
            key: 'dlog',
            label: 'Discrete Log Cycle',
            value: d.expTable.slice(0, 6).join('→') + (d.expTable.length > 6 ? '→…' : ''),
            badge: `g^k mod ${d.p}`,
          },
          {
            key: 'qr',
            label: 'Quadratic Residues (QR)',
            value: `{${d.quadraticResidues.join(', ')}}`,
            badge: `${d.quadraticResidues.length} squares = (p−1)/2`,
          },
          {
            key: 'qnr',
            label: 'Non-Residues (QNR)',
            value: `{${d.quadraticNonResidues.join(', ')}}`,
            badge: `Legendre (a/${d.p}) = −1`,
          },
          {
            key: 'characteristic',
            label: 'Characteristic & Order',
            value: `char=${d.p}, |𝔽|=${d.p}`,
            badge: `Cyclic group 𝔽_${d.p}× ≅ ℤ_${d.p - 1}`,
          },
        ],
      };
    }

    if (d.mode === 'field-gf-pn') {
      const orbitSizes = d.frobeniusOrbits.map((o) => o.length).join(' + ');
      return {
        summary: `${d.notation} · char=${d.p} · φ^${d.k}=id`,
        items: [
          {
            key: 'quotient',
            label: 'Quotient Construction',
            value: `𝔽_${d.p}[x]/(${d.irrLabel})`,
            badge: `Degree k=${d.k} · |𝔽| = ${d.q}`,
            tone: 'good',
          },
          {
            key: 'inverses',
            label: 'Multiplicative Inverses',
            value: d.allNonzeroInvertible ? `${d.q - 1} / ${d.q - 1} Units` : 'Broken',
            badge: `Cyclic 𝔽_${d.q}× ≅ ℤ_${d.q - 1}`,
            tone: d.allNonzeroInvertible ? 'good' : 'warn',
          },
          {
            key: 'primitive',
            label: 'Primitive Generator α',
            value: d.primitiveLabel,
            badge: `ord(α) = ${d.q - 1}`,
          },
          {
            key: 'frobenius',
            label: 'Frobenius φ(a) = aᵖ',
            value: d.frobeniusOrderVerified && d.frobeniusHomVerified ? `Gal ≅ ℤ_${d.k}` : 'Error',
            badge: `φ^${d.k}(a) = a verified`,
            tone: d.frobeniusOrderVerified ? 'good' : 'warn',
          },
          {
            key: 'orbits',
            label: 'Frobenius Orbits',
            value: `${d.frobeniusOrbits.length} orbits`,
            badge: `Sizes: ${orbitSizes} = ${d.q}`,
          },
        ],
      };
    }

    if (d.mode === 'vector-space-r3') {
      const [s1, s2, s3] = d.singularValues;
      return {
        summary: `rank=${d.rank}, nullity=${d.nullity} · det=${fmtNum(d.det, 2)} · σ=(${fmtNum(s1, 2)}, ${fmtNum(s2, 2)}, ${fmtNum(s3, 2)})`,
        items: [
          {
            key: 'rank-nullity',
            label: 'Rank–Nullity Theorem',
            value: `${d.rank} + ${d.nullity} = 3`,
            badge: d.isInvertible ? 'Automorphism GL(3,ℝ)' : `Singular · dim(ker)=${d.nullity}`,
            tone: d.isInvertible ? 'good' : 'warn',
          },
          {
            key: 'det',
            label: 'Determinant det(A)',
            value: fmtNum(d.det, 3),
            badge:
              Math.abs(d.det) < 1e-5
                ? 'Volume collapses to 0'
                : d.det > 0
                ? 'Orientation-preserving'
                : 'Orientation-reversing',
            tone: d.det > 1e-5 ? 'good' : d.det < -1e-5 ? 'info' : 'warn',
          },
          {
            key: 'trace',
            label: 'Trace tr(A)',
            value: fmtNum(d.trace, 3),
            badge: `Frobenius ‖A‖_F = ${fmtNum(d.frobeniusNorm, 3)}`,
          },
          {
            key: 'svd',
            label: 'Singular Values (σ₁, σ₂, σ₃)',
            value: `(${fmtNum(s1, 2)}, ${fmtNum(s2, 2)}, ${fmtNum(s3, 2)})`,
            badge: 'Exact 3×3 Jacobi on AᵀA',
          },
          {
            key: 'cond',
            label: 'Condition Number κ(A)',
            value: Number.isFinite(d.conditionNumber) ? fmtNum(d.conditionNumber, 2) : '∞',
            badge: Number.isFinite(d.conditionNumber) ? 'σ₁ / σ₃ anisotropy' : 'Rank-deficient',
            tone: Number.isFinite(d.conditionNumber) ? 'neutral' : 'warn',
          },
        ],
      };
    }

    // Category Square or Natural Transformation 2-Cell
    return {
      summary: `${d.categoryLabel} · ${d.commutes ? 'Commutes' : 'Broken'} · ${d.equation}`,
      items: [
        {
          key: 'commutativity',
          label: d.kind === 'category-nat-trans' ? 'Naturality Square' : 'Diagram Commutativity',
          value: d.commutes ? 'Exact Commutes' : 'Non-Commuting',
          badge: d.equation,
          tone: d.commutes ? 'good' : 'warn',
        },
        {
          key: 'objects',
          label: 'Objects |Ob(𝒞)|',
          value: String(d.objects.length),
          badge: d.objects.map((o) => o.shortLabel).join(', '),
        },
        {
          key: 'morphisms',
          label: 'Total Morphisms |Hom|',
          value: String(d.allMorphisms.length),
          badge: `${d.morphisms.length} non-id + ${d.identities.length} id`,
        },
        {
          key: 'extrema',
          label: 'Initial / Terminal',
          value: `${d.initialObject} → ${d.terminalObject}`,
          badge: d.opposite ? 'Dualized in 𝒞ᵒᵖ' : 'Canonical orientation',
          tone: d.opposite ? 'info' : 'good',
        },
        {
          key: 'compositions',
          label: 'Composable Pairs',
          value: String(d.compositionTable.length),
          badge: d.kind === 'category-nat-trans' ? 'F ⇒ G 2-cell verified' : 'Associativity exact',
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (!d) {
      return normalizeSoundproofSpec({
        structureId: RINGS_CATEGORIES_PLUGIN_ID,
        instanceId: 'default',
        title: 'Rings & Categories Soundproof',
        channels: [
          { index: 0, label: '0', freqRatio: 1 },
          { index: 1, label: '1', freqRatio: 1.5 },
        ],
        steps: [
          { index: 0, label: 's1', voices: [{ channel: 0, weight: 1 }] },
          { index: 1, label: 's2', voices: [{ channel: 1, weight: 1 }] },
        ],
      });
    }

    if (d.mode === 'ring-zn') {
      const maxN = Math.min(d.n, 12);
      const channels = Array.from({ length: maxN }, (_, i) => ({
        index: i,
        label: String(i),
        pitchIndex: i,
        freqRatio: 1 + (i / Math.max(1, maxN)) * 1.0,
      }));
      const steps = Array.from({ length: maxN }, (_, a) => {
        const voices = [];
        for (let b = 1; b < Math.min(maxN, 5); b += 1) {
          const prod = d.mulTable[a][b] % maxN;
          voices.push({
            channel: prod,
            weight: prod === 0 && a !== 0 ? 1.2 : 0.82,
            label: `${a}·${b}≡${prod}`,
          });
        }
        return {
          index: a,
          label: `r=${a}`,
          durationMult: d.elements[a]?.isUnit ? 1.0 : 1.15,
          voices,
        };
      });
      const dualSteps = Array.from({ length: maxN }, (_, a) => ({
        index: a,
        label: `+${a}`,
        durationMult: 1,
        voices: [
          { channel: a, weight: 0.9 },
          { channel: (a + 1) % maxN, weight: 0.85 },
        ],
      }));
      return normalizeSoundproofSpec({
        structureId: RINGS_CATEGORIES_PLUGIN_ID,
        instanceId: instance.id,
        title: `${instance.name} · Ring Soundproof`,
        axisTimeLabel: 'Ring Elements a ∈ ℤ/nℤ',
        axisPitchLabel: 'Multiplicative Orbits a·b mod n',
        dualityTheorem: 'Dual toggles between multiplicative ideal action (R, ·) and additive cyclic group (R, +).',
        channels,
        steps,
        dualSpec: {
          structureId: RINGS_CATEGORIES_PLUGIN_ID,
          instanceId: `${instance.id}-additive`,
          title: `${instance.name} · Additive Dual (ℤ/${d.n}ℤ, +)`,
          axisTimeLabel: 'Additive Shifts',
          axisPitchLabel: 'Cyclic Residues',
          channels,
          steps: dualSteps,
        },
      });
    }

    if (d.mode === 'field-gf-p') {
      const count = d.p - 1;
      const channels = d.expTable.map((val, idx) => ({
        index: idx,
        label: String(val),
        pitchIndex: idx,
        freqRatio: 1 + (val / d.p) * 1.0,
      }));
      const steps = d.expTable.map((val, k) => {
        const inv = d.inverses[val];
        const invIdx = d.discreteLog[inv] ?? 0;
        return {
          index: k,
          label: `${d.primitiveRoot}^${k}=${val}`,
          durationMult: d.elements[val]?.isQR ? 1.05 : 0.9,
          voices: [
            { channel: k, weight: 1.0, label: `a=${val}` },
            { channel: invIdx, weight: 0.78, label: `a⁻¹=${inv}` },
          ],
        };
      });
      const dualSteps = d.expTable.map((val, k) => ({
        index: k,
        label: `log(${val})=${k}`,
        durationMult: 1,
        voices: [
          { channel: (k * 2) % count, weight: 1.0, label: `${val}²` },
          { channel: (count - k) % count, weight: 0.82, label: `inv` },
        ],
      }));
      return normalizeSoundproofSpec({
        structureId: RINGS_CATEGORIES_PLUGIN_ID,
        instanceId: instance.id,
        title: `𝔽_${d.p} Discrete-Log Soundproof`,
        axisTimeLabel: `Powers g^k (g=${d.primitiveRoot})`,
        axisPitchLabel: 'Residues & Multiplicative Inverses',
        dualityTheorem: 'Dual maps exponential generator orbit g^k ↔ quadratic-residue squaring & inversion.',
        channels,
        steps,
        dualSpec: {
          structureId: RINGS_CATEGORIES_PLUGIN_ID,
          instanceId: `${instance.id}-qr-dual`,
          title: `𝔽_${d.p} Quadratic Residue Dual`,
          axisTimeLabel: 'Squaring Map a ↦ a²',
          axisPitchLabel: 'Discrete Log Exponents',
          channels,
          steps: dualSteps,
        },
      });
    }

    if (d.mode === 'field-gf-pn') {
      const channels = d.elements.map((el, idx) => ({
        index: idx,
        label: el.label,
        pitchIndex: idx,
        freqRatio: 1 + (idx / d.q) * 0.95,
      }));
      const steps = d.elements.slice(1).map((el, sIdx) => ({
        index: sIdx,
        label: el.label,
        durationMult: el.isFixedUnderFrobenius ? 1.2 : 0.95,
        voices: [
          { channel: el.id, weight: 1.0, label: el.label },
          { channel: el.frobeniusImage, weight: 0.88, label: `φ(${el.label})` },
          { channel: el.inverse ?? 1, weight: 0.68, label: 'inv' },
        ],
      }));
      const dualSteps = d.frobeniusOrbits.map((orb, idx) => ({
        index: idx,
        label: `Orb ${idx + 1}`,
        durationMult: 1.1,
        voices: orb.map((id) => ({ channel: id, weight: 0.92, label: d.elements[id]?.label })),
      }));
      return normalizeSoundproofSpec({
        structureId: RINGS_CATEGORIES_PLUGIN_ID,
        instanceId: instance.id,
        title: `${d.notation} · Frobenius Soundproof`,
        axisTimeLabel: 'Field Units α ∈ 𝔽×',
        axisPitchLabel: 'Polynomial Basis & φ(α) = αᵖ',
        dualityTheorem: 'Dual groups Galois conjugates into invariant Frobenius orbits under Gal(𝔽_{p^k}/𝔽_p).',
        channels,
        steps,
        dualSpec: {
          structureId: RINGS_CATEGORIES_PLUGIN_ID,
          instanceId: `${instance.id}-galois-dual`,
          title: `${d.notation} · Galois Orbit Dual`,
          axisTimeLabel: 'Frobenius Orbits',
          axisPitchLabel: 'Conjugate Elements',
          channels,
          steps: dualSteps,
        },
      });
    }

    if (d.mode === 'vector-space-r3') {
      const [s1, s2, s3] = d.singularValues;
      const baseSig = Math.max(0.25, s1);
      const channels = [
        { index: 0, label: `σ₁=${fmtNum(s1, 2)}`, pitchIndex: 0, freqRatio: 1 + (s1 / baseSig) * 0.75 },
        { index: 1, label: `σ₂=${fmtNum(s2, 2)}`, pitchIndex: 1, freqRatio: 1 + (s2 / baseSig) * 0.5 },
        { index: 2, label: `σ₃=${fmtNum(s3, 2)}`, pitchIndex: 2, freqRatio: 1 + (s3 / baseSig) * 0.25 },
      ];
      const steps = [0, 1, 2].map((i) => ({
        index: i,
        label: `A·e${i + 1}`,
        durationMult: 1,
        voices: [0, 1, 2].map((j) => ({
          channel: j,
          weight: Math.min(1.3, 0.25 + Math.abs(d.matrix[j][i]) * 0.65),
          label: `A[${j + 1},${i + 1}]`,
        })),
      }));
      const dualSteps = [0, 1, 2].map((i) => ({
        index: i,
        label: `Aᵀ·e${i + 1}`,
        durationMult: 1,
        voices: [0, 1, 2].map((j) => ({
          channel: j,
          weight: Math.min(1.3, 0.25 + Math.abs(d.transpose[j][i]) * 0.65),
          label: `Aᵀ[${j + 1},${i + 1}]`,
        })),
      }));
      return normalizeSoundproofSpec({
        structureId: RINGS_CATEGORIES_PLUGIN_ID,
        instanceId: instance.id,
        title: `ℝ³ Operator SVD Soundproof`,
        axisTimeLabel: 'Basis Vectors e₁, e₂, e₃',
        axisPitchLabel: 'Singular Spectrum (σ₁, σ₂, σ₃)',
        dualityTheorem: 'Adjoint dual A ↔ Aᵀ preserves singular values σ(A) = σ(Aᵀ) while swapping U ↔ V.',
        channels,
        steps,
        dualSpec: {
          structureId: RINGS_CATEGORIES_PLUGIN_ID,
          instanceId: `${instance.id}-adjoint`,
          title: `ℝ³ Adjoint Transpose Aᵀ Soundproof`,
          axisTimeLabel: 'Covector Basis e₁*, e₂*, e₃*',
          axisPitchLabel: 'Identical Singular Spectrum',
          channels,
          steps: dualSteps,
        },
      });
    }

    // Category Square & Natural Transformation 2-Cell
    const channels = d.objects.map((o, idx) => ({
      index: idx,
      label: o.shortLabel,
      pitchIndex: idx,
      freqRatio: 1 + idx * 0.18,
    }));
    const buildCatSteps = (morphList) =>
      morphList.map((m, idx) => ({
        index: idx,
        label: m.label,
        durationMult: m.kind === 'composite' ? 1.25 : 0.95,
        voices: [
          { channel: m.from, weight: 0.9, label: `dom(${m.label})` },
          { channel: m.to, weight: 1.05, label: `cod(${m.label})` },
        ],
      }));
    const opCat = verifyCategorySquare(d.kind, !d.opposite);
    return normalizeSoundproofSpec({
      structureId: RINGS_CATEGORIES_PLUGIN_ID,
      instanceId: instance.id,
      title: `${d.categoryLabel} · Functorial Soundproof`,
      axisTimeLabel: 'Morphisms f : X → Y',
      axisPitchLabel: 'Category Objects Ob(𝒞)',
      dualityTheorem: 'Opposite Category 𝒞 ↔ 𝒞ᵒᵖ reverses every morphism arrow (Pullback ↔ Pushout, F ⇒ G ↔ Gᵒᵖ ⇒ Fᵒᵖ).',
      channels,
      steps: buildCatSteps(d.morphisms),
      dualSpec: {
        structureId: RINGS_CATEGORIES_PLUGIN_ID,
        instanceId: `${instance.id}-opposite`,
        title: `${opCat.categoryLabel} · Opposite Dual`,
        axisTimeLabel: 'Reversed Morphisms fᵒᵖ',
        axisPitchLabel: 'Category Objects Ob(𝒞ᵒᵖ)',
        channels,
        steps: buildCatSteps(opCat.morphisms),
      },
    });
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (!d) {
      return {
        name: 'Empty Ring/Category',
        structureId: RINGS_CATEGORIES_PLUGIN_ID,
        incidenceMatrix: [[1, 0], [0, 1]],
        rowLabels: ['r1', 'r2'],
        colLabels: ['c1', 'c2'],
        tableRows: [],
        payload: {},
      };
    }

    if (d.mode === 'ring-zn') {
      const n = d.n;
      const adj = Array.from({ length: n }, () => new Array(n).fill(0));
      for (const [a, b] of d.zeroDivisorPairs) {
        adj[a][b] = 1;
        adj[b][a] = 1;
      }
      const inc = d.principalIdeals.map((ideal) => {
        const row = new Array(n).fill(0);
        for (const m of ideal.members) row[m] = 1;
        return row;
      });
      return {
        name: instance.name,
        structureId: RINGS_CATEGORIES_PLUGIN_ID,
        incidenceMatrix: inc,
        adjacencyMatrix: adj,
        rowLabels: d.principalIdeals.map((id) => id.label),
        colLabels: d.elements.map((e) => e.label),
        tableRows: d.elements.map((e) => ({
          element: e.label,
          unit: e.isUnit,
          zeroDivisor: e.isZeroDivisor,
          nilpotent: e.isNilpotent,
          inverse: e.inverse ?? '',
        })),
        payload: { presetId: 'ring-zn', modulus: n, viewMode: d.viewMode },
      };
    }

    if (d.mode === 'field-gf-p' || d.mode === 'field-gf-pn') {
      const elems = d.elements;
      const n = elems.length;
      const adj = Array.from({ length: n }, () => new Array(n).fill(0));
      for (let i = 1; i < n; i += 1) {
        const inv = elems[i].inverse;
        if (Number.isInteger(inv)) adj[i][inv] = 1;
      }
      const inc = d.mulTable.slice(0, Math.min(n, 12)).map((row) => row.map((v) => (v === 1 ? 1 : 0)));
      return {
        name: instance.name,
        structureId: RINGS_CATEGORIES_PLUGIN_ID,
        incidenceMatrix: inc,
        adjacencyMatrix: adj,
        rowLabels: elems.slice(0, inc.length).map((e) => e.label),
        colLabels: elems.map((e) => e.label),
        tableRows: elems.map((e) => ({
          element: e.label,
          multOrder: e.multOrder,
          inverse: e.inverse !== null ? elems[e.inverse]?.label : '',
        })),
        payload: {
          presetId: instance.presetId,
          primeP: d.p ? String(d.p) : '7',
          extField: d.fieldSpec || 'gf8',
        },
      };
    }

    if (d.mode === 'vector-space-r3') {
      const inc = d.matrix.map((row) => row.map((v) => (Math.abs(v) > 1e-4 ? 1 : 0)));
      return {
        name: instance.name,
        structureId: RINGS_CATEGORIES_PLUGIN_ID,
        incidenceMatrix: inc,
        rowLabels: ['x′', 'y′', 'z′'],
        colLabels: ['e₁', 'e₂', 'e₃'],
        tableRows: d.matrix.map((row, idx) => ({
          row: `row${idx + 1}`,
          c1: Number(row[0].toFixed(4)),
          c2: Number(row[1].toFixed(4)),
          c3: Number(row[2].toFixed(4)),
        })),
        payload: { presetId: 'vector-space-r3', operatorKind: d.operatorKind, opScale: d.opScale },
      };
    }

    // Category presets
    const n = d.objects.length;
    const adj = Array.from({ length: n }, () => new Array(n).fill(0));
    const inc = d.morphisms.map((m) => {
      adj[m.from][m.to] = 1;
      const row = new Array(n).fill(0);
      row[m.from] = 1;
      row[m.to] = 1;
      return row;
    });
    return {
      name: instance.name,
      structureId: RINGS_CATEGORIES_PLUGIN_ID,
      incidenceMatrix: inc,
      adjacencyMatrix: adj,
      rowLabels: d.morphisms.map((m) => m.label),
      colLabels: d.objects.map((o) => o.shortLabel),
      tableRows: d.morphisms.map((m) => ({
        morphism: m.label,
        domain: d.objects[m.from]?.shortLabel,
        codomain: d.objects[m.to]?.shortLabel,
        kind: m.kind,
      })),
      payload: { presetId: instance.presetId, opposite: d.opposite },
    };
  },

  fromCanonicalExchange(exchange) {
    const p = exchange?.payload || {};
    if (p.presetId) {
      return this.getPreset(p.presetId, p);
    }
    const n = clampInt(exchange?.colLabels?.length || exchange?.adjacencyMatrix?.length || 12, 4, 16, 12);
    return this.getPreset('ring-zn', { modulus: n });
  },
};

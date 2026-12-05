/**
 * P8.3 Pure-JS Plugin: Physical 3-Indexed 3D Data Cubes, Matrices, Spreadsheets & Tensors
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Covers:
 *   - Physical 3D Cubes (X × Y × Z) with real domain axis labels (OLAP Revenue, Atmospheric Field,
 *     RGB Color Tensor, Multi-Sheet Spreadsheet, Star-Schema Analytics, Large Parametric Tensor up to 12³)
 *   - Interactive OLAP Algebra:
 *       • Pivot (all 6 axis permutations: XYZ, XZY, YXZ, YZX, ZXY, ZYX)
 *       • Slice (lock X, Y, or Z index while ghosting the rest of the cube)
 *       • Dice (value-percentile range filter [min%, max%] isolating hotspots)
 *       • Group / Roll-Up Aggregation (collapse X, Y, or Z via SUM / AVG / MAX / MIN / COUNT)
 *   - Live CSV / TSV / JSON Tabular Upload & Paste into a real 3-indexed 3D Data Cube
 *   - Canonical Soundproof IR (X-axis time steps × Y-axis pitch channels × Z-depth intensity)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const DATA_CUBES_PLUGIN_ID = 'data-cubes';

export const PIVOT_PERMUTATIONS = Object.freeze({
  XYZ: [0, 1, 2],
  XZY: [0, 2, 1],
  YXZ: [1, 0, 2],
  YZX: [1, 2, 0],
  ZXY: [2, 0, 1],
  ZYX: [2, 1, 0],
});

const SAMPLE_CSV_TABLE = `Region,Quarter,Product,Revenue
NA,Q1,Cloud,84
NA,Q1,AI,96
NA,Q2,Cloud,91
NA,Q2,AI,118
EU,Q1,Cloud,68
EU,Q1,AI,79
EU,Q2,Cloud,74
EU,Q2,AI,95
APAC,Q1,Cloud,62
APAC,Q1,AI,88
APAC,Q2,Cloud,77
APAC,Q2,AI,112`;

function clampInt(n, lo, hi, fallback) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
}

function clampNum(n, lo, hi, fallback) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Lightweight RFC-4180-ish CSV / TSV / JSON parser (zero external deps).
 */
export function parseTabularText(text) {
  const raw = String(text || '').trim();
  if (!raw) return { headers: [], rows: [] };

  // JSON array of objects or 2D/3D array
  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.rows)
          ? parsed.rows
          : Array.isArray(parsed.data)
            ? parsed.data
            : null;
      if (list && list.length > 0 && typeof list[0] === 'object' && !Array.isArray(list[0])) {
        const headers = Object.keys(list[0]);
        const rows = list.slice(0, 2000).map((obj) => {
          const clean = {};
          for (const h of headers) clean[h] = obj[h];
          return clean;
        });
        return { headers, rows };
      }
      // 2D numeric matrix
      if (list && list.length > 0 && Array.isArray(list[0]) && !Array.isArray(list[0][0])) {
        const rows = [];
        for (let r = 0; r < list.length; r += 1) {
          for (let c = 0; c < list[r].length; c += 1) {
            rows.push({ Row: `R${r + 1}`, Col: `C${c + 1}`, Sheet: 'S1', Value: Number(list[r][c]) || 0 });
          }
        }
        return { headers: ['Row', 'Col', 'Sheet', 'Value'], rows };
      }
      // 3D numeric tensor
      if (list && list.length > 0 && Array.isArray(list[0]) && Array.isArray(list[0][0])) {
        const rows = [];
        for (let x = 0; x < list.length; x += 1) {
          for (let y = 0; y < list[x].length; y += 1) {
            for (let z = 0; z < list[x][y].length; z += 1) {
              rows.push({ X: `X${x}`, Y: `Y${y}`, Z: `Z${z}`, Value: Number(list[x][y][z]) || 0 });
            }
          }
        }
        return { headers: ['X', 'Y', 'Z', 'Value'], rows };
      }
    } catch {
      // Fall through to CSV parser
    }
  }

  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };

  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const splitRow = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitRow(lines[0]).map((h, i) => h || `Col${i + 1}`);
  const rows = [];
  for (let i = 1; i < Math.min(lines.length, 2001); i += 1) {
    const cells = splitRow(lines[i]);
    if (cells.length === 0) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      const val = cells[c] ?? '';
      const num = val !== '' && Number.isFinite(Number(val)) ? Number(val) : val;
      obj[headers[c]] = num;
    }
    rows.push(obj);
  }
  return { headers, rows };
}

/**
 * Builds a raw 3-indexed cube { axes: [xAxis, yAxis, zAxis], values: Float64Array, unit }
 * where index = (x * ny + y) * nz + z.
 */
function buildBaseCube(presetId, params = {}) {
  if (presetId === 'olap-sales-cube') {
    const xLabels = ['NA', 'EU', 'APAC', 'LATAM'];
    const yLabels = ['Q1', 'Q2', 'Q3', 'Q4'];
    const zLabels = ['Cloud', 'AI', 'Data', 'Edge'];
    const nx = xLabels.length;
    const ny = yLabels.length;
    const nz = zLabels.length;
    const values = new Array(nx * ny * nz).fill(0);
    const baseRegion = [1.25, 0.96, 1.12, 0.72];
    const baseQuarter = [0.85, 0.98, 1.07, 1.32];
    const baseProd = [1.1, 1.42, 0.92, 0.76];
    for (let x = 0; x < nx; x += 1) {
      for (let y = 0; y < ny; y += 1) {
        for (let z = 0; z < nz; z += 1) {
          const wave = 1 + 0.14 * Math.sin(x * 1.3 + y * 0.9 + z * 1.7);
          values[(x * ny + y) * nz + z] = Number((58 * baseRegion[x] * baseQuarter[y] * baseProd[z] * wave).toFixed(1));
        }
      }
    }
    return {
      title: 'OLAP Revenue Cube (Region × Quarter × Product)',
      unit: '$M',
      axes: [
        { name: 'Region', labels: xLabels },
        { name: 'Quarter', labels: yLabels },
        { name: 'Product', labels: zLabels },
      ],
      values,
      colorMode: 'thermal',
    };
  }

  if (presetId === 'weather-climate-cube') {
    const xLabels = ['60°S', '30°S', '0°Eq', '30°N', '60°N'];
    const yLabels = ['120°W', '60°W', '0°', '60°E', '120°E'];
    const zLabels = ['Surface', '2km', '5km', '10km', '16km'];
    const nx = 5;
    const ny = 5;
    const nz = 5;
    const values = new Array(nx * ny * nz).fill(0);
    for (let x = 0; x < nx; x += 1) {
      const latFactor = Math.cos(((x - 2) / 2) * 1.15);
      for (let y = 0; y < ny; y += 1) {
        const oceanWave = 3.2 * Math.sin((y / ny) * Math.PI * 2 + x * 0.6);
        for (let z = 0; z < nz; z += 1) {
          // Temperature drops with altitude (lapse rate)
          const tempC = 28 * latFactor - z * 11.5 + oceanWave;
          values[(x * ny + y) * nz + z] = Number(tempC.toFixed(1));
        }
      }
    }
    return {
      title: 'Atmospheric 3D Tensor (Lat × Lon × Altitude)',
      unit: '°C',
      axes: [
        { name: 'Latitude', labels: xLabels },
        { name: 'Longitude', labels: yLabels },
        { name: 'Altitude', labels: zLabels },
      ],
      values,
      colorMode: 'diverging',
    };
  }

  if (presetId === 'rgb-color-tensor') {
    const n = clampInt(params.tensorSize ?? 6, 3, 8, 6);
    const steps = Array.from({ length: n }, (_, i) => String(Math.round((i / (n - 1)) * 255)));
    const values = new Array(n * n * n).fill(0);
    for (let r = 0; r < n; r += 1) {
      for (let g = 0; g < n; g += 1) {
        for (let b = 0; b < n; b += 1) {
          // Store perceptual luminance 0..100 as scalar metric
          const rf = r / (n - 1);
          const gf = g / (n - 1);
          const bf = b / (n - 1);
          const lum = (0.2126 * rf + 0.7152 * gf + 0.0722 * bf) * 100;
          values[(r * n + g) * n + b] = Number(lum.toFixed(1));
        }
      }
    }
    return {
      title: `RGB Color Tensor Cube (${n}×${n}×${n} = ${n ** 3} Colors)`,
      unit: 'Lum%',
      axes: [
        { name: 'Red', labels: steps },
        { name: 'Green', labels: steps },
        { name: 'Blue', labels: steps },
      ],
      values,
      colorMode: 'rgb',
    };
  }

  if (presetId === 'matrix-spreadsheet-stack') {
    const cols = ['A', 'B', 'C', 'D', 'E', 'F'];
    const rows = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'];
    const sheets = ['Actuals', 'Forecast', 'Variance'];
    const nx = cols.length;
    const ny = rows.length;
    const nz = sheets.length;
    const values = new Array(nx * ny * nz).fill(0);
    for (let x = 0; x < nx; x += 1) {
      for (let y = 0; y < ny; y += 1) {
        const actual = Math.round(25 + (x + 1) * 11 + (y + 1) * 7 + Math.sin(x * 1.4 - y) * 14);
        const forecast = Math.round(24 + (x + 1) * 10.5 + (y + 1) * 7.2);
        const variance = actual - forecast;
        values[(x * ny + y) * nz + 0] = actual;
        values[(x * ny + y) * nz + 1] = forecast;
        values[(x * ny + y) * nz + 2] = variance;
      }
    }
    return {
      title: '3D Multi-Sheet Spreadsheet (Cols × Rows × Tabs)',
      unit: 'pts',
      axes: [
        { name: 'Column', labels: cols },
        { name: 'Row', labels: rows },
        { name: 'Sheet', labels: sheets },
      ],
      values,
      colorMode: 'thermal',
    };
  }

  if (presetId === 'sql-star-schema-cube') {
    const cohorts = ['2022', '2023', '2024', '2025', '2026'];
    const channels = ['Organic', 'Docs', 'GitHub', 'Direct'];
    const metrics = ['Users', 'Sessions', 'Retention', 'NPS'];
    const nx = cohorts.length;
    const ny = channels.length;
    const nz = metrics.length;
    const values = new Array(nx * ny * nz).fill(0);
    for (let x = 0; x < nx; x += 1) {
      for (let y = 0; y < ny; y += 1) {
        for (let z = 0; z < nz; z += 1) {
          const growth = 1 + x * 0.24;
          const chanMult = [1.2, 0.95, 1.35, 0.88][y];
          const metBase = [42, 68, 56, 74][z];
          values[(x * ny + y) * nz + z] = Number((metBase * growth * chanMult * (0.9 + 0.12 * Math.cos(x + y * 2 + z))).toFixed(1));
        }
      }
    }
    return {
      title: 'Warehouse Star-Schema Cube (Cohort × Channel × Metric)',
      unit: 'idx',
      axes: [
        { name: 'Cohort', labels: cohorts },
        { name: 'Channel', labels: channels },
        { name: 'Metric', labels: metrics },
      ],
      values,
      colorMode: 'viridis',
    };
  }

  if (presetId === 'large-tensor-field') {
    const nx = clampInt(params.tensorSize ?? 8, 3, 12, 8);
    const ny = nx;
    const nz = nx;
    const fieldMode = String(params.fieldMode || 'harmonic');
    const labels = Array.from({ length: nx }, (_, i) => String(i));
    const values = new Array(nx * ny * nz).fill(0);
    const mid = (nx - 1) / 2;
    for (let x = 0; x < nx; x += 1) {
      for (let y = 0; y < ny; y += 1) {
        for (let z = 0; z < nz; z += 1) {
          const dx = (x - mid) / Math.max(1, mid);
          const dy = (y - mid) / Math.max(1, mid);
          const dz = (z - mid) / Math.max(1, mid);
          const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
          let v = 0;
          if (fieldMode === 'gaussian') {
            v = 100 * Math.exp(-2.4 * r * r);
          } else if (fieldMode === 'diagonal') {
            const distDiag = Math.abs(x - y) + Math.abs(y - z);
            v = distDiag <= 1 ? 95 - distDiag * 25 : 8 * Math.exp(-distDiag * 0.6);
          } else if (fieldMode === 'sparse') {
            const hash = ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0;
            v = hash % 5 === 0 ? 35 + (hash % 66) : 0;
          } else {
            // harmonic standing wave
            v = 50 + 48 * Math.cos(dx * Math.PI) * Math.cos(dy * Math.PI) * Math.cos(dz * Math.PI);
          }
          values[(x * ny + y) * nz + z] = Number(v.toFixed(1));
        }
      }
    }
    return {
      title: `Parametric 3D Tensor Field (${nx}×${ny}×${nz} = ${nx * ny * nz} Voxels)`,
      unit: 'σ',
      axes: [
        { name: 'I', labels },
        { name: 'J', labels },
        { name: 'K', labels },
      ],
      values,
      colorMode: 'viridis',
    };
  }

  if (presetId === 'text-multilingual-cube') {
    const concepts = ['Water', 'Sound', 'Graph', 'Time'];
    const langs = ['EN', 'ES', 'DE', 'JA'];
    const forms = ['Noun', 'Action', 'Glyph'];
    // [concept][lang][form]
    const grid = [
      [
        ['Water', 'Flow', 'H₂O'],
        ['Agua', 'Fluir', 'Río'],
        ['Wasser', 'Fließen', 'Welle'],
        ['水', '流れる', '波'],
      ],
      [
        ['Sound', 'Ring', 'Hz'],
        ['Sonido', 'Sonar', 'Nota'],
        ['Klang', 'Klingen', 'Ton'],
        ['音', '響く', '律'],
      ],
      [
        ['Graph', 'Link', 'G(V,E)'],
        ['Grafo', 'Unir', 'Red'],
        ['Graph', 'Verbinden', 'Netz'],
        ['グラフ', '結ぶ', '網'],
      ],
      [
        ['Time', 'Tick', 'Δt'],
        ['Tiempo', 'Girar', 'Hora'],
        ['Zeit', 'Ticken', 'Uhr'],
        ['時間', '刻む', '時'],
      ],
    ];
    const nx = concepts.length;
    const ny = langs.length;
    const nz = forms.length;
    const values = new Array(nx * ny * nz).fill(0);
    const texts = new Array(nx * ny * nz).fill('');
    for (let x = 0; x < nx; x += 1) {
      for (let y = 0; y < ny; y += 1) {
        for (let z = 0; z < nz; z += 1) {
          const word = grid[x][y][z];
          const idx = (x * ny + y) * nz + z;
          texts[idx] = word;
          // Deterministic scalar weight from Unicode glyph richness + length for audio & color gradient
          const codeWeight = [...word].reduce((acc, ch) => acc + (ch.codePointAt(0) % 29), 0);
          values[idx] = Number((word.length * 10 + (codeWeight % 35)).toFixed(1));
        }
      }
    }
    return {
      title: '3D Multilingual Text Array (Concept × Lang × Form)',
      unit: 'txt',
      defaultDisplayMode: 'text-array',
      hasTextCells: true,
      axes: [
        { name: 'Concept', labels: concepts },
        { name: 'Language', labels: langs },
        { name: 'Form', labels: forms },
      ],
      values,
      texts,
      colorMode: 'thermal',
    };
  }

  if (presetId === 'text-database-records') {
    const cols = ['Entity', 'Role', 'Stack', 'City'];
    const rows = ['Row 1', 'Row 2', 'Row 3', 'Row 4'];
    const tables = ['Engineers', 'Services', 'Clusters'];
    // [table][row][col]
    const sheets = [
      [
        ['Alice', 'Data Eng', 'Kafka', 'Berlin'],
        ['Jordan', 'AI Arch', 'Three.js', 'Bellingham'],
        ['Maya', 'ML Sci', 'BigQuery', 'Seattle'],
        ['Kenji', 'Sys Eng', 'Rust', 'Tokyo'],
      ],
      [
        ['Ingest', 'Stream', 'PubSub', 'us-east1'],
        ['Agent', 'Gemini', 'CloudRun', 'us-east1'],
        ['Guard', 'AST SQL', 'sqlglot', 'global'],
        ['Atlas', 'WebGL', 'Vite', 'edge'],
      ],
      [
        ['Prod-A', 'Primary', '99.98%', 'Virginia'],
        ['Prod-B', 'Replica', '99.95%', 'Frankfurt'],
        ['Lab-3D', 'Canary', '60 fps', 'Oregon'],
        ['Edge-X', 'CDN', '12 ms', 'Tokyo'],
      ],
    ];
    const nx = cols.length;
    const ny = rows.length;
    const nz = tables.length;
    const values = new Array(nx * ny * nz).fill(0);
    const texts = new Array(nx * ny * nz).fill('');
    for (let z = 0; z < nz; z += 1) {
      for (let y = 0; y < ny; y += 1) {
        for (let x = 0; x < nx; x += 1) {
          const val = sheets[z][y][x];
          const idx = (x * ny + y) * nz + z;
          texts[idx] = val;
          values[idx] = Number((val.length * 9 + (z + 1) * 14 + x * 6).toFixed(1));
        }
      }
    }
    return {
      title: '3D Relational Text Database (Col × Row × Table)',
      unit: 'cell',
      defaultDisplayMode: 'text-array',
      hasTextCells: true,
      axes: [
        { name: 'Column', labels: cols },
        { name: 'Record', labels: rows },
        { name: 'Table', labels: tables },
      ],
      values,
      texts,
      colorMode: 'viridis',
    };
  }

  // Custom CSV / JSON Tabular Cube (supports both numeric AND pure text cells!)
  const parsed = parseTabularText(params.customTable || SAMPLE_CSV_TABLE);
  if (parsed.headers.length >= 2 && parsed.rows.length > 0) {
    const headers = parsed.headers;
    const xCol = headers[0];
    const yCol = headers[1] || headers[0];
    const zCol = headers.length >= 4 ? headers[2] : null;
    const valCol = headers[headers.length - 1];

    const xSet = [...new Set(parsed.rows.map((r) => String(r[xCol] ?? 'X0')))].slice(0, 14);
    const ySet = [...new Set(parsed.rows.map((r) => String(r[yCol] ?? 'Y0')))].slice(0, 14);
    const zSet = zCol
      ? [...new Set(parsed.rows.map((r) => String(r[zCol] ?? 'Z0')))].slice(0, 14)
      : ['Layer 1'];

    const nx = Math.max(1, xSet.length);
    const ny = Math.max(1, ySet.length);
    const nz = Math.max(1, zSet.length);
    const values = new Array(nx * ny * nz).fill(0);
    const texts = new Array(nx * ny * nz).fill('');
    let hasTextCells = false;

    for (const row of parsed.rows) {
      const xi = xSet.indexOf(String(row[xCol] ?? 'X0'));
      const yi = ySet.indexOf(String(row[yCol] ?? 'Y0'));
      const zi = zCol ? zSet.indexOf(String(row[zCol] ?? 'Z0')) : 0;
      if (xi < 0 || yi < 0 || zi < 0) continue;
      const rawCell = row[valCol];
      const numVal = typeof rawCell === 'number' ? rawCell : Number(rawCell);
      const idx = (xi * ny + yi) * nz + zi;
      if (rawCell !== '' && rawCell !== null && rawCell !== undefined && !Number.isFinite(numVal)) {
        hasTextCells = true;
        const s = String(rawCell).trim();
        texts[idx] = texts[idx] ? `${texts[idx]}/${s}` : s;
        values[idx] = Number((s.length * 10 + (s.charCodeAt(0) % 25)).toFixed(1));
      } else {
        values[idx] += Number.isFinite(numVal) ? numVal : 1;
      }
    }

    return {
      title: params.uploadedFilename
        ? `Uploaded Cube · ${params.uploadedFilename} (${nx}×${ny}×${nz})`
        : `Tabular 3D Cube (${xCol} × ${yCol} × ${zCol || 'Layer'})`,
      unit: valCol,
      defaultDisplayMode: hasTextCells ? 'text-array' : 'voxels',
      hasTextCells,
      axes: [
        { name: xCol, labels: xSet },
        { name: yCol, labels: ySet },
        { name: zCol || 'Layer', labels: zSet },
      ],
      values: values.map((v) => Number(v.toFixed(2))),
      texts: hasTextCells ? texts : null,
      colorMode: 'thermal',
    };
  }

  return buildBaseCube('olap-sales-cube', params);
}

/**
 * Applies Pivot (axis permutation), Group/Roll-Up aggregation, Slice, and Dice filters
 * purely deterministically, returning the materialized 3D cube ready for rendering & audio.
 */
export function transformDataCube(base, params = {}) {
  const permKey = PIVOT_PERMUTATIONS[params.pivot] ? params.pivot : 'XYZ';
  const perm = PIVOT_PERMUTATIONS[permKey];

  const srcAxes = base.axes;
  const srcDims = [srcAxes[0].labels.length, srcAxes[1].labels.length, srcAxes[2].labels.length];
  const pAxes = [srcAxes[perm[0]], srcAxes[perm[1]], srcAxes[perm[2]]];
  let nx = pAxes[0].labels.length;
  let ny = pAxes[1].labels.length;
  let nz = pAxes[2].labels.length;

  // Permute values (and optional text cells) into pivoted layout
  let pivoted = new Array(nx * ny * nz).fill(0);
  let pivotedTexts = Array.isArray(base.texts) ? new Array(nx * ny * nz).fill('') : null;
  const srcCoord = [0, 0, 0];
  for (let x = 0; x < nx; x += 1) {
    for (let y = 0; y < ny; y += 1) {
      for (let z = 0; z < nz; z += 1) {
        srcCoord[perm[0]] = x;
        srcCoord[perm[1]] = y;
        srcCoord[perm[2]] = z;
        const srcIdx = (srcCoord[0] * srcDims[1] + srcCoord[1]) * srcDims[2] + srcCoord[2];
        const dstIdx = (x * ny + y) * nz + z;
        pivoted[dstIdx] = base.values[srcIdx] ?? 0;
        if (pivotedTexts) pivotedTexts[dstIdx] = base.texts[srcIdx] ?? '';
      }
    }
  }

  let axes = [
    { name: pAxes[0].name, labels: [...pAxes[0].labels] },
    { name: pAxes[1].name, labels: [...pAxes[1].labels] },
    { name: pAxes[2].name, labels: [...pAxes[2].labels] },
  ];

  // Optional Group / Roll-Up Aggregation along an axis
  const rollupAxis = ['X', 'Y', 'Z'].includes(params.rollupAxis) ? params.rollupAxis : 'none';
  const aggOp = ['sum', 'avg', 'max', 'min', 'count'].includes(params.aggOp) ? params.aggOp : 'sum';

  const aggregate = (arr) => {
    if (arr.length === 0) return 0;
    if (aggOp === 'count') return arr.filter((v) => v !== 0).length;
    if (aggOp === 'max') return Math.max(...arr);
    if (aggOp === 'min') return Math.min(...arr);
    const s = arr.reduce((a, b) => a + b, 0);
    return aggOp === 'avg' ? s / arr.length : s;
  };

  if (rollupAxis === 'Z' && nz > 1) {
    const next = new Array(nx * ny).fill(0);
    const nextTexts = pivotedTexts ? new Array(nx * ny).fill('') : null;
    for (let x = 0; x < nx; x += 1) {
      for (let y = 0; y < ny; y += 1) {
        const slice = [];
        const tSlice = [];
        for (let z = 0; z < nz; z += 1) {
          const i = (x * ny + y) * nz + z;
          slice.push(pivoted[i]);
          if (pivotedTexts && pivotedTexts[i]) tSlice.push(pivotedTexts[i]);
        }
        next[x * ny + y] = Number(aggregate(slice).toFixed(2));
        if (nextTexts) nextTexts[x * ny + y] = tSlice.slice(0, 2).join('·') || String(next[x * ny + y]);
      }
    }
    pivoted = next;
    pivotedTexts = nextTexts;
    nz = 1;
    axes[2] = { name: `${aggOp.toUpperCase()}(${axes[2].name})`, labels: [aggOp.toUpperCase()] };
  } else if (rollupAxis === 'Y' && ny > 1) {
    const next = new Array(nx * nz).fill(0);
    const nextTexts = pivotedTexts ? new Array(nx * nz).fill('') : null;
    for (let x = 0; x < nx; x += 1) {
      for (let z = 0; z < nz; z += 1) {
        const slice = [];
        const tSlice = [];
        for (let y = 0; y < ny; y += 1) {
          const i = (x * ny + y) * nz + z;
          slice.push(pivoted[i]);
          if (pivotedTexts && pivotedTexts[i]) tSlice.push(pivotedTexts[i]);
        }
        next[x * nz + z] = Number(aggregate(slice).toFixed(2));
        if (nextTexts) nextTexts[x * nz + z] = tSlice.slice(0, 2).join('·') || String(next[x * nz + z]);
      }
    }
    pivoted = next;
    pivotedTexts = nextTexts;
    ny = 1;
    axes[1] = { name: `${aggOp.toUpperCase()}(${axes[1].name})`, labels: [aggOp.toUpperCase()] };
  } else if (rollupAxis === 'X' && nx > 1) {
    const next = new Array(ny * nz).fill(0);
    const nextTexts = pivotedTexts ? new Array(ny * nz).fill('') : null;
    for (let y = 0; y < ny; y += 1) {
      for (let z = 0; z < nz; z += 1) {
        const slice = [];
        const tSlice = [];
        for (let x = 0; x < nx; x += 1) {
          const i = (x * ny + y) * nz + z;
          slice.push(pivoted[i]);
          if (pivotedTexts && pivotedTexts[i]) tSlice.push(pivotedTexts[i]);
        }
        next[y * nz + z] = Number(aggregate(slice).toFixed(2));
        if (nextTexts) nextTexts[y * nz + z] = tSlice.slice(0, 2).join('·') || String(next[y * nz + z]);
      }
    }
    pivoted = next;
    pivotedTexts = nextTexts;
    nx = 1;
    axes[0] = { name: `${aggOp.toUpperCase()}(${axes[0].name})`, labels: [aggOp.toUpperCase()] };
  }

  // Min / Max across the pivoted/rolled-up tensor
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (const v of pivoted) {
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }
  if (!Number.isFinite(minVal)) minVal = 0;
  if (!Number.isFinite(maxVal)) maxVal = 1;
  const valSpan = Math.max(1e-6, maxVal - minVal);

  // Slice & Dice filters
  const sliceAxis = ['X', 'Y', 'Z'].includes(params.sliceAxis) ? params.sliceAxis : 'none';
  const maxSliceIdx =
    sliceAxis === 'X' ? Math.max(0, nx - 1) : sliceAxis === 'Y' ? Math.max(0, ny - 1) : Math.max(0, nz - 1);
  const sliceIndex = clampInt(params.sliceIndex ?? 0, 0, maxSliceIdx, 0);

  const diceMinPct = clampNum(params.diceMinPct ?? 0, 0, 100, 0);
  const diceMaxPct = clampNum(params.diceMaxPct ?? 100, diceMinPct, 100, 100);
  const diceLowVal = minVal + (diceMinPct / 100) * valSpan;
  const diceHighVal = minVal + (diceMaxPct / 100) * valSpan;

  const cells = [];
  let activeCount = 0;
  let nonZeroCount = 0;
  let sum = 0;
  let sumSq = 0;

  for (let x = 0; x < nx; x += 1) {
    for (let y = 0; y < ny; y += 1) {
      for (let z = 0; z < nz; z += 1) {
        const flatIdx = (x * ny + y) * nz + z;
        const value = pivoted[flatIdx];
        const rawText = pivotedTexts ? pivotedTexts[flatIdx] : '';
        const text = rawText || (Math.abs(value) >= 100 ? String(Math.round(value)) : String(Number(value.toFixed(1))));
        const norm = (value - minVal) / valSpan;
        const inSlice =
          sliceAxis === 'none' ||
          (sliceAxis === 'X' && x === sliceIndex) ||
          (sliceAxis === 'Y' && y === sliceIndex) ||
          (sliceAxis === 'Z' && z === sliceIndex);
        const inDice = value >= diceLowVal - 1e-9 && value <= diceHighVal + 1e-9;
        const active = inSlice && inDice;

        if (active) {
          activeCount += 1;
          sum += value;
          sumSq += value * value;
          if (Math.abs(value) > 1e-9) nonZeroCount += 1;
        }
        cells.push({
          x,
          y,
          z,
          xLabel: axes[0].labels[x],
          yLabel: axes[1].labels[y],
          zLabel: axes[2].labels[z],
          value,
          text,
          norm,
          inSlice,
          inDice,
          active,
        });
      }
    }
  }

  const totalCells = nx * ny * nz;
  const mean = activeCount > 0 ? sum / activeCount : 0;
  const variance = activeCount > 0 ? Math.max(0, sumSq / activeCount - mean * mean) : 0;
  const stdDev = Math.sqrt(variance);
  const frobenius = Math.sqrt(sumSq);
  const sparsity = totalCells > 0 ? (1 - nonZeroCount / totalCells) * 100 : 0;

  const resolvedDisplayMode = ['text-array', 'spreadsheet', 'voxels', 'pillars'].includes(params.displayMode)
    ? params.displayMode
    : base.defaultDisplayMode || 'voxels';

  return {
    title: base.title,
    unit: base.unit || '',
    hasTextCells: Boolean(base.hasTextCells),
    colorMode: base.colorMode || 'thermal',
    dims: [nx, ny, nz],
    axes,
    cells,
    pivot: permKey,
    sliceAxis,
    sliceIndex,
    diceMinPct,
    diceMaxPct,
    rollupAxis,
    aggOp,
    displayMode: resolvedDisplayMode,
    stats: {
      totalCells,
      activeCount,
      nonZeroCount,
      sparsity,
      minVal,
      maxVal,
      sum,
      mean,
      stdDev,
      frobenius,
    },
  };
}

export const DATA_CUBE_PRESETS = Object.freeze([
  {
    id: 'olap-sales-cube',
    name: 'OLAP Revenue Cube (4×4×4 · Region × Quarter × Product)',
    tags: ['olap', 'cube', '3d', 'sales', 'business', 'slice', 'dice', 'pivot', 'spreadsheet'],
  },
  {
    id: 'text-multilingual-cube',
    name: '3D Text Array · Multilingual Lexicon (4×4×3 Words)',
    tags: ['text', 'array', 'words', '3d', 'multilingual', 'lexicon', 'cube', 'strings'],
  },
  {
    id: 'text-database-records',
    name: '3D Text Array · Relational DB Tables (4×4×3 Records)',
    tags: ['text', 'database', 'sql', 'table', 'records', 'array', 'spreadsheet', '3d', 'cube'],
  },
  {
    id: 'weather-climate-cube',
    name: 'Atmospheric 3D Tensor (5×5×5 · Lat × Lon × Altitude)',
    tags: ['tensor', 'climate', 'weather', '3d', 'cube', 'atmospheric', 'matrix'],
  },
  {
    id: 'rgb-color-tensor',
    name: 'RGB 3D Color Tensor (6×6×6 = 216 Voxels)',
    tags: ['rgb', 'color', 'voxel', 'tensor', '3d', 'cube'],
  },
  {
    id: 'matrix-spreadsheet-stack',
    name: 'Multi-Sheet 3D Spreadsheet (6×6×3 · Actuals/Forecast/Var)',
    tags: ['spreadsheet', 'excel', 'matrix', 'table', 'tabs', '3d', 'finance'],
  },
  {
    id: 'sql-star-schema-cube',
    name: 'Warehouse Star-Schema Cube (Cohort × Channel × Metric)',
    tags: ['database', 'sql', 'warehouse', 'star-schema', 'olap', 'analytics', 'cube'],
  },
  {
    id: 'large-tensor-field',
    name: 'Large Parametric Tensor Field (up to 12³ = 1,728 Voxels)',
    tags: ['tensor', 'large', 'field', 'harmonic', 'gaussian', 'sparse', 'voxel', 'cube'],
  },
  {
    id: 'custom-tabular-cube',
    name: 'Upload / Paste CSV or JSON → 3D Data Cube',
    tags: ['csv', 'json', 'upload', 'spreadsheet', 'database', 'custom', 'table'],
  },
]);

function createCubeInstance(presetId = 'olap-sales-cube', params = {}) {
  const safeParams = params && typeof params === 'object' ? params : {};
  const preset = DATA_CUBE_PRESETS.find((p) => p.id === presetId) || DATA_CUBE_PRESETS[0];
  const base = buildBaseCube(preset.id, safeParams);
  const cube = transformDataCube(base, safeParams);
  return {
    id: `${preset.id}:${cube.pivot}:${cube.sliceAxis}${cube.sliceIndex}:${cube.rollupAxis}`,
    structureId: DATA_CUBES_PLUGIN_ID,
    presetId: preset.id,
    name: cube.title,
    data: cube,
    meta: { preset: preset.id },
  };
}

export const dataCubesPlugin = {
  id: DATA_CUBES_PLUGIN_ID,
  category: 'data-cubes',
  name: '3D Data Cubes & Tensors',
  shortName: 'Data Cubes',
  symbol: '▦',
  accent: '#34d399',
  status: 'live',
  phase: 'P8.3',
  summary:
    'Physical 3-indexed (X × Y × Z) data cubes, multi-sheet spreadsheets, and OLAP tensors with live Slice, Dice, Pivot, Group/Roll-Up, and CSV/JSON upload.',
  defaultPresetId: 'olap-sales-cube',
  presets: DATA_CUBE_PRESETS,
  resetParamsOnPresetChange: ['displayMode'],

  paramSchema: [
    {
      id: 'pivot',
      label: 'Pivot Axes',
      type: 'select',
      defaultValue: 'XYZ',
      options: [
        { value: 'XYZ', label: 'XYZ (Default)' },
        { value: 'XZY', label: 'XZY (Swap Y↔Z)' },
        { value: 'YXZ', label: 'YXZ (Swap X↔Y)' },
        { value: 'YZX', label: 'YZX (Cycle 1)' },
        { value: 'ZXY', label: 'ZXY (Cycle 2)' },
        { value: 'ZYX', label: 'ZYX (Reverse)' },
      ],
    },
    {
      id: 'sliceAxis',
      label: 'Slice Axis',
      type: 'select',
      defaultValue: 'none',
      options: [
        { value: 'none', label: 'Full 3D Cube' },
        { value: 'X', label: 'Slice along X' },
        { value: 'Y', label: 'Slice along Y' },
        { value: 'Z', label: 'Slice along Z' },
      ],
    },
    { id: 'sliceIndex', label: 'Slice Index', type: 'range', min: 0, max: 11, step: 1, defaultValue: 0 },
    { id: 'diceMinPct', label: 'Dice Min %', type: 'range', min: 0, max: 95, step: 5, defaultValue: 0 },
    { id: 'diceMaxPct', label: 'Dice Max %', type: 'range', min: 5, max: 100, step: 5, defaultValue: 100 },
    {
      id: 'rollupAxis',
      label: 'Group / Roll-Up',
      type: 'select',
      defaultValue: 'none',
      options: [
        { value: 'none', label: 'Ungrouped (Raw 3D)' },
        { value: 'Z', label: 'Roll-Up Z → XY Plane' },
        { value: 'Y', label: 'Roll-Up Y → XZ Plane' },
        { value: 'X', label: 'Roll-Up X → YZ Plane' },
      ],
    },
    {
      id: 'aggOp',
      label: 'Aggregate Fn',
      type: 'select',
      defaultValue: 'sum',
      options: [
        { value: 'sum', label: 'SUM' },
        { value: 'avg', label: 'AVG' },
        { value: 'max', label: 'MAX' },
        { value: 'min', label: 'MIN' },
        { value: 'count', label: 'COUNT ≠ 0' },
      ],
    },
    {
      id: 'displayMode',
      label: '3D Geometry',
      type: 'select',
      defaultValue: '',
      options: [
        { value: 'text-array', label: 'Floating 3D Text Array' },
        { value: 'voxels', label: 'Scaled Voxels' },
        { value: 'spreadsheet', label: '3D Text Plaques' },
        { value: 'pillars', label: 'Vertical Value Pillars' },
      ],
    },
    { id: 'tensorSize', label: 'Tensor Size N (N³)', type: 'range', min: 3, max: 12, step: 1, defaultValue: 8 },
    {
      id: 'fieldMode',
      label: 'Tensor Field',
      type: 'select',
      defaultValue: 'harmonic',
      options: [
        { value: 'harmonic', label: 'Harmonic Standing Wave' },
        { value: 'gaussian', label: '3D Gaussian Core' },
        { value: 'diagonal', label: 'Tensor Superdiagonal' },
        { value: 'sparse', label: 'Sparse Random (20%)' },
      ],
    },
    { id: 'customTable', label: 'Paste CSV / JSON Table', type: 'textarea', defaultValue: SAMPLE_CSV_TABLE },
  ],

  getParamSchema(instance, params = {}) {
    const presetId = instance?.presetId || 'olap-sales-cube';
    const d = instance?.data;
    const [nx, ny, nz] = d?.dims || [4, 4, 4];
    const sliceAxis = params.sliceAxis || 'none';
    const sliceMax =
      sliceAxis === 'X' ? Math.max(0, nx - 1) : sliceAxis === 'Y' ? Math.max(0, ny - 1) : Math.max(0, nz - 1);

    const out = [
      {
        id: 'pivot',
        label: 'Pivot Axes',
        type: 'select',
        half: true,
        defaultValue: 'XYZ',
        options: [
          { value: 'XYZ', label: 'XYZ' },
          { value: 'XZY', label: 'XZY' },
          { value: 'YXZ', label: 'YXZ' },
          { value: 'YZX', label: 'YZX' },
          { value: 'ZXY', label: 'ZXY' },
          { value: 'ZYX', label: 'ZYX' },
        ],
      },
      {
        id: 'displayMode',
        label: '3D Geometry',
        type: 'select',
        half: true,
        defaultValue: d?.displayMode || 'voxels',
        options: [
          { value: 'text-array', label: 'Floating 3D Text' },
          { value: 'voxels', label: 'Scaled Voxels' },
          { value: 'spreadsheet', label: '3D Text Plaques' },
          { value: 'pillars', label: 'Value Pillars' },
        ],
      },
      {
        id: 'sliceAxis',
        label: 'Slice Axis',
        type: 'select',
        half: true,
        defaultValue: 'none',
        options: [
          { value: 'none', label: 'Full 3D Cube' },
          { value: 'X', label: `Slice X (${d?.axes?.[0]?.name || 'X'})` },
          { value: 'Y', label: `Slice Y (${d?.axes?.[1]?.name || 'Y'})` },
          { value: 'Z', label: `Slice Z (${d?.axes?.[2]?.name || 'Z'})` },
        ],
      },
      {
        id: 'rollupAxis',
        label: 'Group / Roll-Up',
        type: 'select',
        half: true,
        defaultValue: 'none',
        options: [
          { value: 'none', label: 'Ungrouped 3D' },
          { value: 'Z', label: 'Roll-Up Z → XY' },
          { value: 'Y', label: 'Roll-Up Y → XZ' },
          { value: 'X', label: 'Roll-Up X → YZ' },
        ],
      },
    ];

    if (sliceAxis !== 'none' && sliceMax > 0) {
      const axisIdx = sliceAxis === 'X' ? 0 : sliceAxis === 'Y' ? 1 : 2;
      const labels = d?.axes?.[axisIdx]?.labels || [];
      out.push({
        id: 'sliceIndex',
        label: `Slice ${sliceAxis} Index`,
        type: 'range',
        min: 0,
        max: sliceMax,
        step: 1,
        defaultValue: 0,
        format: (v) => `${v} (${labels[v] ?? v})`,
      });
    }

    if ((params.rollupAxis || 'none') !== 'none') {
      out.push({
        id: 'aggOp',
        label: 'Roll-Up Aggregate',
        type: 'select',
        defaultValue: 'sum',
        options: [
          { value: 'sum', label: 'SUM' },
          { value: 'avg', label: 'AVG (Mean)' },
          { value: 'max', label: 'MAX' },
          { value: 'min', label: 'MIN' },
          { value: 'count', label: 'COUNT (≠ 0)' },
        ],
      });
    }

    out.push(
      {
        id: 'diceMinPct',
        label: 'Dice Filter Min %',
        type: 'range',
        half: true,
        min: 0,
        max: 95,
        step: 5,
        defaultValue: 0,
        format: (v) => `${v}%`,
      },
      {
        id: 'diceMaxPct',
        label: 'Dice Filter Max %',
        type: 'range',
        half: true,
        min: 5,
        max: 100,
        step: 5,
        defaultValue: 100,
        format: (v) => `${v}%`,
      }
    );

    if (presetId === 'large-tensor-field' || presetId === 'rgb-color-tensor') {
      out.push({
        id: 'tensorSize',
        label: 'Cube Dimension N (N³ Voxels)',
        type: 'range',
        min: 3,
        max: presetId === 'rgb-color-tensor' ? 8 : 12,
        step: 1,
        defaultValue: presetId === 'rgb-color-tensor' ? 6 : 8,
        format: (v) => `${v}³ = ${v ** 3}`,
      });
    }

    if (presetId === 'large-tensor-field') {
      out.push({
        id: 'fieldMode',
        label: '3D Tensor Function',
        type: 'select',
        defaultValue: 'harmonic',
        options: [
          { value: 'harmonic', label: 'Harmonic Standing Wave' },
          { value: 'gaussian', label: '3D Gaussian Core' },
          { value: 'diagonal', label: 'Tensor Superdiagonal' },
          { value: 'sparse', label: 'Sparse Tensor (~20%)' },
        ],
      });
    }

    if (presetId === 'custom-tabular-cube') {
      out.push(
        {
          id: 'tableFile',
          label: 'Upload CSV / TSV / JSON File',
          type: 'code-upload',
          accept: '.csv,.tsv,.json,.txt',
        },
        {
          id: 'customTable',
          label: 'Live CSV / JSON Data (X, Y, Z, Value)',
          type: 'textarea',
          placeholder: 'Region,Quarter,Product,Revenue\nNA,Q1,Cloud,84',
          defaultValue: SAMPLE_CSV_TABLE,
        }
      );
    }

    out.push({
      id: 'cubeActions',
      label: 'Quick OLAP Actions',
      type: 'actions',
      buttons: [
        { action: 'cycle-pivot', label: '↻ Pivot Axes' },
        { action: 'reset-olap', label: '⟲ Reset Slice/Dice' },
      ],
    });

    return out;
  },

  handleAction(action, arg, { params = {} } = {}) {
    if (action === 'upload-code' && arg?.content) {
      return {
        params: {
          customTable: String(arg.content),
          uploadedFilename: String(arg.filename || 'data.csv'),
        },
        playChime: 587.33,
      };
    }
    if (action === 'cycle-pivot') {
      const order = ['XYZ', 'YZX', 'ZXY', 'XZY', 'YXZ', 'ZYX'];
      const cur = order.indexOf(params.pivot || 'XYZ');
      const next = order[(cur + 1) % order.length];
      return { params: { pivot: next }, playChime: 523.25 };
    }
    if (action === 'reset-olap') {
      return {
        params: {
          pivot: 'XYZ',
          sliceAxis: 'none',
          sliceIndex: 0,
          diceMinPct: 0,
          diceMaxPct: 100,
          rollupAxis: 'none',
        },
        playChime: 440,
      };
    }
    return null;
  },

  getLiveReadout(instance) {
    const d = instance?.data;
    if (!d) return null;
    const [nx, ny, nz] = d.dims;
    const axStr = `${d.axes[0].name}(${nx}) × ${d.axes[1].name}(${ny}) × ${d.axes[2].name}(${nz})`;
    const opParts = [];
    if (d.sliceAxis !== 'none') {
      const idx = d.sliceAxis === 'X' ? 0 : d.sliceAxis === 'Y' ? 1 : 2;
      opParts.push(`SLICE ${d.axes[idx].name}=${d.axes[idx].labels[d.sliceIndex]}`);
    }
    if (d.rollupAxis !== 'none') opParts.push(`GROUP ${d.aggOp.toUpperCase()}`);
    if (d.diceMinPct > 0 || d.diceMaxPct < 100) opParts.push(`DICE ${d.diceMinPct}–${d.diceMaxPct}%`);
    return {
      primary: axStr,
      secondary: opParts.length ? opParts.join(' · ') : `Full 3D Tensor · Pivot ${d.pivot}`,
      extra: `Σ = ${d.stats.sum.toFixed(1)} ${d.unit} · μ = ${d.stats.mean.toFixed(1)} · ‖T‖_F = ${d.stats.frobenius.toFixed(1)}`,
    };
  },

  createDefault(params = {}) {
    return createCubeInstance('olap-sales-cube', params);
  },

  getPreset(presetId, params = {}) {
    return createCubeInstance(presetId || 'olap-sales-cube', params);
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { items: [] };
    const [nx, ny, nz] = d.dims;
    const s = d.stats;
    return {
      items: [
        { label: 'Shape (X×Y×Z)', value: `${nx}×${ny}×${nz}`, badge: `Pivot ${d.pivot}`, tone: 'accent' },
        {
          label: 'Active Cells',
          value: `${s.activeCount} / ${s.totalCells}`,
          badge: `${s.sparsity.toFixed(0)}% sparse`,
          tone: 'info',
        },
        { label: 'Grand Total (Σ)', value: `${s.sum.toFixed(1)} ${d.unit}`, tone: 'good' },
        { label: 'Mean ± σ', value: `${s.mean.toFixed(1)} ± ${s.stdDev.toFixed(1)}`, tone: 'neutral' },
        { label: 'Range [Min, Max]', value: `[${s.minVal.toFixed(1)}, ${s.maxVal.toFixed(1)}]`, tone: 'neutral' },
        { label: 'Frobenius ‖T‖_F', value: s.frobenius.toFixed(2), tone: 'accent' },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (!d) return normalizeSoundproofSpec({ structureId: DATA_CUBES_PLUGIN_ID });
    const [nx, ny, nz] = d.dims;
    const maxSteps = Math.min(nx, 16);
    const maxCh = Math.min(ny, 14);
    const channels = Array.from({ length: maxCh }, (_, y) => ({
      index: y,
      label: `${d.axes[1].name}:${d.axes[1].labels[y]}`,
      ratio: Number((1 + y / Math.max(1, maxCh)).toFixed(4)),
    }));

    const steps = [];
    for (let x = 0; x < maxSteps; x += 1) {
      const voices = [];
      for (let y = 0; y < maxCh; y += 1) {
        // Aggregate active cells across Z-depth at (x, y)
        let activeNormSum = 0;
        let activeCount = 0;
        for (let z = 0; z < nz; z += 1) {
          const cell = d.cells[(x * ny + y) * nz + z];
          if (cell?.active) {
            activeNormSum += 0.25 + cell.norm * 0.75;
            activeCount += 1;
          }
        }
        if (activeCount > 0) {
          const avgWeight = Math.min(1.0, activeNormSum / activeCount);
          if (avgWeight > 0.34) {
            voices.push({
              channel: y,
              pitchIndex: y,
              ratio: channels[y].ratio,
              weight: Number(avgWeight.toFixed(3)),
              label: `${d.axes[0].labels[x]}·${d.axes[1].labels[y]}`,
            });
          }
        }
      }
      steps.push({
        index: x,
        label: `${d.axes[0].name}:${d.axes[0].labels[x]}`,
        durationMult: 1,
        voices,
      });
    }

    return normalizeSoundproofSpec({
      structureId: DATA_CUBES_PLUGIN_ID,
      instanceId: instance.id,
      title: `Tensor Soundproof · ${instance.name}`,
      axisTimeLabel: `${d.axes[0].name} (X Steps)`,
      axisPitchLabel: `${d.axes[1].name} (Y Channels, Z-Weighted)`,
      dualityTheorem:
        '90° Soundproof Transpose pivots the 3D Data Cube X ↔ Y, converting cross-sectional slices into melodic arpeggios.',
      channels,
      steps,
    });
  },

  exportFormats: [
    { id: 'tidy-csv', label: 'Tidy Long CSV (x,y,z,val)', ext: 'csv', mime: 'text/csv;charset=utf-8' },
    { id: 'tensor-json', label: '3D Tensor JSON', ext: 'json', mime: 'application/json;charset=utf-8' },
  ],

  serialize(instance, formatId) {
    const d = instance?.data;
    if (!d) return '';
    if (formatId === 'tensor-json') {
      return JSON.stringify(
        {
          schema: 'jordanbunger.info/data-cube/v1',
          title: d.title,
          unit: d.unit,
          dims: d.dims,
          axes: d.axes,
          pivot: d.pivot,
          stats: d.stats,
          cells: d.cells.filter((c) => c.active).map(({ xLabel, yLabel, zLabel, value }) => ({
            [d.axes[0].name]: xLabel,
            [d.axes[1].name]: yLabel,
            [d.axes[2].name]: zLabel,
            value,
          })),
        },
        null,
        2
      );
    }
    const header = `${d.axes[0].name},${d.axes[1].name},${d.axes[2].name},${d.unit || 'Value'}`;
    const lines = d.cells
      .filter((c) => c.active)
      .map((c) => `${c.xLabel},${c.yLabel},${c.zLabel},${c.value}`);
    return [header, ...lines].join('\n');
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (!d) return { kind: 'incidence', incidenceMatrix: [[1]] };
    const [nx, ny, nz] = d.dims;
    const rows = Math.min(nx, 14);
    const cols = Math.min(ny, 14);
    const thresh = d.stats.mean;
    const matrix = [];
    for (let x = 0; x < rows; x += 1) {
      const row = [];
      for (let y = 0; y < cols; y += 1) {
        let sum = 0;
        let cnt = 0;
        for (let z = 0; z < nz; z += 1) {
          const c = d.cells[(x * ny + y) * nz + z];
          if (c?.active) {
            sum += c.value;
            cnt += 1;
          }
        }
        row.push(cnt > 0 && sum / cnt >= thresh ? 1 : 0);
      }
      if (!row.some(Boolean)) row[x % cols] = 1;
      matrix.push(row);
    }
    return {
      kind: 'incidence',
      name: `${d.title} (Mean-Threshold Support)`,
      rowLabels: d.axes[0].labels.slice(0, rows),
      colLabels: d.axes[1].labels.slice(0, cols),
      incidenceMatrix: matrix,
    };
  },

  fromCanonicalExchange(exchange) {
    const M = Array.isArray(exchange?.incidenceMatrix) && exchange.incidenceMatrix.length > 0
      ? exchange.incidenceMatrix
      : [[1, 0], [1, 1]];
    const nx = Math.min(12, M.length);
    const ny = Math.min(12, M[0]?.length || 1);
    const nz = 3; // Layer 0: M, Layer 1: Degree-Weighted M, Layer 2: Co-occurrence
    const xLabels = (exchange?.rowLabels || []).slice(0, nx);
    while (xLabels.length < nx) xLabels.push(`e${xLabels.length + 1}`);
    const yLabels = (exchange?.colLabels || []).slice(0, ny);
    while (yLabels.length < ny) yLabels.push(`v${yLabels.length + 1}`);
    const zLabels = ['Incidence M', 'Row Degree', 'Col Degree'];
    const values = new Array(nx * ny * nz).fill(0);

    const rowDeg = Array.from({ length: nx }, (_, r) => M[r].reduce((a, b) => a + (b ? 1 : 0), 0));
    const colDeg = Array.from({ length: ny }, (_, c) => M.reduce((a, row) => a + (row[c] ? 1 : 0), 0));

    for (let x = 0; x < nx; x += 1) {
      for (let y = 0; y < ny; y += 1) {
        const bit = M[x]?.[y] ? 1 : 0;
        values[(x * ny + y) * nz + 0] = bit * 10;
        values[(x * ny + y) * nz + 1] = bit * rowDeg[x] * 4;
        values[(x * ny + y) * nz + 2] = bit * colDeg[y] * 4;
      }
    }

    const cube = transformDataCube(
      {
        title: `${exchange?.name || 'Imported'} · 3D Incidence Tensor`,
        unit: 'wt',
        axes: [
          { name: 'Hyperedge', labels: xLabels },
          { name: 'Vertex', labels: yLabels },
          { name: 'Metric', labels: zLabels },
        ],
        values,
        colorMode: 'viridis',
      },
      {}
    );

    return {
      id: `cube-exchange-${nx}x${ny}x${nz}`,
      structureId: DATA_CUBES_PLUGIN_ID,
      presetId: 'olap-sales-cube',
      name: cube.title,
      data: cube,
      meta: { fromExchange: true },
    };
  },
};

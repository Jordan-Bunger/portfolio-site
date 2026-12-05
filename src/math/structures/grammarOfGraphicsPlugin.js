/**
 * P8.3 Pure-JS Plugin: Native 3D Grammar of Graphics (`ggplot3D`)
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 *
 * Declarative `ggplot2`-inspired 3D plotting specification:
 *   ggplot(data, aes(x, y, z, color, size, label))
 *     + geom_point() | geom_path() | geom_surface() | geom_bar() | geom_text()
 *     + stat_smooth()
 *     + facet_wrap(~category)
 *
 * Supports 8 curated rich multi-dimensional datasets + live CSV/JSON file upload & paste,
 * interactive aesthetic remapping, Pearson r / OLS plane stats, and Canonical Soundproof sonification.
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';
import { parseTabularText } from './dataCubesPlugin.js';

export const GRAMMAR_OF_GRAPHICS_PLUGIN_ID = 'grammar-of-graphics';

const SAMPLE_GGPLOT_CSV = `city,region,gdp_k,life_exp,pop_m
Tokyo,Asia,44,84.8,37.4
Seoul,Asia,35,83.7,25.6
Singapore,Asia,72,83.9,5.9
Zurich,Europe,93,84.1,1.4
Berlin,Europe,51,81.3,3.7
Paris,Europe,48,82.9,11.1
Seattle,Americas,82,81.4,4.0
Pittsburgh,Americas,64,78.6,2.4
Toronto,Americas,56,82.6,6.4
SaoPaulo,Americas,18,76.2,22.4
Sydney,Oceania,66,83.6,5.3
Auckland,Oceania,49,82.5,1.7`;

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildIrisDataset() {
  const rng = seededRand(42);
  const specs = [
    { species: 'setosa', sl: [5.0, 0.35], sw: [3.4, 0.38], pl: [1.5, 0.17], pw: [0.25, 0.1] },
    { species: 'versicolor', sl: [5.9, 0.5], sw: [2.8, 0.31], pl: [4.3, 0.46], pw: [1.3, 0.2] },
    { species: 'virginica', sl: [6.6, 0.62], sw: [3.0, 0.32], pl: [5.5, 0.55], pw: [2.0, 0.27] },
  ];
  const rows = [];
  let idx = 1;
  for (const sp of specs) {
    for (let i = 0; i < 30; i += 1) {
      const g = () => (rng() + rng() + rng() - 1.5) * 1.15;
      rows.push({
        id: `I${idx++}`,
        species: sp.species,
        sepal_len: Number((sp.sl[0] + g() * sp.sl[1]).toFixed(2)),
        sepal_wid: Number((sp.sw[0] + g() * sp.sw[1]).toFixed(2)),
        petal_len: Number((sp.pl[0] + g() * sp.pl[1]).toFixed(2)),
        petal_wid: Number(Math.max(0.1, sp.pw[0] + g() * sp.pw[1]).toFixed(2)),
      });
    }
  }
  return {
    title: 'Iris 3D Morphometrics (n = 90)',
    rows,
    defaults: {
      x: 'sepal_len',
      y: 'petal_len',
      z: 'petal_wid',
      color: 'species',
      size: 'sepal_wid',
      label: 'id',
      geom: 'scatter',
      facet: 'none',
    },
  };
}

function buildLorenzDataset() {
  const rows = [];
  let x = 0.1;
  let y = 0.0;
  let z = 0.0;
  const dt = 0.012;
  const sigma = 10;
  const rho = 28;
  const beta = 8 / 3;
  for (let i = 0; i < 360; i += 1) {
    const dx = sigma * (y - x);
    const dy = x * (rho - z) - y;
    const dz = x * y - beta * z;
    x += dx * dt;
    y += dy * dt;
    z += dz * dt;
    const speed = Math.sqrt(dx * dx + dy * dy + dz * dz);
    rows.push({
      step: i,
      lobe: x >= 0 ? 'Right Wing' : 'Left Wing',
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      z: Number(z.toFixed(2)),
      speed: Number(speed.toFixed(2)),
    });
  }
  return {
    title: 'Lorenz Strange Attractor (n = 360)',
    rows,
    defaults: {
      x: 'x',
      y: 'z',
      z: 'y',
      color: 'speed',
      size: 'speed',
      label: 'step',
      geom: 'scatter+line',
      facet: 'none',
    },
  };
}

function buildVolcanoSurfaceDataset() {
  const n = 16;
  const rows = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const u = (i / (n - 1)) * 2 - 1;
      const v = (j / (n - 1)) * 2 - 1;
      const r1 = Math.sqrt((u - 0.12) ** 2 + (v + 0.08) ** 2);
      const r2 = Math.sqrt((u + 0.42) ** 2 + (v - 0.36) ** 2);
      const cone = 185 * Math.exp(-3.1 * r1 * r1);
      const crater = -62 * Math.exp(-19 * r1 * r1);
      const ridge = 75 * Math.exp(-6.5 * r2 * r2);
      const elev = Math.max(8, 22 + cone + crater + ridge + 8 * Math.sin(u * 5) * Math.cos(v * 4));
      const zone = elev > 125 ? 'Caldera Rim' : elev > 70 ? 'Slope' : 'Base';
      rows.push({
        east_km: Number((i * 0.25).toFixed(2)),
        north_km: Number((j * 0.25).toFixed(2)),
        elevation_m: Number(elev.toFixed(1)),
        slope_idx: Number((Math.abs(cone - ridge) / 25).toFixed(2)),
        zone,
      });
    }
  }
  return {
    title: 'Maunga Whau 3D Topographic Surface (16×16 Grid)',
    rows,
    gridShape: [n, n],
    defaults: {
      x: 'east_km',
      y: 'elevation_m',
      z: 'north_km',
      color: 'elevation_m',
      size: 'slope_idx',
      label: 'zone',
      geom: 'surface',
      facet: 'none',
    },
  };
}

function buildGapminderDataset() {
  const base = [
    ['USA', 'Americas', 76, 78.5, 334], ['Canada', 'Americas', 55, 82.6, 40],
    ['Brazil', 'Americas', 18, 75.8, 215], ['Mexico', 'Americas', 22, 75.1, 128],
    ['Chile', 'Americas', 28, 80.7, 19], ['Colombia', 'Americas', 19, 77.3, 52],
    ['Germany', 'Europe', 58, 81.3, 84], ['Switzerland', 'Europe', 88, 84.1, 8.8],
    ['France', 'Europe', 52, 82.9, 68], ['UK', 'Europe', 51, 81.6, 67],
    ['Norway', 'Europe', 82, 83.2, 5.5], ['Spain', 'Europe', 45, 83.8, 48],
    ['Japan', 'Asia', 46, 84.8, 124], ['S. Korea', 'Asia', 49, 83.7, 52],
    ['Singapore', 'Asia', 94, 83.9, 6], ['China', 'Asia', 24, 78.6, 1412],
    ['India', 'Asia', 10, 71.8, 1428], ['Vietnam', 'Asia', 14, 75.6, 99],
    ['Australia', 'Oceania', 62, 83.6, 26], ['New Zealand', 'Oceania', 50, 82.5, 5.2],
    ['Kenya', 'Africa', 6, 63.4, 55], ['Morocco', 'Africa', 10, 75.0, 38],
    ['S. Africa', 'Africa', 16, 65.8, 60], ['Egypt', 'Africa', 16, 71.2, 112],
  ];
  const rows = base.map(([country, continent, gdp_k, life_exp, pop_m]) => ({
    country,
    continent,
    gdp_k,
    life_exp,
    log_pop: Number(Math.log10(pop_m + 1).toFixed(2)),
    pop_m,
  }));
  return {
    title: 'Global Health & Wealth (n = 24 Nations)',
    rows,
    defaults: {
      x: 'gdp_k',
      y: 'life_exp',
      z: 'log_pop',
      color: 'continent',
      size: 'log_pop',
      label: 'country',
      geom: 'scatter+text',
      facet: 'none',
    },
  };
}

function buildAnscombe3DDataset() {
  const x1 = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5];
  const y1 = [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68];
  const y2 = [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74];
  const y3 = [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73];
  const x4 = [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8];
  const y4 = [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89];

  const rows = [];
  for (let i = 0; i < 11; i += 1) {
    rows.push({ quartet: 'I · Linear', x: x1[i], y: y1[i], z: Number((Math.sin(i) * 2 + 5).toFixed(2)), pt: `A${i + 1}` });
    rows.push({ quartet: 'II · Quadratic', x: x1[i], y: y2[i], z: Number((Math.cos(i) * 2 + 5).toFixed(2)), pt: `B${i + 1}` });
    rows.push({ quartet: 'III · Outlier', x: x1[i], y: y3[i], z: Number((i * 0.6 + 2).toFixed(2)), pt: `C${i + 1}` });
    rows.push({ quartet: 'IV · Leverage', x: x4[i], y: y4[i], z: Number((i === 7 ? 11 : i * 0.5 + 2).toFixed(2)), pt: `D${i + 1}` });
  }
  return {
    title: 'Anscombe 3D Faceted Quartet (facet_wrap)',
    rows,
    defaults: {
      x: 'x',
      y: 'y',
      z: 'z',
      color: 'quartet',
      size: 'z',
      label: 'pt',
      geom: 'scatter',
      facet: 'quartet',
    },
  };
}

function buildExoplanetDataset() {
  const rng = seededRand(777);
  const classes = [
    { kind: 'Hot Jupiter', period: [0.5, 0.5], mass: [2.4, 0.45], temp: [1450, 350] },
    { kind: 'Super-Earth', period: [1.2, 0.6], mass: [0.7, 0.35], temp: [680, 240] },
    { kind: 'Sub-Neptune', period: [1.6, 0.55], mass: [1.15, 0.3], temp: [520, 200] },
    { kind: 'Cold Giant', period: [2.8, 0.5], mass: [2.6, 0.5], temp: [180, 75] },
  ];
  const rows = [];
  let idx = 1;
  for (const cl of classes) {
    for (let i = 0; i < 45; i += 1) {
      const g = () => (rng() + rng() - 1) * 1.1;
      rows.push({
        planet: `KOI-${idx++}`,
        class: cl.kind,
        log_period_d: Number((cl.period[0] + g() * cl.period[1]).toFixed(2)),
        log_mass_e: Number((cl.mass[0] + g() * cl.mass[1]).toFixed(2)),
        temp_k: Number(Math.max(40, cl.temp[0] + g() * cl.temp[1]).toFixed(0)),
      });
    }
  }
  return {
    title: 'Exoplanet Orbital Catalog (n = 180 Worlds)',
    rows,
    defaults: {
      x: 'log_period_d',
      y: 'log_mass_e',
      z: 'temp_k',
      color: 'class',
      size: 'log_mass_e',
      label: 'planet',
      geom: 'scatter',
      facet: 'none',
    },
  };
}

function buildHarmonicSurfaceDataset(freq = 2.4) {
  const n = 20;
  const f = Math.max(0.8, Math.min(5.0, Number(freq) || 2.4));
  const rows = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const x = (i / (n - 1)) * 4 - 2;
      const z = (j / (n - 1)) * 4 - 2;
      const r = Math.sqrt(x * x + z * z) + 1e-4;
      const y = (Math.sin(r * f * Math.PI * 0.65) / (r * 0.9 + 0.45)) * 1.8;
      rows.push({
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(3)),
        z: Number(z.toFixed(2)),
        radius: Number(r.toFixed(2)),
        phase: y >= 0 ? 'Crest' : 'Trough',
      });
    }
  }
  return {
    title: `3D Interference Wave Surface (20×20 = 400 pts)`,
    rows,
    gridShape: [n, n],
    defaults: {
      x: 'x',
      y: 'y',
      z: 'z',
      color: 'y',
      size: 'radius',
      label: 'phase',
      geom: 'surface',
      facet: 'none',
    },
  };
}

function buildCustomDataset(params = {}) {
  const parsed = parseTabularText(params.customCsv || SAMPLE_GGPLOT_CSV);
  const rows = parsed.rows.length > 0 ? parsed.rows : parseTabularText(SAMPLE_GGPLOT_CSV).rows;
  const headers = parsed.headers.length > 0 ? parsed.headers : Object.keys(rows[0] || {});
  const numericCols = headers.filter((h) => rows.some((r) => typeof r[h] === 'number' && Number.isFinite(r[h])));
  const catCols = headers.filter((h) => !numericCols.includes(h));
  return {
    title: params.uploadedFilename ? `ggplot3D · ${params.uploadedFilename} (n = ${rows.length})` : `Custom CSV 3D Plot (n = ${rows.length})`,
    rows,
    defaults: {
      x: numericCols[0] || headers[0] || 'x',
      y: numericCols[1] || numericCols[0] || headers[1] || 'y',
      z: numericCols[2] || numericCols[0] || headers[2] || 'z',
      color: catCols[0] || numericCols[1] || headers[0] || 'color',
      size: numericCols[2] || numericCols[1] || numericCols[0] || 'size',
      label: catCols[0] || headers[0] || 'label',
      geom: 'scatter+text',
      facet: 'none',
    },
  };
}

function inferSchema(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { allCols: [], numericCols: [], categoricalCols: [] };
  }
  const allCols = Object.keys(rows[0]);
  const numericCols = [];
  const categoricalCols = [];
  for (const col of allCols) {
    let numCnt = 0;
    const uniq = new Set();
    for (const r of rows) {
      const v = r[col];
      if (typeof v === 'number' && Number.isFinite(v)) numCnt += 1;
      uniq.add(String(v ?? ''));
    }
    if (numCnt >= rows.length * 0.7) {
      numericCols.push(col);
      if (uniq.size <= 8) categoricalCols.push(col);
    } else {
      categoricalCols.push(col);
    }
  }
  return { allCols, numericCols, categoricalCols };
}

function computePearson(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i += 1) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom > 1e-9 ? num / denom : 0;
}

/**
 * Compiles a declarative Grammar-of-Graphics spec into normalized 3D plot geometry data.
 */
export function compileGrammarPlot(dataset, params = {}) {
  const rows = dataset.rows || [];
  const schema = inferSchema(rows);
  const defs = dataset.defaults || {};

  const pickCol = (requested, fallback, pool) => {
    if (requested && schema.allCols.includes(requested)) return requested;
    if (fallback && schema.allCols.includes(fallback)) return fallback;
    return pool[0] || schema.allCols[0] || 'x';
  };

  const aes = {
    x: pickCol(params.aesX, defs.x, schema.numericCols),
    y: pickCol(params.aesY, defs.y, schema.numericCols),
    z: pickCol(params.aesZ, defs.z, schema.numericCols),
    color: pickCol(params.aesColor, defs.color, schema.allCols),
    size: pickCol(params.aesSize, defs.size, schema.numericCols),
    label: pickCol(params.aesLabel, defs.label, schema.allCols),
  };

  const geom = ['scatter', 'line', 'surface', 'bar', 'text', 'scatter+line', 'scatter+text'].includes(params.geom)
    ? params.geom
    : defs.geom || 'scatter';
  const facetCol =
    params.facet && params.facet !== 'none' && schema.allCols.includes(params.facet)
      ? params.facet
      : params.facet === 'none'
        ? 'none'
        : defs.facet || 'none';
  const stat = ['identity', 'smooth-trend'].includes(params.stat) ? params.stat : 'identity';
  const palette = ['cyber', 'viridis', 'plasma', 'spectral'].includes(params.palette) ? params.palette : 'cyber';

  const toNum = (row, col, idx) => {
    const v = row[col];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const n = Number(v);
    return Number.isFinite(n) ? n : idx;
  };

  const xs = rows.map((r, i) => toNum(r, aes.x, i));
  const ys = rows.map((r, i) => toNum(r, aes.y, i));
  const zs = rows.map((r, i) => toNum(r, aes.z, i));
  const sizes = rows.map((r, i) => toNum(r, aes.size, i));

  const extent = (arr) => {
    if (!arr.length) return [0, 1];
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of arr) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (Math.abs(hi - lo) < 1e-6) return [lo - 0.5, hi + 0.5];
    return [lo, hi];
  };

  const xDom = extent(xs);
  const yDom = extent(ys);
  const zDom = extent(zs);
  const sizeDom = extent(sizes);

  const colorIsNumeric = schema.numericCols.includes(aes.color) && !schema.categoricalCols.includes(aes.color);
  const colorCategories = colorIsNumeric
    ? []
    : [...new Set(rows.map((r) => String(r[aes.color] ?? 'Group')))].slice(0, 16);
  const colorNums = colorIsNumeric ? rows.map((r, i) => toNum(r, aes.color, i)) : [];
  const colorDom = colorIsNumeric ? extent(colorNums) : [0, Math.max(1, colorCategories.length - 1)];

  const facetValues =
    facetCol !== 'none' ? [...new Set(rows.map((r) => String(r[facetCol] ?? 'All')))].slice(0, 9) : ['All'];

  const points = rows.map((r, i) => {
    const nx = (xs[i] - xDom[0]) / (xDom[1] - xDom[0]);
    const ny = (ys[i] - yDom[0]) / (yDom[1] - yDom[0]);
    const nz = (zs[i] - zDom[0]) / (zDom[1] - zDom[0]);
    const ns = (sizes[i] - sizeDom[0]) / (sizeDom[1] - sizeDom[0]);
    const colorKey = String(r[aes.color] ?? '0');
    const colorT = colorIsNumeric
      ? (colorNums[i] - colorDom[0]) / (colorDom[1] - colorDom[0])
      : colorCategories.indexOf(colorKey) / Math.max(1, colorCategories.length - 1);
    const facetKey = facetCol !== 'none' ? String(r[facetCol] ?? 'All') : 'All';
    const facetIdx = Math.max(0, facetValues.indexOf(facetKey));
    return {
      index: i,
      x: xs[i],
      y: ys[i],
      z: zs[i],
      nx,
      ny,
      nz,
      ns,
      colorT: Math.max(0, Math.min(1, colorT)),
      colorKey,
      facetKey,
      facetIdx,
      label: String(r[aes.label] ?? i + 1),
    };
  });

  // Simple OLS linear fit y = a + b*x in normalized space for stat_smooth()
  const rXY = computePearson(xs, ys);
  const rXZ = computePearson(xs, zs);
  const rYZ = computePearson(ys, zs);
  const n = points.length || 1;
  const meanNx = points.reduce((s, p) => s + p.nx, 0) / n;
  const meanNy = points.reduce((s, p) => s + p.ny, 0) / n;
  const meanNz = points.reduce((s, p) => s + p.nz, 0) / n;
  let covXY = 0;
  let covXZ = 0;
  let varX = 0;
  for (const p of points) {
    const dx = p.nx - meanNx;
    varX += dx * dx;
    covXY += dx * (p.ny - meanNy);
    covXZ += dx * (p.nz - meanNz);
  }
  const slopeY = varX > 1e-9 ? covXY / varX : 0;
  const slopeZ = varX > 1e-9 ? covXZ / varX : 0;
  const trendLine = [0, 1].map((t) => ({
    nx: t,
    ny: Math.max(0, Math.min(1, meanNy + slopeY * (t - meanNx))),
    nz: Math.max(0, Math.min(1, meanNz + slopeZ * (t - meanNx))),
  }));

  const formula =
    `ggplot(aes(x=${aes.x}, y=${aes.y}, z=${aes.z}, color=${aes.color}))` +
    ` + geom_${geom}()` +
    (stat === 'smooth-trend' ? ' + stat_smooth()' : '') +
    (facetCol !== 'none' ? ` + facet_wrap(~${facetCol})` : '');

  return {
    title: dataset.title,
    schema,
    aes,
    geom,
    facetCol,
    facetValues,
    stat,
    palette,
    colorIsNumeric,
    colorCategories,
    domains: { x: xDom, y: yDom, z: zDom, size: sizeDom, color: colorDom },
    gridShape: dataset.gridShape || null,
    points,
    trendLine,
    formula,
    stats: {
      rowCount: rows.length,
      colCount: schema.allCols.length,
      facetCount: facetValues.length,
      rXY,
      rXZ,
      rYZ,
      rSquared: rXY * rXY,
    },
  };
}

export const GGPLOT_PRESETS = Object.freeze([
  {
    id: 'iris-3d-morphometrics',
    name: 'Iris 3D Morphometrics (Scatter · 3 Species)',
    tags: ['ggplot', 'scatter', 'iris', '3d', 'plot', 'statistics', 'grammar'],
  },
  {
    id: 'lorenz-strange-attractor',
    name: 'Lorenz Strange Attractor (3D Trajectory · n = 360)',
    tags: ['lorenz', 'chaos', 'attractor', 'line', 'trajectory', 'ggplot', '3d'],
  },
  {
    id: 'volcano-topography-surface',
    name: 'Maunga Whau Topographic Surface (16×16 3D Mesh)',
    tags: ['surface', 'volcano', 'terrain', 'elevation', 'ggplot', 'mesh', '3d'],
  },
  {
    id: 'gapminder-global-pulse',
    name: 'Global Health & Wealth (3D Bubble + 3D Text Labels)',
    tags: ['gapminder', 'gdp', 'bubble', 'text', 'labels', 'ggplot', 'scatter'],
  },
  {
    id: 'anscombe-3d-quartet',
    name: "Anscombe's 3D Quartet (facet_wrap Small Multiples)",
    tags: ['anscombe', 'facet', 'quartet', 'small-multiples', 'ggplot', 'statistics'],
  },
  {
    id: 'exoplanet-catalog',
    name: 'Exoplanet Orbital Catalog (n = 180 Worlds)',
    tags: ['exoplanet', 'astronomy', 'scatter', 'ggplot', 'large', '3d'],
  },
  {
    id: 'harmonic-wave-surface',
    name: 'Interference Wave Surface (20×20 = 400 Surface Grid)',
    tags: ['wave', 'surface', 'harmonic', 'interference', 'ggplot', '3d'],
  },
  {
    id: 'custom-csv-ggplot',
    name: 'Upload / Paste CSV or JSON → Live 3D ggplot',
    tags: ['csv', 'json', 'upload', 'custom', 'ggplot', 'plot', 'chart'],
  },
]);

function resolveDataset(presetId, params = {}) {
  switch (presetId) {
    case 'lorenz-strange-attractor':
      return buildLorenzDataset();
    case 'volcano-topography-surface':
      return buildVolcanoSurfaceDataset();
    case 'gapminder-global-pulse':
      return buildGapminderDataset();
    case 'anscombe-3d-quartet':
      return buildAnscombe3DDataset();
    case 'exoplanet-catalog':
      return buildExoplanetDataset();
    case 'harmonic-wave-surface':
      return buildHarmonicSurfaceDataset(params.waveFreq);
    case 'custom-csv-ggplot':
      return buildCustomDataset(params);
    case 'iris-3d-morphometrics':
    default:
      return buildIrisDataset();
  }
}

function createPlotInstance(presetId = 'iris-3d-morphometrics', params = {}) {
  const safeParams = params && typeof params === 'object' ? params : {};
  const preset = GGPLOT_PRESETS.find((p) => p.id === presetId) || GGPLOT_PRESETS[0];
  const dataset = resolveDataset(preset.id, safeParams);
  // If user switched presets, only carry over aes params that exist in the new dataset schema
  const plot = compileGrammarPlot(dataset, safeParams);
  return {
    id: `${preset.id}:${plot.geom}:${plot.facetCol}:${plot.aes.x}-${plot.aes.y}-${plot.aes.z}`,
    structureId: GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
    presetId: preset.id,
    name: plot.title,
    data: plot,
    meta: { preset: preset.id },
  };
}

export const grammarOfGraphicsPlugin = {
  id: GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
  category: 'data-cubes',
  name: '3D Grammar of Graphics',
  shortName: '3D ggplot',
  symbol: '❖',
  accent: '#10b981',
  status: 'live',
  phase: 'P8.3',
  summary:
    'Native Three.js Grammar of Graphics (ggplot3D): declarative aes(x,y,z,color,size,label), scatter/line/surface/bar/text layers, stat_smooth, facet_wrap & CSV/JSON upload.',
  defaultPresetId: 'iris-3d-morphometrics',
  presets: GGPLOT_PRESETS,
  resetParamsOnPresetChange: ['geom', 'facet', 'aesX', 'aesY', 'aesZ', 'aesColor', 'aesSize', 'aesLabel'],

  paramSchema: [
    { id: 'geom', label: 'Geom Layer', type: 'select', defaultValue: '', options: [] },
    { id: 'aesX', label: 'aes(x)', type: 'select', defaultValue: '', options: [] },
    { id: 'aesY', label: 'aes(y)', type: 'select', defaultValue: '', options: [] },
    { id: 'aesZ', label: 'aes(z)', type: 'select', defaultValue: '', options: [] },
    { id: 'aesColor', label: 'aes(color)', type: 'select', defaultValue: '', options: [] },
    { id: 'facet', label: 'facet_wrap', type: 'select', defaultValue: '', options: [] },
    { id: 'stat', label: 'Stat Layer', type: 'select', defaultValue: 'identity', options: [] },
    { id: 'palette', label: 'Color Scale', type: 'select', defaultValue: 'cyber', options: [] },
    { id: 'waveFreq', label: 'Wave Frequency', type: 'range', min: 1.0, max: 4.5, step: 0.2, defaultValue: 2.4 },
    { id: 'customCsv', label: 'Paste CSV / JSON', type: 'textarea', defaultValue: SAMPLE_GGPLOT_CSV },
  ],

  getParamSchema(instance) {
    const d = instance?.data;
    const presetId = instance?.presetId || 'iris-3d-morphometrics';
    const numOpts = (d?.schema?.numericCols || ['x', 'y', 'z']).map((c) => ({ value: c, label: c }));
    const allOpts = (d?.schema?.allCols || ['x', 'y', 'z']).map((c) => ({ value: c, label: c }));
    const facetOpts = [
      { value: 'none', label: 'None (Single 3D Frame)' },
      ...(d?.schema?.categoricalCols || []).map((c) => ({ value: c, label: `~${c}` })),
    ];

    const out = [
      {
        id: 'geom',
        label: 'Geom Layer',
        type: 'select',
        half: true,
        defaultValue: d?.geom || 'scatter',
        options: [
          { value: 'scatter', label: 'geom_point (3D Scatter)' },
          { value: 'line', label: 'geom_path (3D Line)' },
          { value: 'surface', label: 'geom_surface (3D Mesh)' },
          { value: 'bar', label: 'geom_bar (3D Columns)' },
          { value: 'text', label: 'geom_text (3D Labels)' },
          { value: 'scatter+line', label: 'point + path' },
          { value: 'scatter+text', label: 'point + 3D text' },
        ],
      },
      {
        id: 'facet',
        label: 'facet_wrap',
        type: 'select',
        half: true,
        defaultValue: d?.facetCol || 'none',
        options: facetOpts,
      },
      { id: 'aesX', label: 'aes(x)', type: 'select', half: true, defaultValue: d?.aes?.x, options: numOpts.length ? numOpts : allOpts },
      { id: 'aesY', label: 'aes(y)', type: 'select', half: true, defaultValue: d?.aes?.y, options: numOpts.length ? numOpts : allOpts },
      { id: 'aesZ', label: 'aes(z)', type: 'select', half: true, defaultValue: d?.aes?.z, options: numOpts.length ? numOpts : allOpts },
      { id: 'aesColor', label: 'aes(color)', type: 'select', half: true, defaultValue: d?.aes?.color, options: allOpts },
      {
        id: 'stat',
        label: 'Stat Overlay',
        type: 'select',
        half: true,
        defaultValue: 'identity',
        options: [
          { value: 'identity', label: 'stat_identity' },
          { value: 'smooth-trend', label: 'stat_smooth (3D OLS)' },
        ],
      },
      {
        id: 'palette',
        label: 'Color Scale',
        type: 'select',
        half: true,
        defaultValue: 'cyber',
        options: [
          { value: 'cyber', label: 'Neon Prism' },
          { value: 'viridis', label: 'Viridis' },
          { value: 'plasma', label: 'Plasma' },
          { value: 'spectral', label: 'Spectral' },
        ],
      },
    ];

    if (presetId === 'harmonic-wave-surface') {
      out.push({
        id: 'waveFreq',
        label: 'Harmonic Frequency',
        type: 'range',
        min: 1.0,
        max: 4.5,
        step: 0.2,
        defaultValue: 2.4,
      });
    }

    if (presetId === 'custom-csv-ggplot') {
      out.push(
        {
          id: 'csvFile',
          label: 'Upload CSV / TSV / JSON Dataset',
          type: 'code-upload',
          accept: '.csv,.tsv,.json,.txt',
        },
        {
          id: 'customCsv',
          label: 'Live CSV / JSON Rows',
          type: 'textarea',
          placeholder: 'city,region,gdp_k,life_exp,pop_m\n...',
          defaultValue: SAMPLE_GGPLOT_CSV,
        }
      );
    }

    out.push({
      id: 'plotActions',
      label: 'Quick Grammar Actions',
      type: 'actions',
      buttons: [
        { action: 'rotate-aes', label: '↻ Cycle X→Y→Z' },
        { action: 'reset-aes', label: '⟲ Reset Grammar' },
      ],
    });

    return out;
  },

  handleAction(action, arg, { instance } = {}) {
    if (action === 'upload-code' && arg?.content) {
      return {
        params: {
          customCsv: String(arg.content),
          uploadedFilename: String(arg.filename || 'dataset.csv'),
          aesX: '',
          aesY: '',
          aesZ: '',
          aesColor: '',
          facet: 'none',
        },
        playChime: 659.25,
      };
    }
    if (action === 'rotate-aes' && instance?.data?.aes) {
      const { x, y, z } = instance.data.aes;
      return { params: { aesX: y, aesY: z, aesZ: x }, playChime: 523.25 };
    }
    if (action === 'reset-aes') {
      return {
        params: {
          aesX: '',
          aesY: '',
          aesZ: '',
          aesColor: '',
          aesSize: '',
          geom: '',
          facet: '',
          stat: 'identity',
        },
        playChime: 440,
      };
    }
    return null;
  },

  getLiveReadout(instance) {
    const d = instance?.data;
    if (!d) return null;
    return {
      primary: `geom_${d.geom}()${d.facetCol !== 'none' ? ` · ${d.stats.facetCount} facets` : ''}`,
      secondary: d.formula,
      extra: `r(x,y) = ${d.stats.rXY.toFixed(3)} · R² = ${d.stats.rSquared.toFixed(3)} · n = ${d.stats.rowCount}`,
    };
  },

  createDefault(params = {}) {
    return createPlotInstance('iris-3d-morphometrics', params);
  },

  getPreset(presetId, params = {}) {
    return createPlotInstance(presetId || 'iris-3d-morphometrics', params);
  },

  computeInvariants(instance) {
    const d = instance?.data;
    if (!d) return { items: [] };
    const s = d.stats;
    return {
      items: [
        { label: 'Observations (n)', value: String(s.rowCount), badge: `${s.colCount} cols`, tone: 'accent' },
        { label: 'Pearson r(x, y)', value: s.rXY.toFixed(3), badge: `R² = ${s.rSquared.toFixed(2)}`, tone: Math.abs(s.rXY) >= 0.6 ? 'good' : 'info' },
        { label: 'Pearson r(x, z)', value: s.rXZ.toFixed(3), tone: 'neutral' },
        { label: 'Active Geom', value: `geom_${d.geom}`, badge: d.stat === 'smooth-trend' ? '+ smooth' : 'identity', tone: 'info' },
        { label: 'Facets', value: d.facetCol === 'none' ? '1 (Global)' : `${s.facetCount} (~${d.facetCol})`, tone: 'neutral' },
        {
          label: `Y Domain (${d.aes.y})`,
          value: `[${d.domains.y[0].toFixed(1)}, ${d.domains.y[1].toFixed(1)}]`,
          tone: 'neutral',
        },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (!d) return normalizeSoundproofSpec({ structureId: GRAMMAR_OF_GRAPHICS_PLUGIN_ID });

    const numSteps = 12;
    const numPitch = 10;
    const channels = Array.from({ length: numPitch }, (_, ch) => ({
      index: ch,
      label: `${d.aes.y}[${ch + 1}]`,
      ratio: Number((1 + ch / numPitch).toFixed(4)),
    }));

    const binAccum = Array.from({ length: numSteps }, () =>
      Array.from({ length: numPitch }, () => ({ sumZ: 0, count: 0 }))
    );

    for (const p of d.points) {
      const si = Math.min(numSteps - 1, Math.max(0, Math.floor(p.nx * numSteps)));
      const ci = Math.min(numPitch - 1, Math.max(0, Math.floor(p.ny * numPitch)));
      binAccum[si][ci].sumZ += 0.35 + p.nz * 0.65;
      binAccum[si][ci].count += 1;
    }

    const steps = binAccum.map((row, si) => {
      const voices = [];
      for (let ci = 0; ci < numPitch; ci += 1) {
        if (row[ci].count > 0) {
          voices.push({
            channel: ci,
            pitchIndex: ci,
            ratio: channels[ci].ratio,
            weight: Number(Math.min(1, row[ci].sumZ / row[ci].count).toFixed(3)),
            label: `x${si + 1}·y${ci + 1}`,
          });
        }
      }
      return {
        index: si,
        label: `${d.aes.x}[${si + 1}]`,
        durationMult: 1,
        voices,
      };
    });

    return normalizeSoundproofSpec({
      structureId: GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
      instanceId: instance.id,
      title: `Grammar Sonification · ${instance.name}`,
      axisTimeLabel: `aes(x = ${d.aes.x})`,
      axisPitchLabel: `aes(y = ${d.aes.y}, z-weighted)`,
      dualityTheorem:
        '90° Soundproof Transpose swaps aes(x) and aes(y), turning a 3D scatter/surface into its inverse-function acoustic contour.',
      channels,
      steps,
    });
  },

  exportFormats: [
    { id: 'tidy-csv', label: 'Plot Dataset CSV', ext: 'csv', mime: 'text/csv;charset=utf-8' },
    { id: 'ggplot-spec', label: 'ggplot3D Spec JSON', ext: 'json', mime: 'application/json;charset=utf-8' },
  ],

  serialize(instance, formatId) {
    const d = instance?.data;
    if (!d) return '';
    if (formatId === 'ggplot-spec') {
      return JSON.stringify(
        {
          schema: 'jordanbunger.info/ggplot3d/v1',
          title: d.title,
          formula: d.formula,
          aes: d.aes,
          geom: d.geom,
          facet: d.facetCol,
          stat: d.stat,
          palette: d.palette,
          stats: d.stats,
        },
        null,
        2
      );
    }
    const header = `${d.aes.x},${d.aes.y},${d.aes.z},${d.aes.color},${d.aes.label}`;
    const lines = d.points.map((p) => `${p.x},${p.y},${p.z},${p.colorKey},${p.label}`);
    return [header, ...lines].join('\n');
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (!d) return { kind: 'incidence', incidenceMatrix: [[1]] };
    const spec = grammarOfGraphicsPlugin.toSoundproofSpec(instance);
    const M = spec.steps.map((s) => {
      const row = new Array(spec.channels.length).fill(0);
      for (const v of s.voices) row[v.channel] = 1;
      return row;
    });
    return {
      kind: 'incidence',
      name: `${d.title} (2D Density Support)`,
      rowLabels: spec.steps.map((s) => s.label),
      colLabels: spec.channels.map((c) => c.label),
      incidenceMatrix: M,
    };
  },

  fromCanonicalExchange(exchange) {
    const M = Array.isArray(exchange?.incidenceMatrix) && exchange.incidenceMatrix.length > 0
      ? exchange.incidenceMatrix
      : [[1, 0], [0, 1]];
    const rows = [];
    for (let r = 0; r < M.length; r += 1) {
      for (let c = 0; c < (M[r]?.length || 0); c += 1) {
        const w = Number(M[r][c]) || 0;
        if (w > 0) {
          rows.push({
            row_idx: r + 1,
            col_idx: c + 1,
            weight: w,
            group: exchange?.rowLabels?.[r] || `E${r + 1}`,
            label: `${exchange?.rowLabels?.[r] || `E${r + 1}`}·${exchange?.colLabels?.[c] || `V${c + 1}`}`,
          });
        }
      }
    }
    const dataset = {
      title: `${exchange?.name || 'Imported'} · 3D Incidence Plot`,
      rows: rows.length ? rows : [{ row_idx: 1, col_idx: 1, weight: 1, group: 'E1', label: 'E1·V1' }],
      defaults: {
        x: 'row_idx',
        y: 'col_idx',
        z: 'weight',
        color: 'group',
        size: 'weight',
        label: 'label',
        geom: 'scatter+text',
        facet: 'none',
      },
    };
    const plot = compileGrammarPlot(dataset, {});
    return {
      id: `ggplot-exchange-${rows.length}`,
      structureId: GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
      presetId: 'iris-3d-morphometrics',
      name: plot.title,
      data: plot,
      meta: { fromExchange: true },
    };
  },
};

/**
 * Helper converter: Melts a 3D Data Cube directly into a native 3D Grammar of Graphics plot!
 */
export function convertDataCubeToGrammarPlot(cubeInstance) {
  const d = cubeInstance?.data;
  if (!d) return grammarOfGraphicsPlugin.getPreset('iris-3d-morphometrics');
  const rows = d.cells
    .filter((c) => c.active)
    .slice(0, 1200)
    .map((c) => ({
      [d.axes[0].name]: c.x,
      [d.axes[1].name]: c.y,
      [d.axes[2].name]: c.z,
      value: c.value,
      layer: c.zLabel,
      cell: `${c.xLabel}·${c.yLabel}·${c.zLabel}`,
    }));
  const dataset = {
    title: `${d.title} → ggplot3D`,
    rows: rows.length ? rows : [{ X: 0, Y: 0, Z: 0, value: 1, layer: 'Z0', cell: '0·0·0' }],
    defaults: {
      x: d.axes[0].name,
      y: 'value',
      z: d.axes[1].name,
      color: 'layer',
      size: 'value',
      label: 'cell',
      geom: rows.length <= 80 ? 'bar' : 'scatter',
      facet: d.dims[2] <= 6 && d.dims[2] > 1 ? 'layer' : 'none',
    },
  };
  const plot = compileGrammarPlot(dataset, {});
  return {
    id: `melted-cube-${rows.length}`,
    structureId: GRAMMAR_OF_GRAPHICS_PLUGIN_ID,
    presetId: 'iris-3d-morphometrics',
    name: plot.title,
    data: plot,
    meta: { fromCube: true },
  };
}

/**
 * Helper converter: Bins any 3D Grammar of Graphics dataset into a physical 5×5×5 3D Density Data Cube!
 */
export function convertGrammarPlotToDataCube(plotInstance, transformFn) {
  const d = plotInstance?.data;
  if (!d) return null;
  const n = 5;
  const values = new Array(n * n * n).fill(0);
  for (const p of d.points) {
    const xi = Math.min(n - 1, Math.max(0, Math.floor(p.nx * n)));
    const yi = Math.min(n - 1, Math.max(0, Math.floor(p.ny * n)));
    const zi = Math.min(n - 1, Math.max(0, Math.floor(p.nz * n)));
    values[(xi * n + yi) * n + zi] += 1;
  }
  const mkLabels = (dom) =>
    Array.from({ length: n }, (_, i) => (dom[0] + ((i + 0.5) / n) * (dom[1] - dom[0])).toFixed(1));
  const base = {
    title: `${d.title} → 5×5×5 Density Cube`,
    unit: 'pts',
    axes: [
      { name: d.aes.x, labels: mkLabels(d.domains.x) },
      { name: d.aes.y, labels: mkLabels(d.domains.y) },
      { name: d.aes.z, labels: mkLabels(d.domains.z) },
    ],
    values,
    colorMode: 'viridis',
  };
  const cube = transformFn(base, {});
  return {
    id: `binned-plot-5x5x5`,
    structureId: 'data-cubes',
    presetId: 'olap-sales-cube',
    name: cube.title,
    data: cube,
    meta: { fromPlot: true },
  };
}

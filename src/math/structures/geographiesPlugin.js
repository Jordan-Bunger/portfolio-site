/**
 * P8.4 Pure-JS Plugin: 3D Geospatial Globe, Great-Circle Geodesics & Spherical Regions
 * (Zero Three.js / DOM dependencies — 100% Node unit-testable)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const GEOGRAPHIES_PLUGIN_ID = 'geographies';

const EARTH_RADIUS_KM = 6371;
const DEG2RAD = Math.PI / 180;

function clampInt(n, lo, hi, fallback) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Converts (latDeg, lonDeg) to 3D Cartesian coordinates on sphere of radius R (or 2D equirectangular map).
 */
export function latLonTo3D(latDeg, lonDeg, { radius = 1.48, projection = 'globe' } = {}) {
  if (projection === 'equirectangular') {
    return [(lonDeg / 180) * 2.25, (latDeg / 90) * 1.18, 0.04];
  }
  const lat = latDeg * DEG2RAD;
  const lon = lonDeg * DEG2RAD;
  const x = radius * Math.cos(lat) * Math.cos(lon);
  const y = radius * Math.sin(lat);
  const z = -radius * Math.cos(lat) * Math.sin(lon);
  return [x, y, z];
}

/**
 * Exact great-circle Haversine distance in kilometers.
 */
export function haversineKm(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Spherical linear interpolation along a great-circle arc with subtle altitude loft.
 */
export function sampleGeodesicArc(p1, p2, { steps = 28, radius = 1.48, projection = 'globe' } = {}) {
  const pts = [];
  if (projection === 'equirectangular') {
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const lat = p1.lat + (p2.lat - p1.lat) * t;
      const lon = p1.lon + (p2.lon - p1.lon) * t;
      const [x, y] = latLonTo3D(lat, lon, { projection });
      const loft = Math.sin(t * Math.PI) * 0.22;
      pts.push([x, y, loft + 0.05]);
    }
    return pts;
  }

  const a = latLonTo3D(p1.lat, p1.lon, { radius: 1, projection: 'globe' });
  const b = latLonTo3D(p2.lat, p2.lon, { radius: 1, projection: 'globe' });
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  const sinO = Math.sin(omega);

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    let vx;
    let vy;
    let vz;
    if (sinO < 1e-4) {
      vx = a[0] * (1 - t) + b[0] * t;
      vy = a[1] * (1 - t) + b[1] * t;
      vz = a[2] * (1 - t) + b[2] * t;
    } else {
      const s1 = Math.sin((1 - t) * omega) / sinO;
      const s2 = Math.sin(t * omega) / sinO;
      vx = a[0] * s1 + b[0] * s2;
      vy = a[1] * s1 + b[1] * s2;
      vz = a[2] * s1 + b[2] * s2;
    }
    const len = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    const alt = radius * (1 + Math.sin(t * Math.PI) * Math.min(0.24, 0.06 + omega * 0.08));
    pts.push([(vx / len) * alt, (vy / len) * alt, (vz / len) * alt]);
  }
  return pts;
}

// Simplified public-domain stylized continent polyline contours (lat, lon pairs)
export const CONTINENT_CONTOURS = Object.freeze([
  // North America
  [[60, -140], [68, -110], [52, -62], [44, -66], [26, -80], [20, -96], [14, -86], [22, -106], [33, -118], [48, -124], [60, -140]],
  // South America
  [[11, -74], [4, -52], [-6, -35], [-23, -43], [-52, -69], [-42, -74], [-15, -76], [2, -80], [11, -74]],
  // Europe
  [[37, -9], [43, -9], [50, 2], [58, 6], [69, 20], [60, 30], [46, 30], [40, 22], [44, 12], [38, 15], [37, -9]],
  // Africa
  [[36, -6], [32, 32], [12, 44], [-10, 40], [-34, 20], [-20, 12], [5, 8], [14, -17], [36, -6]],
  // Asia
  [[42, 30], [68, 42], [72, 105], [64, 168], [42, 134], [22, 114], [10, 104], [8, 77], [24, 66], [30, 48], [42, 30]],
  // Australia
  [[-12, 130], [-18, 146], [-37, 150], [-35, 116], [-20, 118], [-12, 130]],
]);

function buildGeoRaw(presetId, params = {}) {
  if (presetId === 'portfolio-journey-globe') {
    const places = [
      { id: 'bli', label: 'Bellingham', lat: 48.75, lon: -122.48, group: 'Pacific NW' },
      { id: 'bzn', label: 'Bozeman', lat: 45.68, lon: -111.04, group: 'Rockies' },
      { id: 'ber', label: 'Berlin', lat: 52.52, lon: 13.4, group: 'Europe' },
      { id: 'pit', label: 'Pittsburgh', lat: 40.44, lon: -79.99, group: 'East Coast' },
      { id: 'sea', label: 'Seattle', lat: 47.61, lon: -122.33, group: 'Pacific NW' },
      { id: 'tyo', label: 'Tokyo', lat: 35.68, lon: 139.69, group: 'Asia-Pacific' },
    ];
    const routes = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
    ];
    return { title: 'Career & Research Geodesic Journey Globe', places, routes };
  }

  if (presetId === 'submarine-fiber-cables') {
    const places = [
      { id: 'us-east1', label: 'us-east1 (SC)', lat: 33.19, lon: -80.01, group: 'Americas' },
      { id: 'us-west1', label: 'us-west1 (OR)', lat: 45.59, lon: -121.18, group: 'Americas' },
      { id: 'sa-east1', label: 'sa-east1 (SP)', lat: -23.55, lon: -46.63, group: 'Americas' },
      { id: 'eu-west3', label: 'eu-west3 (FRA)', lat: 50.11, lon: 8.68, group: 'EMEA' },
      { id: 'eu-north1', label: 'eu-north1 (HEL)', lat: 60.17, lon: 24.94, group: 'EMEA' },
      { id: 'ap-ne1', label: 'asia-ne1 (TYO)', lat: 35.68, lon: 139.69, group: 'APAC' },
      { id: 'ap-se1', label: 'asia-se1 (SIN)', lat: 1.35, lon: 103.82, group: 'APAC' },
      { id: 'au-se1', label: 'au-se1 (SYD)', lat: -33.87, lon: 151.21, group: 'APAC' },
    ];
    const routes = [
      [0, 1], [0, 2], [0, 3], [3, 4], [3, 6], [1, 5], [5, 6], [6, 7], [5, 7], [1, 7],
    ];
    return { title: 'Global Cloud & Subsea Fiber Geodesic Backbone', places, routes };
  }

  if (presetId === 'spherical-voronoi-regions') {
    const n = clampInt(params.regionCount ?? 24, 8, 64, 24);
    const places = [];
    for (let i = 0; i < n; i += 1) {
      const y = 1 - (2 * (i + 0.5)) / n;
      const lat = Math.asin(Math.max(-1, Math.min(1, y))) / DEG2RAD;
      const lon = (((i * 137.508) % 360) + 540) % 360 - 180;
      places.push({
        id: `r${i + 1}`,
        label: `R${i + 1}`,
        lat: Number(lat.toFixed(1)),
        lon: Number(lon.toFixed(1)),
        group: lat >= 0 ? 'North' : 'South',
      });
    }
    // Connect each spherical site to its 3 nearest geodesic neighbors (Delaunay triangulation on S²)
    const routes = [];
    const seen = new Set();
    for (let i = 0; i < n; i += 1) {
      const dists = [];
      for (let j = 0; j < n; j += 1) {
        if (i === j) continue;
        dists.push({ j, d: haversineKm(places[i].lat, places[i].lon, places[j].lat, places[j].lon) });
      }
      dists.sort((a, b) => a.d - b.d);
      for (const nb of dists.slice(0, 3)) {
        const key = i < nb.j ? `${i}-${nb.j}` : `${nb.j}-${i}`;
        if (!seen.has(key)) {
          seen.add(key);
          routes.push([i, nb.j]);
        }
      }
    }
    return { title: `Spherical Delaunay / Voronoi Mesh (${n} Sites on S²)`, places, routes };
  }

  // World Cities & Great-Circle Network
  const places = [
    { id: 'nyc', label: 'New York', lat: 40.71, lon: -74.01, group: 'Americas' },
    { id: 'sfo', label: 'San Francisco', lat: 37.77, lon: -122.42, group: 'Americas' },
    { id: 'mex', label: 'Mexico City', lat: 19.43, lon: -99.13, group: 'Americas' },
    { id: 'gru', label: 'São Paulo', lat: -23.55, lon: -46.63, group: 'Americas' },
    { id: 'lon', label: 'London', lat: 51.51, lon: -0.13, group: 'Europe' },
    { id: 'ber', label: 'Berlin', lat: 52.52, lon: 13.4, group: 'Europe' },
    { id: 'ist', label: 'Istanbul', lat: 41.01, lon: 28.98, group: 'Europe' },
    { id: 'cai', label: 'Cairo', lat: 30.04, lon: 31.24, group: 'Africa' },
    { id: 'cpt', label: 'Cape Town', lat: -33.92, lon: 18.42, group: 'Africa' },
    { id: 'dxb', label: 'Dubai', lat: 25.2, lon: 55.27, group: 'Asia' },
    { id: 'bom', label: 'Mumbai', lat: 19.08, lon: 72.88, group: 'Asia' },
    { id: 'sin', label: 'Singapore', lat: 1.35, lon: 103.82, group: 'Asia' },
    { id: 'tyo', label: 'Tokyo', lat: 35.68, lon: 139.69, group: 'Asia' },
    { id: 'syd', label: 'Sydney', lat: -33.87, lon: 151.21, group: 'Oceania' },
  ];
  const routes = [
    [0, 1], [0, 4], [0, 3], [1, 2], [1, 12], [2, 3], [4, 5], [5, 6],
    [6, 7], [7, 8], [7, 9], [9, 10], [10, 11], [11, 12], [11, 13], [12, 13], [4, 8],
  ];
  return { title: 'World Cities & Great-Circle Geodesics (14 Hubs)', places, routes };
}

export const GEO_PRESETS = Object.freeze([
  { id: 'world-cities-geodesics', name: 'World Cities & Great-Circle Geodesics (3D Globe)', tags: ['globe', 'geography', 'earth', 'geodesic', 'cities', 'map', 'lat', 'lon'] },
  { id: 'portfolio-journey-globe', name: 'Career & Research Journey Globe (6 Cities)', tags: ['journey', 'globe', 'bellingham', 'berlin', 'pittsburgh', 'geography'] },
  { id: 'submarine-fiber-cables', name: 'Global Cloud & Subsea Fiber Backbone (Latency)', tags: ['cloud', 'fiber', 'latency', 'globe', 'network', 'geography'] },
  { id: 'spherical-voronoi-regions', name: 'Spherical Delaunay / Geodesic Grid (up to 64 Sites)', tags: ['spherical', 'voronoi', 'delaunay', 'geodesic', 'grid', 'globe'] },
]);

function createGeoInstance(presetId = 'world-cities-geodesics', params = {}) {
  const safe = params && typeof params === 'object' ? params : {};
  const preset = GEO_PRESETS.find((p) => p.id === presetId) || GEO_PRESETS[0];
  const raw = buildGeoRaw(preset.id, safe);
  const projection = safe.projection === 'equirectangular' ? 'equirectangular' : 'globe';
  const showGraticule = safe.showGraticule !== false;
  const showContinents = safe.showContinents !== false;

  const places = raw.places.map((p, idx) => ({
    ...p,
    index: idx,
    pos: latLonTo3D(p.lat, p.lon, { radius: 1.48, projection }),
  }));

  let totalKm = 0;
  let longestKm = 0;
  let shortestKm = Infinity;
  const arcs = raw.routes.map(([from, to]) => {
    const a = places[from];
    const b = places[to];
    const km = haversineKm(a.lat, a.lon, b.lat, b.lon);
    totalKm += km;
    if (km > longestKm) longestKm = km;
    if (km < shortestKm) shortestKm = km;
    return {
      from,
      to,
      km: Math.round(km),
      fiberMs: Number((km / 200).toFixed(1)),
      points: sampleGeodesicArc(a, b, { steps: 26, radius: 1.48, projection }),
    };
  });
  if (!Number.isFinite(shortestKm)) shortestKm = 0;

  return {
    id: `${preset.id}:${projection}:${places.length}`,
    structureId: GEOGRAPHIES_PLUGIN_ID,
    presetId: preset.id,
    name: raw.title,
    data: {
      title: raw.title,
      projection,
      showGraticule,
      showContinents,
      places,
      arcs,
      stats: {
        placeCount: places.length,
        arcCount: arcs.length,
        totalKm: Math.round(totalKm),
        longestKm: Math.round(longestKm),
        shortestKm: Math.round(shortestKm),
        maxFiberMs: Number((longestKm / 200).toFixed(1)),
      },
    },
    meta: { preset: preset.id },
  };
}

export const geographiesPlugin = {
  id: GEOGRAPHIES_PLUGIN_ID,
  category: 'graphs-geometry',
  name: '3D Geographies & Geodesics',
  shortName: 'Geographies',
  symbol: '🌐',
  accent: '#0ea5e9',
  status: 'live',
  phase: 'P8.4',
  summary:
    'Interactive 3D Earth globe & Equirectangular map projection with exact (lat, lon) spherical coordinates, Haversine great-circle arcs, fiber latency & spherical Delaunay meshes.',
  defaultPresetId: 'world-cities-geodesics',
  presets: GEO_PRESETS,

  paramSchema: [
    { id: 'projection', label: 'Map Projection', type: 'select', defaultValue: 'globe', options: [] },
    { id: 'showContinents', label: 'Continent Contours', type: 'toggle', defaultValue: true },
    { id: 'showGraticule', label: 'Lat/Lon Graticule', type: 'toggle', defaultValue: true },
    { id: 'regionCount', label: 'Spherical Sites (n)', type: 'range', min: 8, max: 64, step: 4, defaultValue: 24 },
  ],

  getParamSchema(instance) {
    const pid = instance?.presetId || 'world-cities-geodesics';
    const out = [
      {
        id: 'projection',
        label: 'Projection Manifold',
        type: 'select',
        defaultValue: 'globe',
        options: [
          { value: 'globe', label: '3D Sphere S² (Globe)' },
          { value: 'equirectangular', label: '2D Equirectangular Map' },
        ],
      },
      { id: 'showContinents', label: 'Show Continent Outlines', type: 'toggle', half: true, defaultValue: true },
      { id: 'showGraticule', label: 'Show Lat/Lon Graticule', type: 'toggle', half: true, defaultValue: true },
    ];
    if (pid === 'spherical-voronoi-regions') {
      out.push({ id: 'regionCount', label: 'Spherical Sites on S²', type: 'range', min: 8, max: 64, step: 4, defaultValue: 24 });
    }
    return out;
  },

  createDefault(params = {}) {
    return createGeoInstance('world-cities-geodesics', params);
  },

  getPreset(presetId, params = {}) {
    return createGeoInstance(presetId || 'world-cities-geodesics', params);
  },

  computeInvariants(instance) {
    const s = instance?.data?.stats;
    if (!s) return { items: [] };
    return {
      items: [
        { label: 'Geo Sites / Arcs', value: `${s.placeCount} · ${s.arcCount}`, badge: instance.data.projection === 'globe' ? 'S² Globe' : '2D Map', tone: 'accent' },
        { label: 'Total Geodesic', value: `${s.totalKm.toLocaleString()} km`, tone: 'info' },
        { label: 'Longest Great-Circle', value: `${s.longestKm.toLocaleString()} km`, badge: `~${s.maxFiberMs} ms fiber`, tone: 'good' },
        { label: 'Shortest Leg', value: `${s.shortestKm.toLocaleString()} km`, tone: 'neutral' },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const d = instance?.data;
    if (!d) return normalizeSoundproofSpec({ structureId: GEOGRAPHIES_PLUGIN_ID });
    // Longitude sweeps time (-180° -> +180°), Latitude maps to harmonic pitch (-90° -> +90°)
    const numSteps = 12;
    const numPitch = 9;
    const channels = Array.from({ length: numPitch }, (_, i) => {
      const latBand = Math.round(-80 + (i / (numPitch - 1)) * 160);
      return { index: i, label: `${latBand >= 0 ? '+' : ''}${latBand}°`, ratio: Number((1 + i / numPitch).toFixed(4)) };
    });
    const buckets = Array.from({ length: numSteps }, () => []);
    for (const p of d.places) {
      const si = Math.min(numSteps - 1, Math.max(0, Math.floor(((p.lon + 180) / 360) * numSteps)));
      const ci = Math.min(numPitch - 1, Math.max(0, Math.floor(((p.lat + 90) / 180) * numPitch)));
      buckets[si].push({ channel: ci, pitchIndex: ci, ratio: channels[ci].ratio, weight: 0.85, label: p.label });
    }
    const steps = buckets.map((voices, i) => {
      const lonDeg = Math.round(-165 + i * 30);
      return { index: i, label: `${lonDeg}°`, durationMult: 1, voices };
    });
    return normalizeSoundproofSpec({
      structureId: GEOGRAPHIES_PLUGIN_ID,
      instanceId: instance.id,
      title: `Planetary Geodesic Soundproof · ${instance.name}`,
      axisTimeLabel: 'Longitude Meridian Sweep (-180° → +180°)',
      axisPitchLabel: 'Latitude Harmonic Bands (-90° → +90°)',
      dualityTheorem: '90° Transpose swaps meridians (time) with parallels (pitch), playing Earth’s North–South meridian harmonies.',
      channels,
      steps,
    });
  },

  exportFormats: [
    { id: 'geojson', label: 'GeoJSON FeatureCollection', ext: 'geojson', mime: 'application/geo+json;charset=utf-8' },
  ],

  serialize(instance) {
    const d = instance?.data;
    if (!d) return '';
    return JSON.stringify(
      {
        type: 'FeatureCollection',
        features: d.places.map((p) => ({
          type: 'Feature',
          properties: { id: p.id, name: p.label, group: p.group },
          geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
        })),
      },
      null,
      2
    );
  },

  toCanonicalExchange(instance) {
    const d = instance?.data;
    if (!d) return { kind: 'incidence', incidenceMatrix: [[1]] };
    const n = Math.min(14, d.places.length);
    const matrix = [];
    for (const arc of d.arcs.slice(0, 16)) {
      if (arc.from >= n || arc.to >= n) continue;
      const row = new Array(n).fill(0);
      row[arc.from] = 1;
      row[arc.to] = 1;
      matrix.push(row);
    }
    return {
      kind: 'incidence',
      name: `${d.title} (Route Graph)`,
      rowLabels: d.arcs.slice(0, matrix.length).map((a) => `${d.places[a.from].label}-${d.places[a.to].label}`),
      colLabels: d.places.slice(0, n).map((p) => p.label),
      incidenceMatrix: matrix.length ? matrix : [[1]],
    };
  },

  fromCanonicalExchange() {
    return createGeoInstance('world-cities-geodesics', {});
  },
};

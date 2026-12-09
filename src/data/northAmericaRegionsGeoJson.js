/**
 * Pure-JS Embedded RFC 7946 US States (50) & Canadian Provinces/Territories (13) Polygon Atlas (P11.3)
 * (Zero DOM / Three.js dependencies — 100% Node unit-testable)
 *
 * Powers the interactive 3D Globe Choropleth in AboutScene showing exact:
 *   - United States: 37 Visited (incl. 7 Lived) / 13 Unvisited
 *   - Canada: 3 Visited (BC, NS, NL) / 10 Unvisited
 */

import { latLonTo3D } from '../math/structures/geographiesPlugin.js';

export const US_LIVED_STATE_CODES = Object.freeze(['CA', 'WA', 'AZ', 'NV', 'MT', 'MA', 'PA']);

export const US_VISITED_STATE_CODES = Object.freeze([
  'AZ', 'AR', 'CA', 'CO', 'CT', 'ID', 'IL', 'IN', 'IA', 'KS',
  'KY', 'ME', 'MD', 'MA', 'MN', 'MO', 'MT', 'NE', 'NV', 'NH',
  'NJ', 'NM', 'NY', 'ND', 'OH', 'OK', 'OR', 'PA', 'SD', 'TN',
  'TX', 'UT', 'VA', 'WA', 'WV', 'WI', 'WY',
]);

export const CA_VISITED_PROVINCE_CODES = Object.freeze(['BC', 'NS', 'NL']);

const US_LIVED_SET = new Set(US_LIVED_STATE_CODES);
const US_VISITED_SET = new Set(US_VISITED_STATE_CODES);
const CA_VISITED_SET = new Set(CA_VISITED_PROVINCE_CODES);

function rectRing(west, south, east, north) {
  return [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ];
}

function makeRegion(country, code, name, ring) {
  const status =
    country === 'US'
      ? US_LIVED_SET.has(code)
        ? 'lived'
        : US_VISITED_SET.has(code)
          ? 'visited'
          : 'unvisited'
      : CA_VISITED_SET.has(code)
        ? 'visited'
        : 'unvisited';

  const pts = ring.slice(0, ring.length - 1);
  const lon = pts.reduce((a, p) => a + p[0], 0) / Math.max(1, pts.length);
  const lat = pts.reduce((a, p) => a + p[1], 0) / Math.max(1, pts.length);

  return {
    type: 'Feature',
    properties: {
      id: `${country.toLowerCase()}-${code.toLowerCase()}`,
      country,
      code,
      name,
      status, // 'lived' | 'visited' | 'unvisited'
      visited: status !== 'unvisited',
      lived: status === 'lived',
      centroidLat: Math.round(lat * 100) / 100,
      centroidLon: Math.round(lon * 100) / 100,
    },
    geometry: {
      type: 'Polygon',
      coordinates: [ring],
    },
  };
}

/**
 * Lightweight stylized RFC 7946 FeatureCollection of all 50 US states + 13 Canadian provinces/territories.
 */
export const NORTH_AMERICA_REGIONS_GEOJSON = Object.freeze({
  type: 'FeatureCollection',
  features: [
    // ======================== 50 UNITED STATES ========================
    // Pacific & Non-Contiguous
    makeRegion('US', 'WA', 'Washington', [[-124.6, 46.2], [-117.0, 46.0], [-117.0, 49.0], [-122.8, 49.0], [-124.6, 48.3], [-124.6, 46.2]]),
    makeRegion('US', 'OR', 'Oregon', [[-124.4, 42.0], [-117.0, 42.0], [-116.6, 45.6], [-117.0, 46.0], [-124.0, 46.2], [-124.4, 42.0]]),
    makeRegion('US', 'CA', 'California', [[-124.3, 42.0], [-120.0, 42.0], [-120.0, 39.0], [-114.6, 35.0], [-114.7, 32.7], [-117.1, 32.5], [-120.6, 34.6], [-122.5, 37.8], [-124.3, 40.4], [-124.3, 42.0]]),
    makeRegion('US', 'AK', 'Alaska', [[-165.0, 60.0], [-152.0, 58.0], [-141.0, 60.3], [-141.0, 69.6], [-156.5, 71.0], [-165.5, 67.5], [-165.0, 60.0]]),
    makeRegion('US', 'HI', 'Hawaii', [[-160.2, 21.8], [-157.8, 21.2], [-155.0, 19.0], [-155.9, 20.1], [-158.3, 21.6], [-160.2, 21.8]]),

    // Mountain West
    makeRegion('US', 'ID', 'Idaho', [[-117.0, 42.0], [-111.0, 42.0], [-111.0, 44.5], [-114.0, 45.6], [-116.0, 49.0], [-117.0, 49.0], [-117.0, 42.0]]),
    makeRegion('US', 'NV', 'Nevada', [[-120.0, 39.0], [-120.0, 42.0], [-114.0, 42.0], [-114.0, 36.2], [-114.6, 35.0], [-120.0, 39.0]]),
    makeRegion('US', 'MT', 'Montana', [[-116.0, 49.0], [-104.0, 49.0], [-104.0, 45.0], [-111.0, 44.5], [-114.0, 45.6], [-116.0, 49.0]]),
    makeRegion('US', 'WY', 'Wyoming', rectRing(-111.0, 41.0, -104.0, 45.0)),
    makeRegion('US', 'UT', 'Utah', [[-114.0, 37.0], [-109.0, 37.0], [-109.0, 41.0], [-111.0, 41.0], [-111.0, 42.0], [-114.0, 42.0], [-114.0, 37.0]]),
    makeRegion('US', 'CO', 'Colorado', rectRing(-109.0, 37.0, -102.0, 41.0)),
    makeRegion('US', 'AZ', 'Arizona', [[-114.7, 32.7], [-111.1, 31.3], [-109.0, 31.3], [-109.0, 37.0], [-114.0, 37.0], [-114.6, 35.0], [-114.7, 32.7]]),
    makeRegion('US', 'NM', 'New Mexico', [[-109.0, 31.3], [-106.5, 31.8], [-103.0, 32.0], [-103.0, 37.0], [-109.0, 37.0], [-109.0, 31.3]]),

    // Plains
    makeRegion('US', 'ND', 'North Dakota', rectRing(-104.0, 45.9, -96.6, 49.0)),
    makeRegion('US', 'SD', 'South Dakota', rectRing(-104.0, 43.0, -96.5, 45.9)),
    makeRegion('US', 'NE', 'Nebraska', [[-104.0, 41.0], [-102.0, 41.0], [-102.0, 40.0], [-95.3, 40.0], [-96.5, 43.0], [-104.0, 43.0], [-104.0, 41.0]]),
    makeRegion('US', 'KS', 'Kansas', rectRing(-102.0, 37.0, -94.6, 40.0)),
    makeRegion('US', 'OK', 'Oklahoma', [[-103.0, 36.5], [-100.0, 36.5], [-100.0, 34.4], [-94.4, 33.6], [-94.6, 37.0], [-103.0, 37.0], [-103.0, 36.5]]),
    makeRegion('US', 'TX', 'Texas', [[-106.5, 31.8], [-104.4, 29.6], [-101.4, 29.8], [-97.2, 26.0], [-97.2, 27.8], [-93.8, 29.7], [-94.0, 33.6], [-100.0, 34.4], [-100.0, 36.5], [-103.0, 36.5], [-103.0, 32.0], [-106.5, 31.8]]),

    // Midwest
    makeRegion('US', 'MN', 'Minnesota', [[-96.6, 43.5], [-91.2, 43.5], [-92.1, 46.7], [-89.6, 48.0], [-95.2, 49.0], [-96.6, 49.0], [-96.6, 43.5]]),
    makeRegion('US', 'IA', 'Iowa', rectRing(-96.5, 40.6, -90.2, 43.5)),
    makeRegion('US', 'MO', 'Missouri', [[-95.3, 40.6], [-90.2, 40.6], [-89.1, 36.5], [-94.6, 36.5], [-95.3, 40.6]]),
    makeRegion('US', 'WI', 'Wisconsin', [[-92.8, 42.5], [-87.8, 42.5], [-87.1, 45.2], [-90.4, 46.6], [-92.8, 45.5], [-92.8, 42.5]]),
    makeRegion('US', 'IL', 'Illinois', [[-91.4, 37.0], [-88.0, 37.2], [-87.5, 42.5], [-90.6, 42.5], [-91.4, 40.4], [-91.4, 37.0]]),
    makeRegion('US', 'MI', 'Michigan', [[-87.5, 41.7], [-83.1, 41.7], [-82.4, 45.8], [-84.8, 46.5], [-88.0, 47.0], [-87.1, 45.2], [-86.4, 42.2], [-87.5, 41.7]]),
    makeRegion('US', 'IN', 'Indiana', rectRing(-87.5, 37.8, -84.8, 41.7)),
    makeRegion('US', 'OH', 'Ohio', [[-84.8, 38.6], [-82.5, 38.4], [-80.5, 40.6], [-80.5, 42.0], [-83.1, 41.7], [-84.8, 41.7], [-84.8, 38.6]]),

    // South
    makeRegion('US', 'AR', 'Arkansas', rectRing(-94.5, 33.0, -90.0, 36.5)),
    makeRegion('US', 'LA', 'Louisiana', [[-94.0, 29.7], [-89.4, 29.1], [-89.8, 31.0], [-91.0, 33.0], [-94.0, 33.0], [-94.0, 29.7]]),
    makeRegion('US', 'MS', 'Mississippi', [[-91.5, 31.0], [-88.5, 30.3], [-88.2, 35.0], [-90.3, 35.0], [-91.5, 31.0]]),
    makeRegion('US', 'AL', 'Alabama', [[-88.5, 30.3], [-85.0, 31.0], [-85.6, 35.0], [-88.2, 35.0], [-88.5, 30.3]]),
    makeRegion('US', 'TN', 'Tennessee', [[-90.2, 35.0], [-82.0, 35.0], [-81.7, 36.6], [-89.5, 36.6], [-90.2, 35.0]]),
    makeRegion('US', 'KY', 'Kentucky', [[-89.2, 36.6], [-82.0, 36.6], [-82.5, 38.4], [-84.8, 39.0], [-87.8, 37.9], [-89.2, 36.6]]),
    makeRegion('US', 'WV', 'West Virginia', [[-82.5, 37.2], [-79.5, 37.5], [-77.8, 39.4], [-80.5, 40.5], [-82.5, 38.4], [-82.5, 37.2]]),
    makeRegion('US', 'VA', 'Virginia', [[-83.4, 36.6], [-75.9, 36.6], [-76.3, 38.2], [-77.5, 39.2], [-79.5, 38.8], [-82.5, 37.2], [-83.4, 36.6]]),
    makeRegion('US', 'NC', 'North Carolina', [[-84.2, 35.0], [-78.5, 33.9], [-75.5, 35.2], [-75.9, 36.6], [-81.7, 36.6], [-84.2, 35.0]]),
    makeRegion('US', 'SC', 'South Carolina', [[-83.2, 34.8], [-80.8, 32.1], [-78.5, 33.9], [-81.0, 35.1], [-83.2, 34.8]]),
    makeRegion('US', 'GA', 'Georgia', [[-85.6, 35.0], [-85.0, 30.7], [-81.4, 30.7], [-80.8, 32.1], [-83.2, 34.8], [-85.6, 35.0]]),
    makeRegion('US', 'FL', 'Florida', [[-87.5, 30.3], [-84.0, 30.0], [-82.8, 27.9], [-81.8, 25.1], [-80.1, 25.8], [-81.4, 30.7], [-85.0, 30.7], [-87.5, 30.3]]),

    // Mid-Atlantic & Northeast
    makeRegion('US', 'MD', 'Maryland', [[-79.5, 39.2], [-77.0, 38.4], [-75.5, 38.0], [-75.8, 39.7], [-79.5, 39.7], [-79.5, 39.2]]),
    makeRegion('US', 'DE', 'Delaware', rectRing(-75.8, 38.45, -75.05, 39.8)),
    makeRegion('US', 'PA', 'Pennsylvania', [[-80.5, 39.7], [-75.1, 39.7], [-74.8, 41.3], [-75.4, 42.0], [-80.5, 42.0], [-80.5, 39.7]]),
    makeRegion('US', 'NJ', 'New Jersey', [[-75.5, 39.1], [-74.8, 38.9], [-74.0, 40.5], [-74.2, 41.3], [-75.1, 41.0], [-75.5, 39.1]]),
    makeRegion('US', 'NY', 'New York', [[-79.7, 42.0], [-75.1, 42.0], [-74.0, 40.6], [-73.4, 41.1], [-73.4, 45.0], [-74.8, 45.0], [-76.4, 44.0], [-79.0, 43.2], [-79.7, 42.0]]),
    makeRegion('US', 'CT', 'Connecticut', rectRing(-73.7, 41.05, -71.8, 42.05)),
    makeRegion('US', 'RI', 'Rhode Island', rectRing(-71.8, 41.2, -71.1, 42.02)),
    makeRegion('US', 'MA', 'Massachusetts', [[-73.5, 42.05], [-70.0, 41.7], [-70.6, 42.85], [-73.5, 42.75], [-73.5, 42.05]]),
    makeRegion('US', 'VT', 'Vermont', rectRing(-73.4, 42.75, -71.5, 45.0)),
    makeRegion('US', 'NH', 'New Hampshire', [[-72.5, 42.75], [-70.7, 42.85], [-71.0, 45.2], [-71.5, 45.0], [-72.5, 42.75]]),
    makeRegion('US', 'ME', 'Maine', [[-71.0, 43.1], [-67.0, 44.8], [-67.8, 47.0], [-69.2, 47.4], [-71.0, 45.2], [-71.0, 43.1]]),

    // ================ 13 CANADIAN PROVINCES & TERRITORIES ================
    makeRegion('CA', 'BC', 'British Columbia', [[-139.0, 60.0], [-120.0, 60.0], [-120.0, 54.0], [-114.1, 49.0], [-123.2, 49.0], [-128.0, 52.0], [-131.5, 55.2], [-139.0, 60.0]]),
    makeRegion('CA', 'AB', 'Alberta', [[-120.0, 54.0], [-120.0, 60.0], [-110.0, 60.0], [-110.0, 49.0], [-114.1, 49.0], [-120.0, 54.0]]),
    makeRegion('CA', 'SK', 'Saskatchewan', rectRing(-110.0, 49.0, -102.0, 60.0)),
    makeRegion('CA', 'MB', 'Manitoba', [[-102.0, 49.0], [-95.2, 49.0], [-89.0, 56.8], [-94.8, 60.0], [-102.0, 60.0], [-102.0, 49.0]]),
    makeRegion('CA', 'ON', 'Ontario', [[-95.2, 49.0], [-88.0, 47.4], [-82.5, 42.2], [-74.5, 45.2], [-79.5, 47.5], [-79.5, 51.5], [-89.0, 56.8], [-95.2, 49.0]]),
    makeRegion('CA', 'QC', 'Quebec', [[-79.5, 45.2], [-71.0, 45.0], [-64.5, 48.5], [-57.5, 51.4], [-64.5, 55.0], [-64.5, 60.5], [-78.0, 62.5], [-79.5, 51.5], [-79.5, 45.2]]),
    makeRegion('CA', 'NB', 'New Brunswick', rectRing(-69.0, 45.1, -64.0, 48.0)),
    makeRegion('CA', 'NS', 'Nova Scotia', [[-66.3, 43.5], [-60.0, 45.8], [-60.8, 46.9], [-64.4, 45.8], [-66.3, 43.5]]),
    makeRegion('CA', 'PE', 'Prince Edward Island', rectRing(-64.4, 46.0, -62.0, 47.0)),
    makeRegion('CA', 'NL', 'Newfoundland and Labrador', [[-64.5, 52.0], [-55.6, 52.0], [-52.7, 46.8], [-59.2, 47.6], [-57.5, 51.4], [-64.5, 55.0], [-64.5, 60.2], [-64.5, 52.0]]),
    makeRegion('CA', 'YT', 'Yukon', [[-141.0, 60.0], [-124.0, 60.0], [-136.5, 69.0], [-141.0, 69.6], [-141.0, 60.0]]),
    makeRegion('CA', 'NT', 'Northwest Territories', [[-124.0, 60.0], [-102.0, 60.0], [-110.0, 68.5], [-136.5, 69.0], [-124.0, 60.0]]),
    makeRegion('CA', 'NU', 'Nunavut', [[-102.0, 60.0], [-82.0, 63.0], [-66.0, 64.0], [-70.0, 71.0], [-95.0, 70.0], [-110.0, 68.5], [-102.0, 60.0]]),
  ],
});

/**
 * Exact coverage statistics across US States (50) and Canadian Provinces/Territories (13).
 */
export function getNorthAmericaCoverageStats() {
  const feats = NORTH_AMERICA_REGIONS_GEOJSON.features;
  const us = feats.filter((f) => f.properties.country === 'US');
  const ca = feats.filter((f) => f.properties.country === 'CA');
  return {
    usTotal: us.length,
    usLived: us.filter((f) => f.properties.status === 'lived').length,
    usVisited: us.filter((f) => f.properties.visited).length,
    usUnvisited: us.filter((f) => !f.properties.visited).length,
    caTotal: ca.length,
    caVisited: ca.filter((f) => f.properties.visited).length,
    caUnvisited: ca.filter((f) => !f.properties.visited).length,
  };
}

/**
 * Triangulates a single RFC 7946 region ring onto the 3D sphere surface using
 * centroid fan triangulation so every patch curves smoothly over the globe.
 */
export function triangulateRegionOnSphere(ring, radius = 1.727) {
  if (!Array.isArray(ring) || ring.length < 4) return new Float32Array(0);
  const pts = ring.slice(0, ring.length - 1);
  const n = pts.length;
  const avgLon = pts.reduce((a, p) => a + p[0], 0) / n;
  const avgLat = pts.reduce((a, p) => a + p[1], 0) / n;
  const center = latLonTo3D(avgLat, avgLon, { radius, projection: 'globe' });
  const verts = pts.map(([lon, lat]) => latLonTo3D(lat, lon, { radius, projection: 'globe' }));

  const out = [];
  for (let i = 0; i < n; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    // Outward-facing winding check against center normal
    const ux = a[0] - center[0];
    const uy = a[1] - center[1];
    const uz = a[2] - center[2];
    const vx = b[0] - center[0];
    const vy = b[1] - center[1];
    const vz = b[2] - center[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const dot = nx * center[0] + ny * center[1] + nz * center[2];
    if (dot >= 0) {
      out.push(center[0], center[1], center[2], a[0], a[1], a[2], b[0], b[1], b[2]);
    } else {
      out.push(center[0], center[1], center[2], b[0], b[1], b[2], a[0], a[1], a[2]);
    }
  }
  return new Float32Array(out);
}

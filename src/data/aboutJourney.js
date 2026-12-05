/**
 * Pure-JS Career & Life Geographic Journey Model for AboutScene (Zero DOM / Three.js deps)
 *
 * Reuses Haversine great-circle math (`latLonTo3D`, `haversineKm`, `sampleGeodesicArc`)
 * from `src/math/structures/geographiesPlugin.js` and keeps bidirectional mapping
 * with `ABOUT_TOPICS` (`src/data/aboutTopics.js`).
 */

import {
  haversineKm,
  latLonTo3D,
  sampleGeodesicArc,
} from '../math/structures/geographiesPlugin.js';

const KM_TO_MI = 0.621371;
const DEG2RAD = Math.PI / 180;

export const GLOBE_RADIUS = 1.72;

/**
 * Chronological career & education chapters + priority relocation hubs.
 */
export const ABOUT_JOURNEY_STOPS = Object.freeze([
  {
    id: 'bellingham',
    order: 1,
    number: '01',
    city: 'Bellingham',
    region: 'WA, USA',
    fullLabel: 'Bellingham, WA',
    shortLabel: 'Bellingham',
    latDeg: 48.7519,
    lonDeg: -122.4787,
    kind: 'chapter',
    eraKey: 'aboutGlobe.stop.bellingham.era',
    eraFallback: 'Pacific NW Roots',
    roleKey: 'aboutGlobe.stop.bellingham.role',
    roleFallback: 'Foundations · Mathematics & Creative Tech',
    summaryKey: 'aboutGlobe.stop.bellingham.summary',
    summaryFallback:
      'Pacific Northwest starting point—sparking a long-running interest in mathematics, interactive graphics, and systems thinking.',
    linkedTopicId: 'creative-tech',
    noteIndex: 0,
  },
  {
    id: 'bozeman',
    order: 2,
    number: '02',
    city: 'Bozeman',
    region: 'MT, USA',
    fullLabel: 'Bozeman, MT',
    shortLabel: 'Bozeman',
    latDeg: 45.677,
    lonDeg: -111.0429,
    kind: 'chapter',
    eraKey: 'aboutGlobe.stop.bozeman.era',
    eraFallback: 'Montana State Univ.',
    roleKey: 'aboutGlobe.stop.bozeman.role',
    roleFallback: 'Statistical Consultant & Graduate Teaching Assistant',
    summaryKey: 'aboutGlobe.stop.bozeman.summary',
    summaryFallback:
      'Advised researchers on experimental design & clinical studies while teaching Statistics and Calculus at Montana State University.',
    linkedTopicId: 'experience',
    noteIndex: 1,
  },
  {
    id: 'berlin',
    order: 3,
    number: '03',
    city: 'Berlin',
    region: 'Germany',
    fullLabel: 'Berlin, DE',
    shortLabel: 'Berlin',
    latDeg: 52.52,
    lonDeg: 13.405,
    kind: 'chapter',
    eraKey: 'aboutGlobe.stop.berlin.era',
    eraFallback: 'International Chapter',
    roleKey: 'aboutGlobe.stop.berlin.role',
    roleFallback: 'English Dept. Internship · Berlin, DE',
    summaryKey: 'aboutGlobe.stop.berlin.summary',
    summaryFallback:
      'Transatlantic academic internship in Berlin—deepening cross-cultural communication, technical writing, and global perspective.',
    linkedTopicId: 'coordinates',
    noteIndex: 2,
  },
  {
    id: 'pittsburgh',
    order: 4,
    number: '04',
    city: 'Pittsburgh',
    region: 'PA, USA',
    fullLabel: 'Pittsburgh, PA',
    shortLabel: 'Pittsburgh',
    latDeg: 40.4406,
    lonDeg: -79.9959,
    kind: 'chapter',
    eraKey: 'aboutGlobe.stop.pittsburgh.era',
    eraFallback: 'Highmark Health',
    roleKey: 'aboutGlobe.stop.pittsburgh.role',
    roleFallback: '9 Roles · Engineer → Consultant → Manager → IC Data Engineer',
    summaryKey: 'aboutGlobe.stop.pittsburgh.summary',
    summaryFallback:
      'Progressed across 9 roles at Highmark Health—building production enterprise data pipelines, analytics products, and AI-ready platforms.',
    linkedTopicId: 'experience',
    noteIndex: 3,
  },
  {
    id: 'seattle',
    order: 5,
    number: '05',
    city: 'Seattle',
    region: 'WA, USA',
    fullLabel: 'Seattle, WA',
    shortLabel: 'Seattle',
    latDeg: 47.6062,
    lonDeg: -122.3321,
    kind: 'hub',
    eraKey: 'aboutGlobe.stop.seattle.era',
    eraFallback: 'Priority Hub · Next',
    roleKey: 'aboutGlobe.stop.seattle.role',
    roleFallback: 'Data, AI & Software Engineering · Tech & Games',
    summaryKey: 'aboutGlobe.stop.seattle.summary',
    summaryFallback:
      'Priority US relocation hub (alongside Remote, Bay Area & Pittsburgh)—targeting hands-on streaming data, cloud AI, and games engineering.',
    linkedTopicId: 'stack',
    noteIndex: 1,
  },
  {
    id: 'bay-area',
    order: 6,
    number: '06',
    city: 'Bay Area',
    region: 'CA, USA',
    fullLabel: 'Bay Area, CA',
    shortLabel: 'Bay Area',
    latDeg: 37.7749,
    lonDeg: -122.4194,
    kind: 'hub',
    eraKey: 'aboutGlobe.stop.bayArea.era',
    eraFallback: 'Priority Hub · Remote',
    roleKey: 'aboutGlobe.stop.bayArea.role',
    roleFallback: 'Open to Remote or US Relocation',
    summaryKey: 'aboutGlobe.stop.bayArea.summary',
    summaryFallback:
      'Priority US relocation hub for AI infrastructure, interactive 3D/graphics tooling, and high-craft software engineering.',
    linkedTopicId: 'coordinates',
    noteIndex: 2,
  },
]);

/**
 * Topic ID -> primary geographic stop ID mapping for bidirectional HUD/Globe sync.
 */
export const TOPIC_TO_PRIMARY_STOP = Object.freeze({
  experience: 'pittsburgh',
  stack: 'seattle',
  'creative-tech': 'bellingham',
  coordinates: 'berlin',
});

/**
 * Precomputed great-circle journey legs connecting consecutive stops.
 */
export function buildJourneyLegs({ radius = GLOBE_RADIUS, steps = 36 } = {}) {
  const legs = [];
  let cumulativeKm = 0;
  let completedKm = 0;

  for (let i = 0; i < ABOUT_JOURNEY_STOPS.length - 1; i += 1) {
    const fromStop = ABOUT_JOURNEY_STOPS[i];
    const toStop = ABOUT_JOURNEY_STOPS[i + 1];
    const km = Math.round(
      haversineKm(fromStop.latDeg, fromStop.lonDeg, toStop.latDeg, toStop.lonDeg)
    );
    const mi = Math.round(km * KM_TO_MI);
    cumulativeKm += km;
    const isHubLeg = fromStop.kind === 'hub' || toStop.kind === 'hub';
    if (!isHubLeg) {
      completedKm += km;
    }

    const points = sampleGeodesicArc(
      { lat: fromStop.latDeg, lon: fromStop.lonDeg },
      { lat: toStop.latDeg, lon: toStop.lonDeg },
      { steps, radius, projection: 'globe' }
    );

    legs.push({
      index: i,
      id: `${fromStop.id}-to-${toStop.id}`,
      fromIndex: i,
      toIndex: i + 1,
      fromId: fromStop.id,
      toId: toStop.id,
      fromLabel: fromStop.shortLabel,
      toLabel: toStop.shortLabel,
      km,
      mi,
      cumulativeKm,
      kind: isHubLeg ? 'hub' : 'chapter',
      points,
    });
  }

  return {
    legs,
    totalKm: cumulativeKm,
    totalMi: Math.round(cumulativeKm * KM_TO_MI),
    completedKm,
    completedMi: Math.round(completedKm * KM_TO_MI),
  };
}

export const ABOUT_JOURNEY_DATA = Object.freeze(buildJourneyLegs());

const STOP_INDEX_BY_ID = new Map(ABOUT_JOURNEY_STOPS.map((stop, idx) => [stop.id, idx]));

export function normalizeStopId(rawId) {
  const clean = String(rawId || '').toLowerCase().trim();
  if (!clean) return null;
  if (STOP_INDEX_BY_ID.has(clean)) return clean;
  if (clean === 'sf' || clean === 'san-francisco' || clean === 'bayarea') return 'bay-area';
  if (clean === 'pgh' || clean === 'pitt') return 'pittsburgh';
  if (clean === 'sea') return 'seattle';
  if (clean === 'ber') return 'berlin';
  if (clean === 'bzn') return 'bozeman';
  if (clean === 'bli') return 'bellingham';
  return null;
}

export function getStopIndexById(rawId) {
  const norm = normalizeStopId(rawId);
  return norm ? STOP_INDEX_BY_ID.get(norm) : -1;
}

export function getStopById(rawId) {
  const idx = getStopIndexById(rawId);
  return idx >= 0 ? ABOUT_JOURNEY_STOPS[idx] : null;
}

export function getPrimaryStopIndexForTopicId(topicId) {
  const stopId = TOPIC_TO_PRIMARY_STOP[String(topicId || '').trim()] || 'pittsburgh';
  const idx = getStopIndexById(stopId);
  return idx >= 0 ? idx : 0;
}

export function getIncomingLegForStopIndex(stopIndex) {
  if (!Number.isInteger(stopIndex) || stopIndex <= 0) return null;
  return ABOUT_JOURNEY_DATA.legs[stopIndex - 1] || null;
}

export function getOutgoingLegForStopIndex(stopIndex) {
  if (!Number.isInteger(stopIndex) || stopIndex < 0) return null;
  return ABOUT_JOURNEY_DATA.legs[stopIndex] || null;
}

export function formatLatLon(latDeg, lonDeg) {
  const latDir = latDeg >= 0 ? 'N' : 'S';
  const lonDir = lonDeg >= 0 ? 'E' : 'W';
  return `${Math.abs(latDeg).toFixed(2)}°${latDir}, ${Math.abs(lonDeg).toFixed(2)}°${lonDir}`;
}

/**
 * Pure-JS focus orientation solver matching `latLonTo3D` (globe basis):
 *   u = (cos(lat)*cos(lon), sin(lat), -cos(lat)*sin(lon))
 *
 * Computes Euler XYZ `(pitch, yaw, 0)` such that rotating `u` by `R_x(pitch) * R_y(yaw)`
 * places the pin cleanly toward the front camera azimuth & elevation while keeping North upright.
 */
export function computeGlobeFocusOrientation(
  latDeg,
  lonDeg,
  { targetAzimuth = 0, targetElevation = 0.08, maxPitch = 0.68 } = {}
) {
  const lat = Number(latDeg) * DEG2RAD;
  const lon = Number(lonDeg) * DEG2RAD;

  // After R_y(yaw): x' = cos(lat)*cos(lon + yaw), z' = -cos(lat)*sin(lon + yaw)
  // To align (x', z') with (sin(targetAzimuth), cos(targetAzimuth)):
  // lon + yaw = targetAzimuth - pi/2  =>  yaw = targetAzimuth - pi/2 - lon
  let yaw = targetAzimuth - Math.PI / 2 - lon;
  // Normalize into [-pi, pi]
  yaw = ((((yaw + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;

  const yAfterYaw = Math.sin(lat);
  const zAfterYaw = Math.cos(lat) * Math.cos(targetAzimuth);
  const elevationAngle = Math.atan2(yAfterYaw, Math.max(1e-5, zAfterYaw));
  const rawPitch = elevationAngle - targetElevation;
  const pitch = Math.max(-maxPitch, Math.min(maxPitch, rawPitch));

  return { yaw, pitch };
}

/**
 * Pure-JS rotation helper (R_x(pitch) * R_y(yaw) * v) for verifying focus orientation in Node tests.
 */
export function rotatePointByEulerXY(vec, pitch, yaw) {
  const [x, y, z] = vec;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const y1 = y;
  const z1 = -x * sy + z * cy;

  const cx = Math.cos(pitch);
  const sx = Math.sin(pitch);
  const x2 = x1;
  const y2 = y1 * cx - z1 * sx;
  const z2 = y1 * sx + z1 * cx;

  return [x2, y2, z2];
}

/**
 * Convenience helper returning the 3D surface position of a stop via geographiesPlugin's latLonTo3D.
 */
export function getStopSurfacePosition(stop, radius = GLOBE_RADIUS) {
  return latLonTo3D(stop.latDeg, stop.lonDeg, { radius, projection: 'globe' });
}

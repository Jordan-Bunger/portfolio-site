/**
 * Pure-JS Career & Life Geographic Journey Model for AboutScene (P11.3 Expanded)
 * (Zero DOM / Three.js deps — 100% Node unit-testable)
 *
 * Includes:
 *   - 14 chronological Lived chapters (1989 Oakland → 2018–Present Pittsburgh)
 *     mapped onto 10 deduplicated physical 3D city pins so repeated cities
 *     (Bellingham, Redlands) never overlap on the globe.
 *   - 2 Priority Relocation Hubs (Seattle, WA · Bay Area, CA)
 *   - 10 Visited international & regional highlights with opt-in chronological
 *     Trip Arcs radiating from whichever Lived chapter was active at the time!
 *   - Full US (37/50) & Canada (3/13) coverage via `northAmericaRegionsGeoJson.js`.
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
 * Complete chronological timeline: 14 Lived chapters + 2 Priority Relocation Hubs.
 */
export const ABOUT_JOURNEY_STOPS = Object.freeze([
  {
    id: 'oakland',
    cityKey: 'oakland',
    order: 1,
    number: '01',
    city: 'Oakland',
    region: 'CA, USA',
    fullLabel: 'Oakland, CA',
    shortLabel: 'Oakland',
    latDeg: 37.8044,
    lonDeg: -122.2712,
    kind: 'lived',
    yearLabel: '1989',
    eraKey: 'aboutGlobe.stop.oakland.era',
    eraFallback: 'Born · 1989',
    roleKey: 'aboutGlobe.stop.oakland.role',
    roleFallback: 'Born in Oakland, California',
    summaryKey: 'aboutGlobe.stop.oakland.summary',
    summaryFallback: 'Born in Oakland, CA in 1989 before relocating north to the Pacific Northwest.',
    linkedTopicId: 'coordinates',
    noteIndex: 0,
  },
  {
    id: 'bellingham',
    cityKey: 'bellingham',
    order: 2,
    number: '02',
    city: 'Bellingham',
    region: 'WA, USA',
    fullLabel: 'Bellingham, WA',
    shortLabel: 'Bellingham',
    latDeg: 48.7519,
    lonDeg: -122.4787,
    kind: 'lived',
    yearLabel: '~1993–2007',
    eraKey: 'aboutGlobe.stop.bellingham.era',
    eraFallback: 'Raised K–12 · ~1993–2007',
    roleKey: 'aboutGlobe.stop.bellingham.role',
    roleFallback: 'Happy Valley Elem · Fairhaven Middle · Sehome High School',
    summaryKey: 'aboutGlobe.stop.bellingham.summary',
    summaryFallback:
      'Moved at age 4 (~1993) and raised K–12 in Bellingham, WA; attended Happy Valley Elementary, Fairhaven Middle School, and earned a high school diploma from Sehome High School (debate team).',
    linkedTopicId: 'creative-tech',
    noteIndex: 0,
  },
  {
    id: 'redlands-2007',
    cityKey: 'redlands',
    order: 3,
    number: '03',
    city: 'Redlands',
    region: 'CA, USA',
    fullLabel: 'Redlands, CA',
    shortLabel: 'Redlands',
    latDeg: 34.0556,
    lonDeg: -117.1825,
    kind: 'lived',
    yearLabel: 'Fall 2007',
    eraKey: 'aboutGlobe.stop.redlands2007.era',
    eraFallback: 'Univ. of Redlands · Fall 2007',
    roleKey: 'aboutGlobe.stop.redlands2007.role',
    roleFallback: 'Sociology & Anthropology · German · Human-Animal Studies',
    summaryKey: 'aboutGlobe.stop.redlands2007.summary',
    summaryFallback:
      'Attended the University of Redlands studying Sociology & Anthropology, German, and Human-Animal Studies, and participated on the debate team.',
    linkedTopicId: 'coordinates',
    noteIndex: 1,
  },
  {
    id: 'bellingham-2008',
    cityKey: 'bellingham',
    order: 4,
    number: '04',
    city: 'Bellingham',
    region: 'WA, USA',
    fullLabel: 'Bellingham, WA',
    shortLabel: 'Bellingham',
    latDeg: 48.7519,
    lonDeg: -122.4787,
    kind: 'lived',
    yearLabel: 'Summer 2008',
    eraKey: 'aboutGlobe.stop.bellingham2008.era',
    eraFallback: 'Summer 2008',
    roleKey: 'aboutGlobe.stop.bellingham2008.role',
    roleFallback: 'Home from School for the Summer',
    summaryKey: 'aboutGlobe.stop.bellingham2008.summary',
    summaryFallback: 'Returned home to Bellingham, WA between academic years at the University of Redlands.',
    linkedTopicId: 'creative-tech',
    noteIndex: 0,
  },
  {
    id: 'redlands-2008',
    cityKey: 'redlands',
    order: 5,
    number: '05',
    city: 'Redlands',
    region: 'CA, USA',
    fullLabel: 'Redlands, CA',
    shortLabel: 'Redlands',
    latDeg: 34.0556,
    lonDeg: -117.1825,
    kind: 'lived',
    yearLabel: 'Fall 2008',
    eraKey: 'aboutGlobe.stop.redlands2008.era',
    eraFallback: 'Univ. of Redlands · Fall 2008',
    roleKey: 'aboutGlobe.stop.redlands2008.role',
    roleFallback: 'President of the German Club',
    summaryKey: 'aboutGlobe.stop.redlands2008.summary',
    summaryFallback:
      'Continued at the University of Redlands studying Sociology & Anthropology, German, and Human-Animal Studies while serving as President of the German Club.',
    linkedTopicId: 'coordinates',
    noteIndex: 1,
  },
  {
    id: 'bellingham-2009',
    cityKey: 'bellingham',
    order: 6,
    number: '06',
    city: 'Bellingham',
    region: 'WA, USA',
    fullLabel: 'Bellingham, WA',
    shortLabel: 'Bellingham',
    latDeg: 48.7519,
    lonDeg: -122.4787,
    kind: 'lived',
    yearLabel: 'Summer 2009',
    eraKey: 'aboutGlobe.stop.bellingham2009.era',
    eraFallback: 'Summer 2009',
    roleKey: 'aboutGlobe.stop.bellingham2009.role',
    roleFallback: 'Home Before Study Abroad in Berlin',
    summaryKey: 'aboutGlobe.stop.bellingham2009.summary',
    summaryFallback: 'Home in Bellingham, WA for the summer ahead of a year studying abroad in Berlin, Germany.',
    linkedTopicId: 'creative-tech',
    noteIndex: 0,
  },
  {
    id: 'berlin',
    cityKey: 'berlin',
    order: 7,
    number: '07',
    city: 'Berlin',
    region: 'Germany',
    fullLabel: 'Berlin, DE',
    shortLabel: 'Berlin',
    latDeg: 52.52,
    lonDeg: 13.405,
    kind: 'lived',
    yearLabel: '2009–2010',
    eraKey: 'aboutGlobe.stop.berlin.era',
    eraFallback: 'Humboldt-Universität · 2009–2010',
    roleKey: 'aboutGlobe.stop.berlin.role',
    roleFallback: 'Study Abroad · Social Sciences & German',
    summaryKey: 'aboutGlobe.stop.berlin.summary',
    summaryFallback:
      'Studied abroad in Berlin, Germany for one year at Humboldt-Universität zu Berlin focusing on social sciences and German, traveling across Central Europe by train.',
    linkedTopicId: 'coordinates',
    noteIndex: 2,
  },
  {
    id: 'bellingham-wwu',
    cityKey: 'bellingham',
    order: 8,
    number: '08',
    city: 'Bellingham',
    region: 'WA, USA',
    fullLabel: 'Bellingham, WA',
    shortLabel: 'Bellingham',
    latDeg: 48.7519,
    lonDeg: -122.4787,
    kind: 'lived',
    yearLabel: '2010–2011',
    eraKey: 'aboutGlobe.stop.bellinghamWwu.era',
    eraFallback: 'Western Washington Univ. · 2010–2011',
    roleKey: 'aboutGlobe.stop.bellinghamWwu.role',
    roleFallback: 'B.S. in Sociology (2011) · Studied German',
    summaryKey: 'aboutGlobe.stop.bellinghamWwu.summary',
    summaryFallback:
      'Returned to Bellingham, WA and graduated from Western Washington University in 2011 with a Bachelor of Science in Sociology (also studied German).',
    linkedTopicId: 'creative-tech',
    noteIndex: 0,
  },
  {
    id: 'phoenix',
    cityKey: 'phoenix',
    order: 9,
    number: '09',
    city: 'Phoenix',
    region: 'AZ, USA',
    fullLabel: 'Phoenix, AZ',
    shortLabel: 'Phoenix',
    latDeg: 33.4484,
    lonDeg: -112.074,
    kind: 'lived',
    yearLabel: 'Spring 2012',
    eraKey: 'aboutGlobe.stop.phoenix.era',
    eraFallback: 'Spring 2012',
    roleKey: 'aboutGlobe.stop.phoenix.role',
    roleFallback: 'Between Undergrad & Grad School',
    summaryKey: 'aboutGlobe.stop.phoenix.summary',
    summaryFallback: 'Lived with family in Phoenix, AZ in between undergraduate and graduate school.',
    linkedTopicId: 'coordinates',
    noteIndex: 1,
  },
  {
    id: 'las-vegas',
    cityKey: 'las-vegas',
    order: 10,
    number: '10',
    city: 'Las Vegas',
    region: 'NV, USA',
    fullLabel: 'Las Vegas, NV',
    shortLabel: 'Las Vegas',
    latDeg: 36.1699,
    lonDeg: -115.1398,
    kind: 'lived',
    yearLabel: 'Summer 2012',
    eraKey: 'aboutGlobe.stop.lasVegas.era',
    eraFallback: 'Summer 2012',
    roleKey: 'aboutGlobe.stop.lasVegas.role',
    roleFallback: 'Between Undergrad & Grad School',
    summaryKey: 'aboutGlobe.stop.lasVegas.summary',
    summaryFallback: 'Lived with family in Las Vegas, NV in between undergraduate and graduate school.',
    linkedTopicId: 'coordinates',
    noteIndex: 1,
  },
  {
    id: 'bozeman',
    cityKey: 'bozeman',
    order: 11,
    number: '11',
    city: 'Bozeman',
    region: 'MT, USA',
    fullLabel: 'Bozeman, MT',
    shortLabel: 'Bozeman',
    latDeg: 45.677,
    lonDeg: -111.0429,
    kind: 'lived',
    yearLabel: '2012–2015',
    eraKey: 'aboutGlobe.stop.bozeman.era',
    eraFallback: 'Montana State Univ. · 2012–2015',
    roleKey: 'aboutGlobe.stop.bozeman.role',
    roleFallback: 'M.S. Statistics (2015) · GTA & Statistical Consultant',
    summaryKey: 'aboutGlobe.stop.bozeman.summary',
    summaryFallback:
      'Studied at Montana State University–Bozeman (M.S. Statistics, 2015). Worked as a Graduate Teaching Assistant (Calculus, Statistics), Math Learning Center & private tutor, and Statistical Consultant (2014–2015, biology & medicine projects).',
    linkedTopicId: 'experience',
    noteIndex: 1,
  },
  {
    id: 'walnut-creek',
    cityKey: 'walnut-creek',
    order: 12,
    number: '12',
    city: 'Walnut Creek',
    region: 'CA, USA',
    fullLabel: 'Walnut Creek, CA',
    shortLabel: 'Walnut Creek',
    latDeg: 37.9101,
    lonDeg: -122.0652,
    kind: 'lived',
    yearLabel: 'Spring 2015',
    eraKey: 'aboutGlobe.stop.walnutCreek.era',
    eraFallback: 'Spring 2015',
    roleKey: 'aboutGlobe.stop.walnutCreek.role',
    roleFallback: 'Bay Area Transition Before First Full-Time Role',
    summaryKey: 'aboutGlobe.stop.walnutCreek.summary',
    summaryFallback: 'Lived with family in Walnut Creek, CA after graduate school before launching a full-time analytics career.',
    linkedTopicId: 'coordinates',
    noteIndex: 2,
  },
  {
    id: 'boston',
    cityKey: 'boston',
    order: 13,
    number: '13',
    city: 'Boston',
    region: 'MA, USA',
    fullLabel: 'Boston, MA',
    shortLabel: 'Boston',
    latDeg: 42.3601,
    lonDeg: -71.0589,
    kind: 'lived',
    yearLabel: '2015–2018',
    eraKey: 'aboutGlobe.stop.boston.era',
    eraFallback: 'athenahealth · 2015–2018',
    roleKey: 'aboutGlobe.stop.boston.role',
    roleFallback: 'Business Intelligence Analyst · athenahealth',
    summaryKey: 'aboutGlobe.stop.boston.summary',
    summaryFallback:
      'Moved to Boston, MA in Fall 2015 to work as a Business Intelligence Analyst at athenahealth building healthcare data products and reporting systems.',
    linkedTopicId: 'experience',
    noteIndex: 2,
  },
  {
    id: 'pittsburgh',
    cityKey: 'pittsburgh',
    order: 14,
    number: '14',
    city: 'Pittsburgh',
    region: 'PA, USA',
    fullLabel: 'Pittsburgh, PA',
    shortLabel: 'Pittsburgh',
    latDeg: 40.4406,
    lonDeg: -79.9959,
    kind: 'lived',
    yearLabel: '2018–Present',
    eraKey: 'aboutGlobe.stop.pittsburgh.era',
    eraFallback: 'Highmark Health · 2018–Present',
    roleKey: 'aboutGlobe.stop.pittsburgh.role',
    roleFallback: '9 Roles · Data & AI Engineering (Current Base)',
    summaryKey: 'aboutGlobe.stop.pittsburgh.summary',
    summaryFallback:
      'Moved to Pittsburgh, PA in Summer 2018; progressed across 9 roles at Highmark Health across Data & AI Engineering, analytics, and platform leadership. Currently based here and open to Remote or US Relocation.',
    linkedTopicId: 'experience',
    noteIndex: 3,
  },
  {
    id: 'seattle',
    cityKey: 'seattle',
    order: 15,
    number: 'H1',
    city: 'Seattle',
    region: 'WA, USA',
    fullLabel: 'Seattle, WA',
    shortLabel: 'Seattle',
    latDeg: 47.6062,
    lonDeg: -122.3321,
    kind: 'hub',
    yearLabel: 'Priority Hub',
    eraKey: 'aboutGlobe.stop.seattle.era',
    eraFallback: 'Priority Relocation Hub',
    roleKey: 'aboutGlobe.stop.seattle.role',
    roleFallback: 'Data, AI & Software Engineering · Tech & Games',
    summaryKey: 'aboutGlobe.stop.seattle.summary',
    summaryFallback:
      'Priority US relocation hub (alongside Remote, Bay Area & Pittsburgh) targeting hands-on streaming data, cloud AI, and games engineering.',
    linkedTopicId: 'stack',
    noteIndex: 1,
  },
  {
    id: 'bay-area',
    cityKey: 'bay-area',
    order: 16,
    number: 'H2',
    city: 'Bay Area',
    region: 'CA, USA',
    fullLabel: 'Bay Area, CA',
    shortLabel: 'Bay Area',
    latDeg: 37.7749,
    lonDeg: -122.4194,
    kind: 'hub',
    yearLabel: 'Priority Hub',
    eraKey: 'aboutGlobe.stop.bayArea.era',
    eraFallback: 'Priority Relocation Hub',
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
 * Visited international & regional destinations anchored to whichever Lived chapter was active during the trip.
 */
export const ABOUT_VISITED_PLACES = Object.freeze([
  {
    id: 'japan-2003',
    city: 'Okinawa & Tokyo',
    region: 'Japan',
    fullLabel: 'Okinawa & Tokyo, Japan',
    shortLabel: 'Japan',
    latDeg: 35.6762,
    lonDeg: 139.6503,
    kind: 'visited',
    yearLabel: '2003',
    anchorStopId: 'bellingham',
    summary: 'Visited Okinawa and Tokyo in 2003 (including layovers in Taipei).',
  },
  {
    id: 'taiwan-2006',
    city: 'Taipei & Taroko Gorge',
    region: 'Taiwan',
    fullLabel: 'Taipei & Taroko Gorge, Taiwan',
    shortLabel: 'Taiwan',
    latDeg: 25.033,
    lonDeg: 121.5654,
    kind: 'visited',
    yearLabel: '2006',
    anchorStopId: 'bellingham',
    summary: 'Explored Taipei and across Taiwan including Taroko Gorge in 2006.',
  },
  {
    id: 'denmark-2009',
    city: 'Copenhagen',
    region: 'Denmark',
    fullLabel: 'Copenhagen, Denmark',
    shortLabel: 'Denmark',
    latDeg: 55.6761,
    lonDeg: 12.5683,
    kind: 'visited',
    yearLabel: '2009/2010',
    anchorStopId: 'berlin',
    summary: 'Layover in Copenhagen traveling to and from study abroad in Berlin (2009/2010).',
  },
  {
    id: 'czech-2009',
    city: 'Prague',
    region: 'Czech Republic',
    fullLabel: 'Prague, Czech Republic',
    shortLabel: 'Czechia',
    latDeg: 50.0755,
    lonDeg: 14.4378,
    kind: 'visited',
    yearLabel: '2009',
    anchorStopId: 'berlin',
    summary: 'Traveled by train to Prague and elsewhere in the Czech Republic (2009).',
  },
  {
    id: 'slovakia-2009',
    city: 'Bratislava & High Tatras',
    region: 'Slovakia',
    fullLabel: 'Bratislava & High Tatras, Slovakia',
    shortLabel: 'Slovakia',
    latDeg: 48.1486,
    lonDeg: 17.1077,
    kind: 'visited',
    yearLabel: '2009',
    anchorStopId: 'berlin',
    summary: 'Traveled by train to Bratislava, the High Tatra mountains, and elsewhere in Slovakia (2009).',
  },
  {
    id: 'austria-2010',
    city: 'Vienna',
    region: 'Austria',
    fullLabel: 'Vienna, Austria',
    shortLabel: 'Austria',
    latDeg: 48.2082,
    lonDeg: 16.3738,
    kind: 'visited',
    yearLabel: '2010',
    anchorStopId: 'berlin',
    summary: 'Visited Vienna, Austria in 2010 during study abroad year in Europe.',
  },
  {
    id: 'mexico-2019',
    city: 'Jalisco',
    region: 'Mexico',
    fullLabel: 'Jalisco, Mexico',
    shortLabel: 'Mexico',
    latDeg: 20.6597,
    lonDeg: -103.3496,
    kind: 'visited',
    yearLabel: 'Dec 2019 – Jan 2020',
    anchorStopId: 'pittsburgh',
    summary: 'Visited Jalisco state, Mexico to celebrate New Year’s (Dec 2019 – Jan 2020).',
  },
  {
    id: 'canada-bc',
    city: 'British Columbia',
    region: 'Canada',
    fullLabel: 'British Columbia, Canada',
    shortLabel: 'BC, CA',
    latDeg: 49.2827,
    lonDeg: -123.1207,
    kind: 'visited',
    yearLabel: 'Many Visits',
    anchorStopId: 'bellingham',
    summary: 'Visited British Columbia many times over the years from nearby Bellingham, WA.',
  },
  {
    id: 'canada-ns',
    city: 'Nova Scotia',
    region: 'Canada',
    fullLabel: 'Nova Scotia, Canada',
    shortLabel: 'Nova Scotia',
    latDeg: 44.6488,
    lonDeg: -63.5752,
    kind: 'visited',
    yearLabel: 'Canada Visit',
    anchorStopId: 'boston',
    summary: 'Visited Maritime Canada including Nova Scotia.',
  },
  {
    id: 'canada-nl',
    city: 'Newfoundland & Labrador',
    region: 'Canada',
    fullLabel: 'Newfoundland & Labrador, Canada',
    shortLabel: 'Newfoundland',
    latDeg: 47.5615,
    lonDeg: -52.7126,
    kind: 'visited',
    yearLabel: 'Canada Visit',
    anchorStopId: 'pittsburgh',
    summary: 'Visited Newfoundland & Labrador on the Atlantic coast of Canada.',
  },
]);

/**
 * Deduplicates physical 3D globe pins per unique cityKey so repeated timeline cities
 * (Bellingham ×4, Redlands ×2) never stack on top of each other on the 3D sphere.
 */
export function buildDeduplicatedCityPins() {
  const byCity = new Map();
  ABOUT_JOURNEY_STOPS.forEach((stop, stopIndex) => {
    const key = stop.cityKey || stop.id;
    if (!byCity.has(key)) {
      byCity.set(key, {
        cityKey: key,
        primaryStopIndex: stopIndex,
        stopIndices: [stopIndex],
        primaryStop: stop,
        kind: stop.kind,
        latDeg: stop.latDeg,
        lonDeg: stop.lonDeg,
        shortLabel: stop.shortLabel,
        number: stop.number,
      });
    } else {
      const entry = byCity.get(key);
      entry.stopIndices.push(stopIndex);
    }
  });
  return [...byCity.values()];
}

export const ABOUT_CITY_PINS = Object.freeze(buildDeduplicatedCityPins());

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
 * Precomputed great-circle journey legs connecting consecutive chronological stops.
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
      kind: isHubLeg ? 'hub' : 'lived',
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

const STOP_INDEX_BY_ID = new Map(ABOUT_JOURNEY_STOPS.map((stop, idx) => [stop.id, idx]));

/**
 * Builds opt-in great-circle Trip Arcs radiating from whichever Lived chapter was active during each trip.
 */
export function buildVisitedTripArcs({ radius = GLOBE_RADIUS, steps = 32 } = {}) {
  return ABOUT_VISITED_PLACES.map((place) => {
    const anchorIdx = STOP_INDEX_BY_ID.get(place.anchorStopId);
    const anchor = (anchorIdx !== undefined ? ABOUT_JOURNEY_STOPS[anchorIdx] : null) || ABOUT_JOURNEY_STOPS[0];
    const km = Math.round(
      haversineKm(anchor.latDeg, anchor.lonDeg, place.latDeg, place.lonDeg)
    );
    const points = sampleGeodesicArc(
      { lat: anchor.latDeg, lon: anchor.lonDeg },
      { lat: place.latDeg, lon: place.lonDeg },
      { steps, radius, projection: 'globe' }
    );
    return {
      id: `trip-${anchor.id}-to-${place.id}`,
      visitedId: place.id,
      anchorStopId: anchor.id,
      anchorLabel: anchor.shortLabel,
      destinationLabel: place.shortLabel,
      yearLabel: place.yearLabel,
      km,
      mi: Math.round(km * KM_TO_MI),
      points,
    };
  });
}

export const ABOUT_JOURNEY_DATA = Object.freeze(buildJourneyLegs());
export const ABOUT_TRIP_ARCS = Object.freeze(buildVisitedTripArcs());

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
  if (clean === 'oak') return 'oakland';
  if (clean === 'redlands') return 'redlands-2007';
  if (clean === 'phx') return 'phoenix';
  if (clean === 'vegas' || clean === 'lasvegas') return 'las-vegas';
  if (clean === 'bos') return 'boston';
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

export function getStopSurfacePosition(stop, radius = GLOBE_RADIUS) {
  return latLonTo3D(stop.latDeg, stop.lonDeg, { radius, projection: 'globe' });
}

export function rotatePointByEulerXY(vec, pitch, yaw) {
  const [x0, y0, z0] = vec;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x0 * cy + z0 * sy;
  const y1 = y0;
  const z1 = -x0 * sy + z0 * cy;

  const cx = Math.cos(pitch);
  const sx = Math.sin(pitch);
  return [x1, y1 * cx - z1 * sx, y1 * sx + z1 * cx];
}

export function computeGlobeFocusOrientation(
  latDeg,
  lonDeg,
  { targetAzimuth = -0.18, targetElevation = 0.06 } = {}
) {
  const [x, y, z] = latLonTo3D(latDeg, lonDeg, { radius: 1, projection: 'globe' });
  const currentAzimuth = Math.atan2(x, z);
  const yaw = targetAzimuth - currentAzimuth;
  const horiz = Math.hypot(x, z);
  const currentElevation = Math.atan2(y, Math.max(horiz, 1e-6));
  const pitch = Math.max(-0.95, Math.min(0.95, currentElevation - targetElevation));
  return { yaw, pitch };
}

export function formatLatLon(latDeg, lonDeg) {
  const latHemi = latDeg >= 0 ? 'N' : 'S';
  const lonHemi = lonDeg >= 0 ? 'E' : 'W';
  return `${Math.abs(latDeg).toFixed(2)}°${latHemi}, ${Math.abs(lonDeg).toFixed(2)}°${lonHemi}`;
}

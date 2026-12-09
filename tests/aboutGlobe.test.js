import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WORLD_GEOJSON,
  extractGeoJsonLineSegments,
  getGeoJsonStats,
} from '../src/data/worldGeoJson.js';
import {
  ABOUT_CITY_PINS,
  ABOUT_JOURNEY_DATA,
  ABOUT_JOURNEY_STOPS,
  ABOUT_TRIP_ARCS,
  ABOUT_VISITED_PLACES,
  GLOBE_RADIUS,
  TOPIC_TO_PRIMARY_STOP,
  buildJourneyLegs,
  computeGlobeFocusOrientation,
  formatLatLon,
  getIncomingLegForStopIndex,
  getPrimaryStopIndexForTopicId,
  getStopById,
  getStopIndexById,
  getStopSurfacePosition,
  normalizeStopId,
  rotatePointByEulerXY,
} from '../src/data/aboutJourney.js';
import {
  NORTH_AMERICA_REGIONS_GEOJSON,
  getNorthAmericaCoverageStats,
  triangulateRegionOnSphere,
} from '../src/data/northAmericaRegionsGeoJson.js';
import { ABOUT_TOPICS } from '../src/data/aboutTopics.js';
import { latLonTo3D } from '../src/math/structures/geographiesPlugin.js';
import {
  buildCanonicalQueryString,
  parseCanonicalQueryString,
} from '../src/services/deepLinkRouter.js';
import { resolveBreadcrumbState } from '../src/math/siteHierarchy.js';

test('Embedded WORLD_GEOJSON is valid RFC 7946 with country & US state/province layers', () => {
  assert.equal(WORLD_GEOJSON.type, 'FeatureCollection');
  assert.ok(Array.isArray(WORLD_GEOJSON.features) && WORLD_GEOJSON.features.length >= 20);

  const stats = getGeoJsonStats(WORLD_GEOJSON);
  assert.ok(stats.countryFeatures >= 15, 'Expected comprehensive stylized world country features');
  assert.ok(stats.stateFeatures >= 5, 'Expected US state & Canadian province border features');

  const checkCoord = ([lon, lat], featureId) => {
    assert.ok(
      Number.isFinite(lon) && lon >= -180 && lon <= 180,
      `Out-of-range longitude ${lon} in ${featureId}`
    );
    assert.ok(
      Number.isFinite(lat) && lat >= -90 && lat <= 90,
      `Out-of-range latitude ${lat} in ${featureId}`
    );
  };

  for (const feat of WORLD_GEOJSON.features) {
    assert.equal(feat.type, 'Feature');
    const id = feat.properties?.id;
    assert.ok(id, 'Feature missing id');
    const geom = feat.geometry;
    if (geom.type === 'LineString') {
      geom.coordinates.forEach((c) => checkCoord(c, id));
    } else if (geom.type === 'MultiLineString' || geom.type === 'Polygon') {
      geom.coordinates.forEach((ring) => ring.forEach((c) => checkCoord(c, id)));
    } else if (geom.type === 'MultiPolygon') {
      geom.coordinates.forEach((poly) =>
        poly.forEach((ring) => ring.forEach((c) => checkCoord(c, id)))
      );
    }
  }

  const countrySegs = extractGeoJsonLineSegments(WORLD_GEOJSON, {
    radius: GLOBE_RADIUS,
    layer: 'country',
  });
  const stateSegs = extractGeoJsonLineSegments(WORLD_GEOJSON, {
    radius: GLOBE_RADIUS,
    layer: 'state',
  });
  assert.ok(countrySegs.length > 0 && countrySegs.length % 6 === 0);
  assert.ok(stateSegs.length > 0 && stateSegs.length % 6 === 0);
  assert.ok(countrySegs.every((v) => Number.isFinite(v)));
  assert.ok(stateSegs.every((v) => Number.isFinite(v)));
});

test('P11.3 Expanded Career & Life journey (14 Lived chapters + 2 Hubs + 10 Visited) & great-circle legs', () => {
  assert.equal(ABOUT_JOURNEY_STOPS.length, 16);
  const livedStops = ABOUT_JOURNEY_STOPS.filter((s) => s.kind === 'lived');
  const hubStops = ABOUT_JOURNEY_STOPS.filter((s) => s.kind === 'hub');
  assert.equal(livedStops.length, 14);
  assert.equal(hubStops.length, 2);

  // Deduplicated physical city pins: 10 unique lived cities + 2 hubs = 12 physical pins
  assert.equal(ABOUT_CITY_PINS.length, 12);
  const bellinghamPin = ABOUT_CITY_PINS.find((p) => p.cityKey === 'bellingham');
  assert.equal(bellinghamPin?.stopIndices.length, 4, 'Bellingham consolidates 4 chronological chapters into 1 physical pin');
  const redlandsPin = ABOUT_CITY_PINS.find((p) => p.cityKey === 'redlands');
  assert.equal(redlandsPin?.stopIndices.length, 2, 'Redlands consolidates 2 chronological chapters into 1 physical pin');

  const topicIds = new Set(ABOUT_TOPICS.map((tp) => tp.id));
  for (const stop of ABOUT_JOURNEY_STOPS) {
    assert.ok(topicIds.has(stop.linkedTopicId), `Stop ${stop.id} links to unknown topic`);
    const pos = getStopSurfacePosition(stop, GLOBE_RADIUS);
    const r = Math.hypot(pos[0], pos[1], pos[2]);
    assert.ok(Math.abs(r - GLOBE_RADIUS) < 1e-4, `Stop ${stop.id} should lie on sphere radius`);
    assert.ok(formatLatLon(stop.latDeg, stop.lonDeg).includes('°'));
  }

  const { legs, totalKm, completedKm } = buildJourneyLegs({ radius: GLOBE_RADIUS, steps: 24 });
  assert.equal(legs.length, ABOUT_JOURNEY_STOPS.length - 1);
  assert.equal(ABOUT_JOURNEY_DATA.legs.length, 15);
  assert.ok(completedKm > 25000 && totalKm > completedKm);
  assert.equal(getIncomingLegForStopIndex(0), null);

  for (const leg of legs) {
    assert.equal(leg.points.length, 25);
    const mid = leg.points[12];
    const midR = Math.hypot(mid[0], mid[1], mid[2]);
    assert.ok(midR > GLOBE_RADIUS * 1.03, `Expected geodesic arc ${leg.id} to loft above globe surface`);
  }

  // Visited places & chronological anchor Trip Arcs
  assert.equal(ABOUT_VISITED_PLACES.length, 10);
  assert.equal(ABOUT_TRIP_ARCS.length, 10);
  for (const arc of ABOUT_TRIP_ARCS) {
    assert.ok(getStopById(arc.anchorStopId), `Trip arc ${arc.id} references valid Lived chapter anchor`);
    assert.ok(arc.km > 40, `Trip arc ${arc.id} should have positive distance`);
  }
});

test('P11.3 US States (37/50) & Canadian Provinces/Territories (3/13) 3D Globe Choropleth Atlas', () => {
  const stats = getNorthAmericaCoverageStats();
  assert.equal(stats.usTotal, 50);
  assert.equal(stats.usVisited, 37);
  assert.equal(stats.usUnvisited, 13);
  assert.equal(stats.usLived, 7);
  assert.equal(stats.caTotal, 13);
  assert.equal(stats.caVisited, 3);
  assert.equal(stats.caUnvisited, 10);

  for (const feat of NORTH_AMERICA_REGIONS_GEOJSON.features) {
    const ring = feat.geometry.coordinates[0];
    const verts = triangulateRegionOnSphere(ring, GLOBE_RADIUS * 1.0045);
    assert.ok(verts.length >= 9 && verts.length % 9 === 0, `Invalid triangulation for ${feat.properties.id}`);
    assert.ok(verts.every((v) => Number.isFinite(v)));
  }
});

test('computeGlobeFocusOrientation rotates every geographic pin cleanly into the front camera hemisphere', () => {
  for (const stop of [...ABOUT_JOURNEY_STOPS, ...ABOUT_VISITED_PLACES]) {
    const unitVec = latLonTo3D(stop.latDeg, stop.lonDeg, { radius: 1, projection: 'globe' });
    const { yaw, pitch } = computeGlobeFocusOrientation(stop.latDeg, stop.lonDeg, {
      targetAzimuth: -0.18,
      targetElevation: 0.06,
    });
    const rotated = rotatePointByEulerXY(unitVec, pitch, yaw);
    assert.ok(
      rotated[2] > 0.85,
      `Expected ${stop.id} to face camera (+Z > 0.85), got z=${rotated[2].toFixed(3)}`
    );
  }
});

test('Bidirectional topic/stop mapping and stop aliases resolve cleanly', () => {
  assert.equal(normalizeStopId('BERLIN'), 'berlin');
  assert.equal(normalizeStopId('sf'), 'bay-area');
  assert.equal(normalizeStopId('pgh'), 'pittsburgh');
  assert.equal(normalizeStopId('bos'), 'boston');
  assert.equal(normalizeStopId('oak'), 'oakland');
  assert.equal(normalizeStopId('unknown-city'), null);
  assert.equal(getStopById('berlin')?.city, 'Berlin');
  assert.equal(getStopIndexById('pittsburgh'), 13);

  for (const topic of ABOUT_TOPICS) {
    assert.ok(TOPIC_TO_PRIMARY_STOP[topic.id], `Missing TOPIC_TO_PRIMARY_STOP entry for ${topic.id}`);
    const idx = getPrimaryStopIndexForTopicId(topic.id);
    assert.ok(idx >= 0 && idx < ABOUT_JOURNEY_STOPS.length);
  }
});

test('About 3D Globe canonical deep-link (?scene=about&stop=<id>) and breadcrumbs round-trip cleanly', () => {
  const base = buildCanonicalQueryString('About', null);
  assert.equal(base, '?scene=about');
  assert.equal(parseCanonicalQueryString(base)?.sceneName, 'About');
  assert.equal(parseCanonicalQueryString(base)?.stop, null);

  const focused = buildCanonicalQueryString('About', { stopId: 'berlin' });
  assert.equal(focused, '?scene=about&stop=berlin');
  const parsed = parseCanonicalQueryString(focused);
  assert.equal(parsed?.sceneName, 'About');
  assert.equal(parsed?.stop, 'berlin');

  const shorthand = parseCanonicalQueryString('?stop=pittsburgh');
  assert.equal(shorthand?.sceneName, 'About');
  assert.equal(shorthand?.stop, 'pittsburgh');

  const crumb = resolveBreadcrumbState('About', {
    stopId: 'berlin',
    stopLabel: 'Berlin, DE',
  });
  const last = crumb.path[crumb.path.length - 1];
  assert.equal(last.fallbackLabel, 'Berlin, DE');
  assert.equal(last.isSubState, true);
});

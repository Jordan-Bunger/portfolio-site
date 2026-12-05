import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WORLD_GEOJSON,
  extractGeoJsonLineSegments,
  getGeoJsonStats,
} from '../src/data/worldGeoJson.js';
import {
  ABOUT_JOURNEY_DATA,
  ABOUT_JOURNEY_STOPS,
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

  // Verify every GeoJSON coordinate pair [lon, lat] is finite and in valid Earth bounds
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

test('Career journey stops & great-circle legs compute accurate Haversine distances and lofted 3D arcs', () => {
  assert.equal(ABOUT_JOURNEY_STOPS.length, 6);
  const ids = ABOUT_JOURNEY_STOPS.map((s) => s.id);
  assert.deepEqual(ids, ['bellingham', 'bozeman', 'berlin', 'pittsburgh', 'seattle', 'bay-area']);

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
  assert.equal(ABOUT_JOURNEY_DATA.legs.length, 5);

  // Sanity check real-world great-circle distances (km)
  const bliToBzn = legs[0];
  const bznToBer = legs[1];
  const berToPit = legs[2];
  const pitToSea = legs[3];
  const seaToBay = legs[4];

  assert.ok(bliToBzn.km >= 880 && bliToBzn.km <= 1000, `Bellingham->Bozeman expected ~939 km, got ${bliToBzn.km}`);
  assert.ok(bznToBer.km >= 7550 && bznToBer.km <= 7950, `Bozeman->Berlin expected ~7774 km, got ${bznToBer.km}`);
  assert.ok(berToPit.km >= 6600 && berToPit.km <= 7000, `Berlin->Pittsburgh expected ~6812 km, got ${berToPit.km}`);
  assert.ok(pitToSea.km >= 3300 && pitToSea.km <= 3580, `Pittsburgh->Seattle expected ~3435 km, got ${pitToSea.km}`);
  assert.ok(seaToBay.km >= 1020 && seaToBay.km <= 1160, `Seattle->Bay Area expected ~1093 km, got ${seaToBay.km}`);

  assert.ok(completedKm > 15000 && totalKm > completedKm);
  assert.equal(getIncomingLegForStopIndex(0), null);
  assert.equal(getIncomingLegForStopIndex(2)?.id, 'bozeman-to-berlin');

  // Verify every geodesic arc starts/ends near sphere surface and lofts above surface at midpoint
  for (const leg of legs) {
    assert.equal(leg.points.length, 25);
    const mid = leg.points[12];
    const midR = Math.hypot(mid[0], mid[1], mid[2]);
    assert.ok(midR > GLOBE_RADIUS * 1.04, `Expected geodesic arc ${leg.id} to loft above globe surface`);
  }
});

test('computeGlobeFocusOrientation rotates every geographic pin cleanly into the front camera hemisphere', () => {
  for (const stop of ABOUT_JOURNEY_STOPS) {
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
    assert.ok(
      Math.abs(rotated[0] - Math.sin(-0.18)) < 0.25,
      `Expected ${stop.id} azimuth aligned near target`
    );
  }
});

test('Bidirectional topic/stop mapping and stop aliases resolve cleanly', () => {
  assert.equal(normalizeStopId('BERLIN'), 'berlin');
  assert.equal(normalizeStopId('sf'), 'bay-area');
  assert.equal(normalizeStopId('pgh'), 'pittsburgh');
  assert.equal(normalizeStopId('unknown-city'), null);
  assert.equal(getStopById('berlin')?.city, 'Berlin');
  assert.equal(getStopIndexById('pittsburgh'), 3);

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

  // Shorthand ?stop=pittsburgh resolves to About scene
  const shorthand = parseCanonicalQueryString('?stop=pittsburgh');
  assert.equal(shorthand?.sceneName, 'About');
  assert.equal(shorthand?.stop, 'pittsburgh');

  // Breadcrumb appends active geographic stop leaf
  const crumb = resolveBreadcrumbState('About', {
    stopId: 'berlin',
    stopLabel: 'Berlin, DE',
  });
  const last = crumb.path[crumb.path.length - 1];
  assert.equal(last.fallbackLabel, 'Berlin, DE');
  assert.equal(last.isSubState, true);
});

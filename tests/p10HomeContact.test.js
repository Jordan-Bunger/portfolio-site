import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOME_HYPEREDGE_CLUSTERS,
  HOME_PORTAL_POSITIONS,
  computeHyperedgeSeparation,
  computeMinPortalDistance,
  normalizedEllipsoidDistance,
} from '../src/math/homeLayout.js';
import { buildContactParabolicBeacon } from '../src/scenes/components/contactBeaconBuilder.js';
import {
  buildD20ArcadeCore,
  buildMiniGeoJsonGlobe,
  buildMiniLiveConstellation,
  buildMiniStructuresConstellation,
} from '../src/scenes/components/homePortalMiniatures.js';

test('P10.1: PROFILE and PROJECTS hyperedge ellipsoids are strictly disjoint in 3D space (even at max hover scale)', () => {
  const idleSep = computeHyperedgeSeparation(1.0);
  const hoverSep = computeHyperedgeSeparation(1.06);

  assert.equal(idleSep.isDisjoint, true, 'PROFILE and PROJECTS must not overlap at rest');
  assert.ok(idleSep.clearanceX > 1.0, `Expected > 1.0 unit gap at rest, got ${idleSep.clearanceX}`);
  assert.equal(hoverSep.isDisjoint, true, 'PROFILE and PROJECTS must remain disjoint under max hover breathing');
  assert.ok(hoverSep.clearanceX > 0.8, `Expected > 0.8 unit gap on hover, got ${hoverSep.clearanceX}`);
});

test('P10.1: Every Home portal sits comfortably inside its assigned hyperedge envelope and clears all neighbors', () => {
  for (const cluster of Object.values(HOME_HYPEREDGE_CLUSTERS)) {
    for (const key of cluster.members) {
      const pos = HOME_PORTAL_POSITIONS[key];
      assert.ok(Array.isArray(pos) && pos.length === 3, `Missing coordinates for ${key}`);
      const d = normalizedEllipsoidDistance(pos, cluster.center, cluster.radii);
      assert.ok(
        d < 0.86,
        `Portal ${key} normalized ellipsoid distance ${d.toFixed(3)} should be < 0.86 inside ${cluster.id}`
      );
    }
  }

  const { minDist, closestPair } = computeMinPortalDistance();
  assert.ok(
    minDist >= 1.3,
    `Portals ${closestPair?.join(' & ')} are too close (${minDist.toFixed(3)} < 1.30)`
  );
});

test('P10.1 & P10.2: All bespoke 3D portal miniatures and Contact parabolic beacon construct and animate cleanly', () => {
  const globe = buildMiniGeoJsonGlobe({ scale: 1.0, detail: 'full' });
  const constellation = buildMiniLiveConstellation({ scale: 1.0, detail: 'full' });
  const d20 = buildD20ArcadeCore({ scale: 1.0, detail: 'full' });
  const structures = buildMiniStructuresConstellation({ scale: 1.0, detail: 'full' });
  const miniBeacon = buildContactParabolicBeacon({ variant: 'mini' });
  const heroBeacon = buildContactParabolicBeacon({ variant: 'hero' });

  for (const obj of [globe, constellation, d20, structures]) {
    assert.ok(obj.group.children.length >= 3);
    assert.doesNotThrow(() => obj.animate(1.5, 0.6));
  }

  assert.ok(miniBeacon.dishGimbal && heroBeacon.dishGimbal);
  assert.ok(heroBeacon.transmissionBeam && heroBeacon.emitterCore);
  assert.doesNotThrow(() => heroBeacon.animate(2.4, { hoverBlend: 0.8, pulseEnergy: 0.9 }));
  assert.doesNotThrow(() => heroBeacon.dispose());
  assert.doesNotThrow(() => miniBeacon.dispose());
});

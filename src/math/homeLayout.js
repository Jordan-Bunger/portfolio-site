/**
 * Pure-JS 3D Spatial Layout & Disjoint Hyperedge Geometry for HomeCube (P10.1)
 *
 * Separates the combinatorially disjoint `PROFILE` {About, Contact} and
 * `PROJECTS` {Structures, Data & AI, Games, Visitors, This Site ∞} hyperedge
 * envelopes cleanly in 3D space (Left / Right split) with mathematically
 * verifiable positive clearance even under maximum hover expansion.
 */

export const RECURSIVE_SCALE = 0.132;
export const RECURSIVE_MAX_DEPTH = 3;

export const HOME_PORTAL_POSITIONS = Object.freeze({
  about: [-2.87, 0.78, 0.2],
  contact: [-2.87, -0.96, 0.32],
  structures: [1.26, 1.48, -0.18],
  games: [2.92, 0.88, 0.02],
  dataAI: [0.74, -0.96, 0.14],
  visitors: [2.78, -1.04, 0.18],
  recursiveSelf: [1.82, 0.04, 0.28],
});

/**
 * Axis-aligned / chord-oriented 3D ellipsoid definitions for the two
 * combinatorially disjoint Home hyperedge envelopes.
 *
 * `radii` are expressed in world X, Y, Z half-extents for guaranteed clean
 * analytical separation and crisp visual silhouettes.
 */
export const HOME_HYPEREDGE_CLUSTERS = Object.freeze({
  profile: Object.freeze({
    id: 'profile',
    label: 'PROFILE · { ABOUT, CONTACT }',
    compactLabel: 'PROFILE',
    members: ['about', 'contact'],
    center: [-2.87, -0.09, 0.26],
    radii: [1.16, 1.72, 1.12],
    colorHex: 0xc084fc,
    emissiveHex: 0x3b0764,
    baseOpacity: 0.075,
    badgeWorldOffset: [0, 1.98, 0.12],
  }),
  projects: Object.freeze({
    id: 'projects',
    label: 'PROJECTS · { STRUCTURES, DATA & AI, GAMES, VISITORS, THIS SITE ∞ }',
    compactLabel: 'PROJECTS',
    members: ['structures', 'games', 'dataAI', 'visitors', 'recursiveSelf'],
    center: [1.88, 0.08, 0.06],
    radii: [2.18, 2.1, 1.28],
    colorHex: 0x22d3ee,
    emissiveHex: 0x064e63,
    baseOpacity: 0.105,
    badgeWorldOffset: [0.1, 2.34, 0.08],
  }),
});

/**
 * Evaluates normalized ellipsoid distance (<= 1.0 means point is inside shell).
 */
export function normalizedEllipsoidDistance(point, center, radii, scaleMult = 1.0) {
  const dx = (point[0] - center[0]) / (radii[0] * scaleMult);
  const dy = (point[1] - center[1]) / (radii[1] * scaleMult);
  const dz = (point[2] - center[2]) / (radii[2] * scaleMult);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Computes exact X-axis clearance between the Left `PROFILE` ellipsoid and the
 * Right `PROJECTS` ellipsoid at a given breathing/hover scale multiplier.
 * Positive clearance guarantees zero physical 3D intersection.
 */
export function computeHyperedgeSeparation(scaleMult = 1.0) {
  const profile = HOME_HYPEREDGE_CLUSTERS.profile;
  const projects = HOME_HYPEREDGE_CLUSTERS.projects;

  const profileMaxX = profile.center[0] + profile.radii[0] * scaleMult;
  const projectsMinX = projects.center[0] - projects.radii[0] * scaleMult;
  const clearanceX = projectsMinX - profileMaxX;

  return {
    profileMaxX,
    projectsMinX,
    clearanceX,
    isDisjoint: clearanceX > 0,
  };
}

/**
 * Computes minimum pairwise Euclidean distance across all 7 Home portals.
 */
export function computeMinPortalDistance() {
  const keys = Object.keys(HOME_PORTAL_POSITIONS);
  let minDist = Infinity;
  let closestPair = null;

  for (let i = 0; i < keys.length; i += 1) {
    const a = HOME_PORTAL_POSITIONS[keys[i]];
    for (let j = i + 1; j < keys.length; j += 1) {
      const b = HOME_PORTAL_POSITIONS[keys[j]];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (d < minDist) {
        minDist = d;
        closestPair = [keys[i], keys[j]];
      }
    }
  }

  return { minDist, closestPair };
}

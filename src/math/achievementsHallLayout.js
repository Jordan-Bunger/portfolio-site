/**
 * Pure-JS Circular 3D Trophy Rotunda Layout Engine for Hall of Achievements (P10.4)
 *
 * Arranges every achievement in ACHIEVEMENT_CATALOG into angular category galleries
 * across a two-tier circular rotunda (inner ring + elevated outer gallery tier) so
 * every plinth has generous spacing and crisp sightlines from the rotunda center.
 */

export const HALL_CATEGORIES = Object.freeze([
  { id: 'Exploration', label: 'Exploration', accent: '#38bdf8', colorHex: 0x38bdf8 },
  { id: 'Combinatorics', label: 'Combinatorics', accent: '#fb7185', colorHex: 0xfb7185 },
  { id: 'Data & AI', label: 'Data & AI', accent: '#e879f9', colorHex: 0xe879f9 },
  { id: 'Acoustics', label: 'Acoustics', accent: '#22d3ee', colorHex: 0x22d3ee },
  { id: 'Spacetime', label: 'Spacetime', accent: '#a78bfa', colorHex: 0xa78bfa },
  { id: 'Mastery', label: 'Mastery', accent: '#fbbf24', colorHex: 0xfbbf24 },
]);

export const TIER_VISUAL_META = Object.freeze({
  common: { label: 'Common', hex: 0x38bdf8, css: '#38bdf8', shape: 'octahedron' },
  rare: { label: 'Rare', hex: 0xc084fc, css: '#c084fc', shape: 'icosahedron' },
  epic: { label: 'Epic', hex: 0xfbbf24, css: '#fbbf24', shape: 'dodecahedron' },
  mythic: { label: 'Mythic', hex: 0xf472b6, css: '#f472b6', shape: 'torusknot' },
});

/**
 * Computes deterministic 3D rotunda gallery coordinates for every achievement.
 */
export function computeRotundaLayout(catalog) {
  const byCategory = new Map();
  for (const cat of HALL_CATEGORIES) byCategory.set(cat.id, []);
  for (const item of catalog) {
    const key = byCategory.has(item.category) ? item.category : 'Exploration';
    byCategory.get(key).push(item);
  }

  // Allocate proportional angular sectors (with minimum sector width so small categories breathe)
  const nonEmptyCats = HALL_CATEGORIES.filter((c) => (byCategory.get(c.id)?.length || 0) > 0);
  const totalWeighted = nonEmptyCats.reduce(
    (sum, c) => sum + Math.max(3, byCategory.get(c.id).length),
    0
  );

  const sectorGap = 0.16; // radians gap between gallery sectors
  const usableArc = Math.PI * 2 - sectorGap * nonEmptyCats.length;
  let angleCursor = -Math.PI * 0.5; // start directly in front/top of camera

  const sectors = [];
  const placements = [];

  for (const cat of nonEmptyCats) {
    const items = byCategory.get(cat.id);
    const weight = Math.max(3, items.length);
    const arcSpan = (weight / totalWeighted) * usableArc;
    const startAngle = angleCursor;
    const endAngle = startAngle + arcSpan;
    const midAngle = (startAngle + endAngle) * 0.5;
    angleCursor = endAngle + sectorGap;

    const innerRadius = 4.75;
    const outerRadius = 5.95;

    sectors.push({
      ...cat,
      startAngle,
      endAngle,
      midAngle,
      count: items.length,
      archPosition: [Math.cos(midAngle) * 5.35, 2.25, Math.sin(midAngle) * 5.35],
    });

    // Split categories with > 3 items across two concentric amphitheater tiers for crisp spacing
    const useTwoTiers = items.length > 3;
    const innerCount = useTwoTiers ? Math.ceil(items.length / 2) : items.length;
    const outerCount = useTwoTiers ? items.length - innerCount : 0;

    items.forEach((item, idx) => {
      const isOuter = useTwoTiers && idx >= innerCount;
      const tierIdx = isOuter ? idx - innerCount : idx;
      const tierTotal = isOuter ? outerCount : innerCount;
      const frac = tierTotal === 1 ? 0.5 : (tierIdx + 0.5) / tierTotal;
      const theta = startAngle + frac * arcSpan;
      const radius = isOuter ? outerRadius : innerRadius;
      const y = isOuter ? 0.85 : -0.18;

      placements.push({
        id: item.id,
        category: cat.id,
        tier: item.tier || 'common',
        angle: theta,
        radius,
        tierLevel: isOuter ? 1 : 0,
        position: [
          Number((Math.cos(theta) * radius).toFixed(4)),
          Number(y.toFixed(4)),
          Number((Math.sin(theta) * radius).toFixed(4)),
        ],
      });
    });
  }

  return { sectors, placements };
}

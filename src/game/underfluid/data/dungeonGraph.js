/**
 * dungeonGraph.js — Pure-JS 3D Underwater Cave Dungeon Topology & Containment Math
 *
 * Single source of truth for:
 *  - Winding, branching 3D cave chambers (with sunlit skylights or enclosed vaults)
 *  - Curving, ascending/descending tubular cave tunnels, dead ends & reconnecting loops
 *  - Key-locked Piezo Gates, Key Relics, Cracked Secret Crystal Walls, and rhythmic Cave Traps
 *  - Smooth signed-distance 3D containment clamping for player & third-person camera (zero wall clipping!)
 *  - Pure-JS BFS chamber pathfinding (used by WorldMap & Phase 8C Dungeon-Crawling CombatBot)
 */

export const LEVEL1_DUNGEON_GRAPH = Object.freeze({
  zone: 1,
  name: 'THE SUNLIT SILICATE CAVERNS',
  chambers: [
    {
      id: 'l1-sanctuary-bowl',
      name: 'ATTUNEMENT SHALLOWS GROTTO',
      center: [0, 1.5, 4.0],
      rx: 22.0,
      ry: 11.5,
      rz: 26.0,
      floorY: -6.2,
      hasSkylight: true,
      accent: '#22d3ee',
    },
    {
      id: 'l1-kelp-junction',
      name: 'KELP FORK CAVERN',
      center: [34.0, 0.5, -72.0],
      rx: 17.5,
      ry: 11.5,
      rz: 16.5,
      floorY: -6.2,
      hasSkylight: true,
      accent: '#34d399',
    },
    {
      id: 'l1-sun-grotto',
      name: 'SUNLIGHT RELIC ALCOVE',
      center: [66.0, 5.5, -96.0],
      rx: 12.5,
      ry: 9.0,
      rz: 12.5,
      floorY: -1.5,
      hasSkylight: true,
      accent: '#38bdf8',
      isDeadEnd: true,
    },
    {
      id: 'l1-mid-hub',
      name: 'MID-TRENCH HUB CAVERN',
      center: [-26.0, 0.5, -138.0],
      rx: 19.0,
      ry: 12.0,
      rz: 18.0,
      floorY: -6.2,
      hasSkylight: true,
      accent: '#34d399',
    },
    {
      id: 'l1-keystone-vault',
      name: 'SUNKEN KEYSTONE VAULT',
      center: [-64.0, -3.2, -94.0],
      rx: 15.5,
      ry: 9.5,
      rz: 15.5,
      floorY: -10.5,
      hasSkylight: false,
      accent: '#f97316',
    },
    {
      id: 'l1-thermal-cavern',
      name: 'THERMAL CANYON VAULT',
      center: [20.0, 2.5, -214.0],
      rx: 18.5,
      ry: 12.0,
      rz: 17.5,
      floorY: -5.2,
      hasSkylight: true,
      accent: '#fb923c',
    },
    {
      id: 'l1-relic-alcove',
      name: 'QUARTZ SPIRE POCKET',
      center: [48.0, 4.5, -214.0],
      rx: 11.5,
      ry: 8.5,
      rz: 11.5,
      floorY: -2.0,
      hasSkylight: false,
      accent: '#38bdf8',
      isDeadEnd: true,
    },
    {
      id: 'l1-sentinel-vault',
      name: 'ELEVATED SENTINEL VAULT',
      center: [0.0, 3.0, -256.0],
      rx: 17.5,
      ry: 12.5,
      rz: 15.5,
      floorY: -6.2,
      hasSkylight: true,
      accent: '#f59e0b',
    },
    {
      id: 'l1-cathedral',
      name: 'ABYSSAL CATHEDRAL',
      center: [0.0, 1.8, -290.0],
      rx: 23.0,
      ry: 14.0,
      rz: 23.5,
      floorY: -6.5,
      hasSkylight: true,
      accent: '#f43f5e',
    },
  ],

  tunnels: [
    // 1. Sanctuary Bowl -> Right-curving tunnel East into Kelp Fork Cavern
    {
      id: 't-l1-east-bend',
      from: 'l1-sanctuary-bowl',
      to: 'l1-kelp-junction',
      radius: 6.4,
      points: [
        [6.0, -1.2, -14.0],
        [20.0, -1.8, -32.0],
        [31.0, -1.5, -50.0],
        [34.0, -0.8, -62.0],
      ],
    },
    // 2. East Ascending Dead-End Fork -> Sunlight Relic Alcove (Geyser trap!)
    {
      id: 't-l1-east-deadend',
      from: 'l1-kelp-junction',
      to: 'l1-sun-grotto',
      radius: 5.4,
      points: [
        [45.0, 1.2, -76.0],
        [55.0, 3.4, -84.0],
        [63.0, 5.2, -92.0],
      ],
    },
    // 3. West-North Winding Crossing -> Mid-Trench Hub Cavern (Piezo-Arc trap!)
    {
      id: 't-l1-west-crossing',
      from: 'l1-kelp-junction',
      to: 'l1-mid-hub',
      radius: 6.4,
      points: [
        [23.0, -1.2, -80.0],
        [6.0, -1.6, -96.0],
        [-12.0, -2.0, -112.0],
        [-24.0, -1.2, -126.0],
      ],
    },
    // 4. South-West Diving Tunnel -> Sunken Keystone Vault (Geode + Harmonic Keystone!)
    {
      id: 't-l1-key-descent',
      from: 'l1-mid-hub',
      to: 'l1-keystone-vault',
      radius: 5.6,
      points: [
        [-39.0, -1.8, -134.0],
        [-54.0, -4.2, -122.0],
        [-62.0, -5.2, -106.0],
      ],
    },
    // 5. Reconnecting Secret Shortcut Tunnel -> loops Sunken Keystone Vault straight back to Sanctuary!
    {
      id: 't-l1-secret-loop',
      from: 'l1-keystone-vault',
      to: 'l1-sanctuary-bowl',
      radius: 5.4,
      secretWallId: 'secret-l1-sanctuary-wall',
      points: [
        [-56.0, -3.8, -84.0],
        [-44.0, -2.8, -64.0],
        [-28.0, -2.0, -36.0],
        [-14.0, -1.4, -12.0],
      ],
    },
    // 6. Locked Harmonic Gate -> Winding Ascending Switchback East into Thermal Canyon Vault
    {
      id: 't-l1-thermal-switchback',
      from: 'l1-mid-hub',
      to: 'l1-thermal-cavern',
      radius: 6.4,
      gateId: 'gate-l1-harmonic',
      points: [
        [-20.0, -1.0, -152.0],
        [-10.0, 0.2, -172.0],
        [6.0, 1.6, -190.0],
        [18.0, 2.2, -204.0],
      ],
    },
    // 7. East Pocket Tunnel off Thermal Canyon -> Quartz Spire Relic Pocket
    {
      id: 't-l1-thermal-pocket',
      from: 'l1-thermal-cavern',
      to: 'l1-relic-alcove',
      radius: 5.0,
      points: [
        [33.0, 3.2, -214.0],
        [43.0, 4.2, -214.0],
      ],
    },
    // 8. Final West-North Curve -> Sentinel Vault -> Abyssal Cathedral
    {
      id: 't-l1-cathedral-approach',
      from: 'l1-thermal-cavern',
      to: 'l1-sentinel-vault',
      radius: 6.6,
      points: [
        [15.0, 2.2, -228.0],
        [7.0, 2.6, -240.0],
        [0.0, 2.4, -250.0],
      ],
    },
    // 9. Cathedral Resonance Veil Corridor (Sentinel Vault -> Abyssal Cathedral -> Rift Gate)
    {
      id: 't-l1-cathedral-throat',
      from: 'l1-sentinel-vault',
      to: 'l1-cathedral',
      radius: 8.4,
      points: [
        [0.0, 1.5, -264.0],
        [0.0, 1.5, -276.0],
      ],
    },
  ],

  gates: [
    {
      id: 'gate-l1-harmonic',
      zone: 1,
      name: 'HARMONIC PIEZO GATE',
      keyId: 'key-l1-harmonic',
      keyName: 'HARMONIC KEYSTONE',
      pos: [-18.2, -0.8, -155.6],
      normal: [0.45, 0.0, -0.893], // points north-east into switchback
      radius: 6.5,
      colorHex: 0xfde047,
      hint: 'Explore the West-South Diving Shaft from Mid-Trench Hub to recover the Harmonic Keystone.',
    },
  ],

  keys: [
    {
      id: 'key-l1-harmonic',
      zone: 1,
      gateId: 'gate-l1-harmonic',
      name: 'HARMONIC KEYSTONE',
      chamberId: 'l1-keystone-vault',
      pos: [-68.0, -4.8, -86.0],
      colorHex: 0xfde047,
      desc: 'Resonant mineral cipher that unseals the Mid-Trench Harmonic Piezo Gate.',
    },
  ],

  secretWalls: [
    {
      id: 'secret-l1-sanctuary-wall',
      zone: 1,
      name: 'CRACKED QUARTZ SEAM',
      pos: [-56.0, -3.8, -83.5],
      farPlugPos: [-15.2, -1.4, -14.2],
      farPlugNormal: [-0.45, 0.0, -0.89],
      normal: [0.51, 0.0, 0.86],
      radius: 5.8,
      maxHp: 35, // Shatters in 1 Heavy Attack / Plunge Slam or 2 Light Strikes!
      rewardHint: 'Reveals a glowing loop-back shortcut straight to Attunement Shallows!',
    },
  ],

  traps: [
    {
      id: 'trap-l1-geyser-east',
      zone: 1,
      type: 'geyser',
      pos: [55.0, 0.6, -84.0],
      radius: 2.8,
      height: 8.5,
      cycleSec: 4.8,
      warnSec: 1.3,
      activeSec: 1.1,
      phaseOffset: 0.4,
      damage: 22,
    },
    {
      id: 'trap-l1-arc-crossing',
      zone: 1,
      type: 'piezo_arc',
      pos: [-3.0, -1.8, -104.0],
      dir: [0.68, 0.0, 0.73], // spans across tunnel width
      halfSpan: 6.0,
      cycleSec: 3.8,
      warnSec: 0.8,
      activeSec: 1.5,
      phaseOffset: 0.0,
      damage: 24,
    },
    {
      id: 'trap-l1-geyser-key',
      zone: 1,
      type: 'geyser',
      pos: [-54.0, -7.8, -122.0],
      radius: 2.8,
      height: 8.5,
      cycleSec: 4.6,
      warnSec: 1.3,
      activeSec: 1.1,
      phaseOffset: 1.7,
      damage: 22,
    },
    {
      id: 'trap-l1-arc-thermal',
      zone: 1,
      type: 'piezo_arc',
      pos: [0.0, 1.0, -183.0],
      dir: [0.76, 0.0, -0.65],
      halfSpan: 6.2,
      cycleSec: 3.6,
      warnSec: 0.8,
      activeSec: 1.4,
      phaseOffset: 1.1,
      damage: 26,
    },
  ],
});

/**
 * LEVEL 2 — THE DEEP ABYSSAL CAVE LABYRINTH (Phase 8B)
 *
 * Mostly enclosed pressurized obsidian & amethyst subterranean caverns descending
 * to -26.5m depth with a branching Twin-Fault 2-Pylon Resonance Gate puzzle,
 * a high West Sniper Gallery + dead-end Relic Vault, a deep East Sunken Pit with
 * pressurized updrafts, a destructible Cracked Obsidian shortcut loop, and the
 * enclosed Arbitral Sanctum colosseum for Khor-Vexis!
 */
export const LEVEL2_DUNGEON_GRAPH = Object.freeze({
  zone: 2,
  name: 'THE FRACTURE CHASM LABYRINTH',
  chambers: [
    {
      id: 'l2-chasm-entry',
      name: 'CHASM ENTRY CAVERN',
      center: [0.0, -2.5, -330.0],
      rx: 17.5,
      ry: 11.0,
      rz: 20.0,
      floorY: -7.8,
      hasSkylight: false,
      accent: '#a855f7',
    },
    {
      id: 'l2-twin-crossroads',
      name: 'TWIN-FAULT CROSSROADS',
      center: [24.0, -9.0, -408.0],
      rx: 19.0,
      ry: 12.0,
      rz: 18.0,
      floorY: -15.5,
      hasSkylight: false,
      accent: '#c084fc',
    },
    {
      id: 'l2-sniper-gallery',
      name: 'WEST UPPER SNIPER GALLERY',
      center: [-34.0, -5.5, -424.0],
      rx: 18.5,
      ry: 11.5,
      rz: 17.5,
      floorY: -13.0,
      hasSkylight: false,
      accent: '#38bdf8',
    },
    {
      id: 'l2-west-relic-vault',
      name: 'TEMPEST FISSURE ALCOVE',
      center: [-64.0, -4.5, -450.0],
      rx: 12.5,
      ry: 8.5,
      rz: 12.5,
      floorY: -10.5,
      hasSkylight: false,
      accent: '#c084fc',
      isDeadEnd: true,
    },
    {
      id: 'l2-sunken-pit',
      name: 'EAST DEEP SUNKEN PIT',
      center: [64.0, -18.5, -456.0],
      rx: 19.0,
      ry: 12.5,
      rz: 19.0,
      floorY: -26.5,
      hasSkylight: false,
      accent: '#f59e0b',
    },
    {
      id: 'l2-abyssal-basin',
      name: 'PRESSURIZED ABYSSAL BASIN',
      center: [12.0, -17.5, -496.0],
      rx: 20.5,
      ry: 13.0,
      rz: 20.0,
      floorY: -25.0,
      hasSkylight: false,
      accent: '#818cf8',
    },
    {
      id: 'l2-chasm-rest',
      name: 'CHASM REST SANCTUARY',
      center: [0.0, -18.5, -562.0],
      rx: 20.0,
      ry: 12.5,
      rz: 19.5,
      floorY: -25.0,
      hasSkylight: false,
      accent: '#5eead4',
    },
    {
      id: 'l2-colonnade-bend',
      name: 'ARBITRAL COLONNADE CAVERN',
      center: [28.0, -18.5, -626.0],
      rx: 19.5,
      ry: 12.5,
      rz: 20.0,
      floorY: -25.0,
      hasSkylight: false,
      accent: '#a855f7',
    },
    {
      id: 'l2-obsidian-shortcut',
      name: 'OBSIDIAN OVERLOOK VAULT',
      center: [-26.0, -17.5, -636.0],
      rx: 14.5,
      ry: 10.5,
      rz: 15.0,
      floorY: -24.0,
      hasSkylight: false,
      accent: '#fbbf24',
    },
    {
      id: 'l2-sanctum-antechamber',
      name: 'ARBITRAL GATEKEEPER VAULT',
      center: [0.0, -18.0, -686.0],
      rx: 18.0,
      ry: 12.5,
      rz: 18.0,
      floorY: -25.0,
      hasSkylight: false,
      accent: '#fbbf24',
    },
    {
      id: 'l2-arbitral-sanctum',
      name: 'THE ARBITRAL SANCTUM',
      center: [0.0, -16.5, -730.0],
      rx: 25.0,
      ry: 15.5,
      rz: 25.0,
      floorY: -25.0,
      hasSkylight: false,
      accent: '#f43f5e',
    },
  ],

  tunnels: [
    // 1. Entry Cavern -> Curving East-North Descent into Twin-Fault Crossroads
    {
      id: 't-l2-entry-bend',
      from: 'l2-chasm-entry',
      to: 'l2-twin-crossroads',
      radius: 6.6,
      points: [
        [6.0, -4.5, -346.0],
        [18.0, -7.2, -366.0],
        [25.0, -9.0, -386.0],
        [24.0, -9.2, -396.0],
      ],
    },
    // 2. West Ascending Branch -> West Upper Sniper Gallery (Resonance Pylon I + Piezo-Arc Trap!)
    {
      id: 't-l2-west-ascent',
      from: 'l2-twin-crossroads',
      to: 'l2-sniper-gallery',
      radius: 6.2,
      points: [
        [8.0, -8.5, -412.0],
        [-8.0, -6.8, -418.0],
        [-22.0, -5.5, -422.0],
      ],
    },
    // 3. Far-West Dead-End Pocket -> Tempest Fissure Alcove (World Relic!)
    {
      id: 't-l2-west-deadend',
      from: 'l2-sniper-gallery',
      to: 'l2-west-relic-vault',
      radius: 5.2,
      points: [
        [-47.0, -5.5, -432.0],
        [-56.0, -4.8, -442.0],
      ],
    },
    // 4. East Steep Plunge -> East Deep Sunken Pit (Resonance Pylon II + Geyser Trap!)
    {
      id: 't-l2-east-plunge',
      from: 'l2-twin-crossroads',
      to: 'l2-sunken-pit',
      radius: 6.4,
      points: [
        [38.0, -11.5, -418.0],
        [52.0, -15.5, -432.0],
        [61.0, -18.5, -444.0],
      ],
    },
    // 5. 2-Pylon Sealed Descent -> Pressurized Abyssal Basin
    {
      id: 't-l2-twin-gate-tunnel',
      from: 'l2-twin-crossroads',
      to: 'l2-abyssal-basin',
      radius: 6.8,
      gateId: 'gate-l2-twin-resonance',
      points: [
        [20.0, -11.0, -422.0],
        [18.0, -13.5, -448.0],
        [14.0, -16.8, -480.0],
      ],
    },
    // 6. Abyssal Basin -> Curving West-North Throat (Fracture Juggernaut) -> Chasm Rest Sanctuary
    {
      id: 't-l2-basin-to-rest',
      from: 'l2-abyssal-basin',
      to: 'l2-chasm-rest',
      radius: 7.4,
      points: [
        [9.0, -19.0, -512.0],
        [3.0, -20.2, -532.0],
        [0.0, -19.5, -546.0],
      ],
    },
    // 7. Chasm Rest -> Sweeping East Colonnade Tunnel (Piezo-Arc Trap!) -> Arbitral Colonnade Cavern
    {
      id: 't-l2-rest-to-colonnade',
      from: 'l2-chasm-rest',
      to: 'l2-colonnade-bend',
      radius: 6.6,
      points: [
        [10.0, -19.0, -576.0],
        [19.0, -19.0, -596.0],
        [26.0, -18.8, -610.0],
      ],
    },
    // 8. Secret West Flank Tunnel behind Cracked Obsidian Seam -> Obsidian Overlook Vault
    {
      id: 't-l2-secret-west',
      from: 'l2-chasm-rest',
      to: 'l2-obsidian-shortcut',
      radius: 5.6,
      secretWallId: 'secret-l2-obsidian-wall',
      points: [
        [-11.0, -18.5, -576.0],
        [-20.0, -18.0, -602.0],
        [-26.0, -17.5, -624.0],
      ],
    },
    // 9. Reconnecting Secret Shortcut Exit -> loops Obsidian Overlook straight into Gatekeeper Vault!
    {
      id: 't-l2-secret-exit',
      from: 'l2-obsidian-shortcut',
      to: 'l2-sanctum-antechamber',
      radius: 5.6,
      points: [
        [-22.0, -18.0, -648.0],
        [-14.0, -18.2, -664.0],
        [-8.0, -18.2, -676.0],
      ],
    },
    // 10. Arbitral Colonnade -> Curving West-North Approach (Geyser Trap!) -> Gatekeeper Vault
    {
      id: 't-l2-colonnade-to-ante',
      from: 'l2-colonnade-bend',
      to: 'l2-sanctum-antechamber',
      radius: 6.8,
      points: [
        [22.0, -18.5, -642.0],
        [14.0, -18.5, -660.0],
        [8.0, -18.2, -676.0],
      ],
    },
    // 11. Arbitral Resonance Veil Corridor -> The Arbitral Sanctum (Khor-Vexis)
    {
      id: 't-l2-sanctum-throat',
      from: 'l2-sanctum-antechamber',
      to: 'l2-arbitral-sanctum',
      radius: 8.6,
      points: [
        [0.0, -18.5, -700.0],
        [0.0, -17.5, -714.0],
      ],
    },
  ],

  gates: [
    {
      id: 'gate-l2-twin-resonance',
      zone: 2,
      name: 'TWIN-FAULT RESONANCE GATE',
      requiredPylons: ['pylon-l2-west', 'pylon-l2-east'],
      pos: [19.4, -12.0, -429.0],
      normal: [-0.08, -0.09, -0.992],
      radius: 6.8,
      colorHex: 0xc084fc,
      hint: 'Activate BOTH Resonance Pylons (West Sniper Gallery & East Deep Sunken Pit) to shatter this abyssal barrier!',
    },
  ],

  keys: [],

  pylons: [
    {
      id: 'pylon-l2-west',
      zone: 2,
      gateId: 'gate-l2-twin-resonance',
      name: 'WEST RESONANCE PYLON',
      chamberId: 'l2-sniper-gallery',
      pos: [-42.0, -9.8, -426.0],
      colorHex: 0x38bdf8,
      desc: 'Channels high-altitude harmonic current eastward to the Twin-Fault Resonance Gate.',
    },
    {
      id: 'pylon-l2-east',
      zone: 2,
      gateId: 'gate-l2-twin-resonance',
      name: 'EAST RESONANCE PYLON',
      chamberId: 'l2-sunken-pit',
      pos: [72.0, -23.0, -460.0],
      colorHex: 0xfbbf24,
      desc: 'Channels deep geothermal piezo-resonance northwest to the Twin-Fault Resonance Gate.',
    },
  ],

  secretWalls: [
    {
      id: 'secret-l2-obsidian-wall',
      zone: 2,
      name: 'CRACKED OBSIDIAN SEAM',
      pos: [-12.5, -18.4, -580.0],
      farPlugPos: [-25.5, -17.6, -622.0],
      farPlugNormal: [0.35, 0.0, 0.937],
      normal: [0.35, 0.0, 0.937],
      radius: 6.0,
      maxHp: 45,
      rewardHint: 'Opens the hidden Obsidian Overlook Vault & flanks around the Arbitral Colonnade!',
    },
  ],

  traps: [
    {
      id: 'trap-l2-arc-west',
      zone: 2,
      type: 'piezo_arc',
      pos: [-6.0, -6.9, -417.5],
      dir: [-0.26, 0.0, 0.965],
      halfSpan: 6.0,
      cycleSec: 3.6,
      warnSec: 0.8,
      activeSec: 1.4,
      phaseOffset: 0.2,
      damage: 28,
    },
    {
      id: 'trap-l2-geyser-pit',
      zone: 2,
      type: 'geyser',
      pos: [52.0, -19.2, -432.0],
      radius: 3.0,
      height: 9.0,
      cycleSec: 4.4,
      warnSec: 1.2,
      activeSec: 1.15,
      phaseOffset: 1.3,
      damage: 26,
    },
    {
      id: 'trap-l2-arc-colonnade',
      zone: 2,
      type: 'piezo_arc',
      pos: [19.0, -19.0, -596.0],
      dir: [0.91, 0.0, -0.41],
      halfSpan: 6.4,
      cycleSec: 3.5,
      warnSec: 0.75,
      activeSec: 1.45,
      phaseOffset: 0.6,
      damage: 30,
    },
    {
      id: 'trap-l2-geyser-ante',
      zone: 2,
      type: 'geyser',
      pos: [14.0, -24.2, -660.0],
      radius: 3.0,
      height: 9.5,
      cycleSec: 4.2,
      warnSec: 1.15,
      activeSec: 1.15,
      phaseOffset: 2.1,
      damage: 28,
    },
  ],
});

export const ALL_DUNGEON_GRAPHS = Object.freeze([LEVEL1_DUNGEON_GRAPH, LEVEL2_DUNGEON_GRAPH]);

/**
 * Checks whether a locked gate's unlock requirements (Key Relic OR Multi-Pylon switches) are met.
 */
export function isGateRequirementMet(
  gate,
  { collectedKeys = [], activatedPylons = [] } = {}
) {
  if (!gate) return false;
  if (Array.isArray(gate.requiredPylons) && gate.requiredPylons.length > 0) {
    const pSet = new Set(activatedPylons || []);
    return gate.requiredPylons.every((pid) => pSet.has(pid));
  }
  if (gate.keyId) {
    return (collectedKeys || []).includes(gate.keyId);
  }
  return true;
}

/**
 * Pure-JS helper returning an ordered array of 3D `[x, y, z]` waypoints between two chambers
 * along the exact curving cave tunnels computed by BFS! Used by Phase 8C CombatBot.
 */
export function buildDungeonWaypointRoute(
  startChamberId,
  goalChamberId,
  graph = LEVEL1_DUNGEON_GRAPH,
  { unlockedGates = [], brokenSecrets = [] } = {}
) {
  const chamberIds = findDungeonChamberPath(startChamberId, goalChamberId, graph, {
    unlockedGates,
    brokenSecrets,
  });
  if (!chamberIds || chamberIds.length === 0) return null;

  const chMap = new Map(graph.chambers.map((c) => [c.id, c]));
  const unlockedSet = new Set(unlockedGates || []);
  const brokenSet = new Set(brokenSecrets || []);
  const waypoints = [];

  for (let i = 0; i < chamberIds.length - 1; i += 1) {
    const fromId = chamberIds[i];
    const toId = chamberIds[i + 1];
    const tun = graph.tunnels.find((t) => {
      if (t.gateId && !unlockedSet.has(t.gateId)) return false;
      if (t.secretWallId && !brokenSet.has(t.secretWallId)) return false;
      return (t.from === fromId && t.to === toId) || (t.from === toId && t.to === fromId);
    });
    if (tun) {
      const pts = tun.from === fromId ? tun.points : [...tun.points].reverse();
      for (const p of pts) waypoints.push(p);
    }
    const nextCh = chMap.get(toId);
    if (nextCh) waypoints.push(nextCh.center);
  }

  return waypoints;
}

/**
 * Closest point on a 3D line segment AB to point P.
 */
function closestPointOnSegment(px, py, pz, ax, ay, az, bx, by, bz) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-6) return { x: ax, y: ay, z: az, dist: Math.hypot(px - ax, py - ay, pz - az) };
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  return { x: cx, y: cy, z: cz, dist: Math.hypot(px - cx, py - cy, pz - cz) };
}

/**
 * Evaluates whether a 3D point lies inside a dungeon graph's union of chambers & accessible tunnels,
 * returning the nearest clamped point inside the cave interior if outside!
 */
export function clampPointToDungeon(
  pos,
  graph = LEVEL1_DUNGEON_GRAPH,
  {
    margin = 1.25,
    maxSkylightY = 12.8,
    unlockedGates = [],
    brokenSecrets = [],
  } = {}
) {
  if (!pos || !graph) return { inside: true, x: pos?.x || 0, y: pos?.y || 0, z: pos?.z || 0 };
  const unlockedSet = new Set(unlockedGates || []);
  const brokenSet = new Set(brokenSecrets || []);

  const px = pos.x;
  const py = pos.y;
  const pz = pos.z;

  // 1. Check Chambers first (fast ellipsoid containment + open skylight top)
  let bestOutsideDist = Infinity;
  let bestClamp = null;

  for (const ch of graph.chambers) {
    const rx = Math.max(2.0, ch.rx - margin);
    const ry = Math.max(2.0, ch.ry - margin);
    const rz = Math.max(2.0, ch.rz - margin);
    const cx = ch.center[0];
    const cy = ch.center[1];
    const cz = ch.center[2];

    const floorLimit = (ch.floorY ?? cy - ch.ry) + Math.min(margin * 0.5, 0.7);
    const dx = px - cx;
    const dz = pz - cz;
    const dy = ch.hasSkylight && py > cy && py <= maxSkylightY ? 0 : py - cy;

    const nx = dx / rx;
    const ny = dy / ry;
    const nz = dz / rz;
    const norm = Math.sqrt(nx * nx + ny * ny + nz * nz);

    if (norm <= 1.0 && py >= floorLimit && (!ch.hasSkylight || py <= maxSkylightY)) {
      return { inside: true, x: px, y: py, z: pz, chamberId: ch.id };
    }

    // Project onto chamber interior boundary
    const inv = norm > 1.0 ? 1.0 / norm : 1.0;
    const tx = cx + dx * inv;
    const tz = cz + dz * inv;
    let ty = ch.hasSkylight && py > cy ? Math.min(py, maxSkylightY) : cy + (py - cy) * inv;
    if (ty < floorLimit) ty = floorLimit;
    const dist = Math.hypot(px - tx, py - ty, pz - tz);
    if (dist < bestOutsideDist) {
      bestOutsideDist = dist;
      bestClamp = { x: tx, y: ty, z: tz, chamberId: ch.id };
    }
  }

  // 2. Check Tunnels (multi-segment 3D capsule interior)
  for (const tun of graph.tunnels) {
    // Unbroken secret shortcut tunnels stay completely sealed outside containment until shattered!
    if (tun.secretWallId && !brokenSet.has(tun.secretWallId)) {
      continue;
    }
    const effRadius = Math.max(1.8, tun.radius - margin);
    const pts = tun.points;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const cp = closestPointOnSegment(px, py, pz, a[0], a[1], a[2], b[0], b[1], b[2]);
      if (cp.dist <= effRadius) {
        return { inside: true, x: px, y: py, z: pz, tunnelId: tun.id };
      }
      const excess = cp.dist - effRadius;
      if (excess < bestOutsideDist) {
        bestOutsideDist = excess;
        const scale = effRadius / Math.max(cp.dist, 1e-5);
        bestClamp = {
          x: cp.x + (px - cp.x) * scale,
          y: cp.y + (py - cp.y) * scale,
          z: cp.z + (pz - cp.z) * scale,
          tunnelId: tun.id,
        };
      }
    }
  }

  if (!bestClamp) return { inside: true, x: px, y: py, z: pz };
  return {
    inside: false,
    x: bestClamp.x,
    y: bestClamp.y,
    z: bestClamp.z,
    unlockedCount: unlockedSet.size,
  };
}

/**
 * Resolves physical plane blocking for locked Piezo Gates & intact Cracked Secret Walls.
 */
export function resolveDungeonBarriers(
  pos,
  vel,
  graph = LEVEL1_DUNGEON_GRAPH,
  { unlockedGates = [], brokenSecrets = [], playerRadius = 1.2 } = {}
) {
  const unlockedSet = new Set(unlockedGates || []);
  const brokenSet = new Set(brokenSecrets || []);
  const blockers = [];

  for (const g of graph.gates || []) {
    if (!unlockedSet.has(g.id)) blockers.push(g);
  }
  for (const sw of graph.secretWalls || []) {
    if (!brokenSet.has(sw.id)) blockers.push(sw);
  }

  let blockedBy = null;
  for (const b of blockers) {
    const dx = pos.x - b.pos[0];
    const dy = pos.y - b.pos[1];
    const dz = pos.z - b.pos[2];
    const nx = b.normal[0];
    const ny = b.normal[1];
    const nz = b.normal[2];
    const signed = dx * nx + dy * ny + dz * nz;
    if (Math.abs(signed) > playerRadius + 0.55) continue;

    // Radial distance perpendicular to barrier normal
    const px = dx - signed * nx;
    const py = dy - signed * ny;
    const pz = dz - signed * nz;
    const radial = Math.hypot(px, py, pz);
    if (radial > b.radius + 0.6) continue;

    // Push player gently out along whichever side they approached from
    const side = signed >= 0 ? 1 : -1;
    const target = side * (playerRadius + 0.55);
    const delta = target - signed;
    pos.x += nx * delta;
    pos.y += ny * delta;
    pos.z += nz * delta;
    if (vel) {
      const vn = vel.x * nx + vel.y * ny + vel.z * nz;
      if (vn * side < 0) {
        vel.x -= vn * nx;
        vel.y -= vn * ny;
        vel.z -= vn * nz;
      }
    }
    blockedBy = b;
  }
  return blockedBy;
}

/**
 * Finds the nearest named chamber for HUD zone readouts & AI graph localization.
 */
export function findNearestChamber(x, y, z, graph = LEVEL1_DUNGEON_GRAPH) {
  let best = graph.chambers[0];
  let bestScore = Infinity;
  for (const ch of graph.chambers) {
    const nx = (x - ch.center[0]) / ch.rx;
    const ny = (y - ch.center[1]) / ch.ry;
    const nz = (z - ch.center[2]) / ch.rz;
    const score = nx * nx + ny * ny + nz * nz;
    if (score < bestScore) {
      bestScore = score;
      best = ch;
    }
  }
  return best;
}

/**
 * Pure-JS BFS shortest path across chambers in the dungeon graph (respecting locked gates & secret walls).
 */
export function findDungeonChamberPath(
  startChamberId,
  goalChamberId,
  graph = LEVEL1_DUNGEON_GRAPH,
  { unlockedGates = [], brokenSecrets = [] } = {}
) {
  if (startChamberId === goalChamberId) return [startChamberId];
  const unlockedSet = new Set(unlockedGates || []);
  const brokenSet = new Set(brokenSecrets || []);
  const adj = new Map();
  for (const ch of graph.chambers) adj.set(ch.id, []);
  for (const tun of graph.tunnels) {
    if (tun.gateId && !unlockedSet.has(tun.gateId)) continue;
    if (tun.secretWallId && !brokenSet.has(tun.secretWallId)) continue;
    adj.get(tun.from)?.push(tun.to);
    adj.get(tun.to)?.push(tun.from);
  }
  const visited = new Set([startChamberId]);
  const queue = [[startChamberId]];
  while (queue.length > 0) {
    const path = queue.shift();
    const cur = path[path.length - 1];
    for (const nxt of adj.get(cur) || []) {
      if (visited.has(nxt)) continue;
      const nextPath = [...path, nxt];
      if (nxt === goalChamberId) return nextPath;
      visited.add(nxt);
      queue.push(nextPath);
    }
  }
  return null;
}

/**
 * Pure-JS Trap State Evaluator (deterministic cyclic timing for Geysers & Piezo-Arc beams).
 */
export function sampleTrapState(trap, elapsedTime) {
  const cycle = trap.cycleSec || 4.0;
  const warn = trap.warnSec || 1.0;
  const active = trap.activeSec || 1.2;
  const t = ((elapsedTime + (trap.phaseOffset || 0)) % cycle + cycle) % cycle;
  if (t < warn) {
    return { phase: 'warn', progress: t / Math.max(0.01, warn), dangerous: false };
  }
  if (t < warn + active) {
    return { phase: 'active', progress: (t - warn) / Math.max(0.01, active), dangerous: true };
  }
  return {
    phase: 'idle',
    progress: (t - warn - active) / Math.max(0.01, cycle - warn - active),
    dangerous: false,
  };
}

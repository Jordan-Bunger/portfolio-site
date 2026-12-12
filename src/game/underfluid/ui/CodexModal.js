/**
 * CodexModal — Progressive Field Codex (Encyclopedia) with Live 3D Specimen Turntable
 *
 * Categories: All · Chassis (1) · Drones (3) · Hostiles (9) · Bosses (2)
 * Unlock stages:
 *   0 = UNKNOWN     (Classified wireframe silhouette)
 *   1 = ENCOUNTERED (Name, Habitat, Lore & Combat Weakness)
 *   2 = MASTERED    (Full Stats, Drops & Illuminated 3D Model Inspection)
 *
 * Includes a non-destructive "Preview All" toggle for quick recruiter inspection.
 */

import * as THREE from 'three';
import {
  CODEX_CATEGORIES,
  CODEX_ENTRIES,
  CODEX_ENTRY_MAP,
  CODEX_STAGES,
  computeCodexStats,
  getActiveCodexEntries,
} from '../data/codexCatalog.js';
import {
  buildArticulatedBlade,
  buildCrystalCluster,
  buildEnergyVeinNodes,
  buildSegmentedPlateRing,
  createGlowAccentMaterial,
  createMineralTrimMaterial,
} from '../entities/ProceduralRigParts.js';

function formatTacticsForDevice(text, activeDevice = 'kbm') {
  if (!text || activeDevice !== 'gamepad') return text || '';
  return text
    .replace(/\[E\]/g, '[LB]')
    .replace(/\[Shift\]/g, '[B]')
    .replace(/\[RMB\]/g, '[RT]')
    .replace(/\[RMB\/RT\]/g, '[RT]')
    .replace(/\[E\/LB\]/g, '[LB]')
    .replace(/\[X\]/g, '[RT]')
    .replace(/\[Tab\]/g, '[R3]')
    .replace(/\[V\]/g, '[L3]')
    .replace(/\[R\]/g, '[X]')
    .replace(/\[2\]/g, '[D-Pad Left]')
    .replace(/\[3\]/g, '[D-Pad Right]');
}

function buildSpecimenMesh(entry, locked = false) {
  const group = new THREE.Group();
  const baseColor = locked ? 0x1e293b : entry.coreHex || 0x162232;
  const emissiveColor = locked ? 0x38bdf8 : entry.colorHex || 0x5eead4;

  const bodyMat = locked
    ? new THREE.MeshBasicMaterial({
        color: 0x334155,
        wireframe: true,
        transparent: true,
        opacity: 0.52,
      })
    : createMineralTrimMaterial({
        color: baseColor,
        emissive: emissiveColor,
        emissiveIntensity: 0.58,
        roughness: 0.26,
        metalness: 0.68,
      });

  const trimMat = locked
    ? bodyMat
    : createMineralTrimMaterial({
        color: 0x0b1624,
        emissive: emissiveColor,
        emissiveIntensity: 0.26,
        roughness: 0.34,
        metalness: 0.78,
      });

  const glowMat = locked
    ? new THREE.MeshBasicMaterial({
        color: 0x475569,
        transparent: true,
        opacity: 0.35,
        wireframe: true,
      })
    : createGlowAccentMaterial(emissiveColor, 0.9);

  const goldMat = locked
    ? glowMat
    : createGlowAccentMaterial(0xfde047, 0.92);

  const anim = {
    spinners: [], // { obj, axis, speed }
    tailSegments: [], // { pivot, index }
    wings: [], // { pivot, side, amp }
    pulses: [], // Object3D
  };

  const shape = entry.shape;
  if (shape === 'player') {
    // Full Sculpted Phase-1 Silicate Organism Chassis
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 1), bodyMat);
    core.scale.set(0.92, 0.72, 1.38);
    group.add(core);

    const dorsalMantle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.58, 1.18, 6), trimMat);
    dorsalMantle.rotation.x = Math.PI * 0.5;
    dorsalMantle.position.set(0, 0.25, -0.08);
    dorsalMantle.scale.set(1.05, 1.0, 0.48);
    group.add(dorsalMantle);

    const prow = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.84, 4), bodyMat);
    prow.rotation.x = -Math.PI * 0.5;
    prow.position.set(0, 0.04, -1.08);
    prow.scale.set(1.15, 1.0, 0.52);
    group.add(prow);

    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.76), trimMat);
      cheek.position.set(sx * 0.46, 0.04, -0.34);
      cheek.rotation.y = sx * 0.26;
      group.add(cheek);
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.52), glowMat);
      vein.position.set(sx * 0.54, 0.08, -0.42);
      vein.rotation.y = sx * 0.28;
      group.add(vein);
    }

    const crest = buildCrystalCluster({
      count: 5,
      radius: 0.24,
      heightMin: 0.28,
      heightMax: 0.54,
      tipRadius: 0.025,
      baseRadius: 0.075,
      radialTilt: 0.42,
      material: bodyMat,
      yOffset: 0.34,
    });
    crest.rotation.x = -0.32;
    group.add(crest);

    for (let s = 0; s < 4; s += 1) {
      const segPivot = new THREE.Group();
      segPivot.position.set(0, -0.02, 0.74 + s * 0.36);
      const sz = 0.28 - s * 0.05;
      const segMesh = new THREE.Mesh(new THREE.OctahedronGeometry(sz, 0), s % 2 === 0 ? bodyMat : trimMat);
      segMesh.scale.set(0.72, 0.58, 1.45);
      segPivot.add(segMesh);
      group.add(segPivot);
      anim.tailSegments.push({ pivot: segPivot, index: s });
    }

    const finGeo = new THREE.ConeGeometry(0.24, 1.32, 4);
    finGeo.rotateX(Math.PI * 0.5);
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
      const finPivot = new THREE.Group();
      finPivot.position.set(Math.cos(a) * 0.56, Math.sin(a) * 0.48, 0.42);
      const fin = new THREE.Mesh(finGeo, bodyMat);
      fin.position.z = 0.46;
      fin.scale.set(0.65, 0.28, 1.0);
      finPivot.add(fin);
      group.add(finPivot);
      anim.wings.push({ pivot: finPivot, side: i % 2 === 0 ? 1 : -1, amp: 0.14 });
    }

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.032, 8, 40), glowMat);
    ring.rotation.x = Math.PI * 0.5;
    group.add(ring);
    anim.spinners.push({ obj: ring, axis: 'z', speed: 0.85 });
  } else if (shape === 'bulwark') {
    const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.48, 6), bodyMat);
    hex.rotation.x = Math.PI * 0.5;
    group.add(hex);
    const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), glowMat);
    eye.position.z = -0.28;
    group.add(eye);
    anim.pulses.push(eye);
    const collar = buildSegmentedPlateRing({
      count: 6,
      radius: 0.84,
      plateWidth: 0.38,
      plateHeight: 0.3,
      plateDepth: 0.12,
      tilt: 0.28,
      material: trimMat,
      glowColor: locked ? null : 0x34d399,
    });
    collar.rotation.x = Math.PI * 0.5;
    group.add(collar);
    anim.spinners.push({ obj: collar, axis: 'z', speed: 0.5 });

    const shieldGroup = new THREE.Group();
    shieldGroup.position.z = -1.1;
    const shield = new THREE.Mesh(
      new THREE.CircleGeometry(1.22, 6),
      new THREE.MeshBasicMaterial({
        color: locked ? 0x475569 : 0x34d399,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        wireframe: locked,
      })
    );
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.04, 6, 6), glowMat);
    shieldGroup.add(shield, rim);
    group.add(shieldGroup);
    anim.spinners.push({ obj: shieldGroup, axis: 'z', speed: -0.35 });
  } else if (shape === 'striker') {
    const dart = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.62, 5), bodyMat);
    dart.rotation.x = -Math.PI * 0.5;
    group.add(dart);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.62, 4), glowMat);
    nose.rotation.x = -Math.PI * 0.5;
    nose.position.z = -1.02;
    group.add(nose);
    for (const sx of [-1, 1]) {
      const wPiv = new THREE.Group();
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.48), bodyMat);
      wing.position.set(sx * 0.64, 0.02, 0.16);
      wing.rotation.y = -sx * 0.36;
      wing.rotation.z = -sx * 0.14;
      wPiv.add(wing);
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.035, 0.07), glowMat);
      vein.position.set(sx * 0.64, 0.07, 0.14);
      vein.rotation.y = -sx * 0.36;
      wPiv.add(vein);
      const canard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.22), trimMat);
      canard.position.set(sx * 0.38, -0.18, -0.28);
      canard.rotation.z = sx * 0.45;
      wPiv.add(canard);
      group.add(wPiv);
      anim.wings.push({ pivot: wPiv, side: sx, amp: 0.06 });
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.032, 6, 28), glowMat);
    ring.rotation.x = Math.PI * 0.5;
    group.add(ring);
    anim.spinners.push({ obj: ring, axis: 'z', speed: 1.0 });
  } else if (shape === 'siphon') {
    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.64, 1), bodyMat);
    prism.scale.set(0.88, 1.25, 0.88);
    group.add(prism);
    anim.pulses.push(prism);
    for (const sy of [-1, 1]) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.62, 5), trimMat);
      spire.position.y = sy * 0.96;
      if (sy < 0) spire.rotation.x = Math.PI;
      group.add(spire);
    }
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.042, 8, 32), glowMat);
    group.add(ringA);
    anim.spinners.push({ obj: ringA, axis: 'x', speed: 1.1 });
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.032, 8, 28), glowMat);
    ringB.rotation.y = Math.PI * 0.5;
    group.add(ringB);
    anim.spinners.push({ obj: ringB, axis: 'y', speed: -1.4 });
    const nodes = buildEnergyVeinNodes({ count: 4, radius: 1.02, size: 0.12, color: locked ? 0x475569 : 0x5eead4 });
    group.add(nodes);
    anim.spinners.push({ obj: nodes, axis: 'z', speed: 0.9 });
  } else if (shape === 'stalker') {
    // Sculpted Phase-1 Shard Stalker (beveled predator + orbiting cutting blades + dorsal fins)
    const core = new THREE.Mesh(new THREE.TetrahedronGeometry(0.88, 0), bodyMat);
    core.scale.set(0.95, 0.78, 1.42);
    group.add(core);
    const spine = buildCrystalCluster({
      count: 4,
      radius: 0.25,
      heightMin: 0.35,
      heightMax: 0.65,
      tipRadius: 0.03,
      baseRadius: 0.09,
      radialTilt: 0.45,
      material: trimMat,
      yOffset: 0.38,
    });
    group.add(spine);
    const orbit = new THREE.Group();
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      const blade = buildArticulatedBlade({
        length: 1.15,
        width: 0.18,
        thickness: 0.06,
        bladeMat: bodyMat,
        edgeColor: locked ? 0x475569 : emissiveColor,
        guardMat: trimMat,
      });
      blade.position.set(Math.cos(a) * 1.18, -0.35, Math.sin(a) * 1.18);
      blade.rotation.y = -a;
      blade.rotation.z = 0.25;
      orbit.add(blade);
    }
    group.add(orbit);
    anim.spinners.push({ obj: orbit, axis: 'y', speed: 1.5 });
  } else if (shape === 'weaver') {
    // Sculpted Phase-1 Prism Weaver (refractive artillery core + dual gyro rings + lens capacitors)
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.78, 1), bodyMat);
    core.scale.set(0.75, 1.48, 0.75);
    group.add(core);
    const collar = buildSegmentedPlateRing({
      count: 6,
      radius: 0.92,
      plateWidth: 0.28,
      plateHeight: 0.42,
      plateDepth: 0.08,
      tilt: 0.3,
      material: trimMat,
      glowColor: locked ? null : emissiveColor,
    });
    group.add(collar);
    anim.spinners.push({ obj: collar, axis: 'y', speed: 0.85 });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.045, 8, 36), glowMat);
    ringA.rotation.x = Math.PI * 0.32;
    group.add(ringA);
    anim.spinners.push({ obj: ringA, axis: 'z', speed: 1.2 });
    const nodes = buildEnergyVeinNodes({ count: 6, radius: 1.36, size: 0.12, color: locked ? 0x475569 : 0xfde047 });
    nodes.rotation.x = Math.PI * 0.32;
    group.add(nodes);
    anim.spinners.push({ obj: nodes, axis: 'z', speed: -1.0 });
  } else if (shape === 'geode') {
    // Sculpted Phase-1 Magma Geode (volcanic shell + glowing inner vents + crystal crown)
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.96, 1), bodyMat);
    group.add(shell);
    anim.pulses.push(shell);
    const vents = buildCrystalCluster({
      count: 8,
      radius: 0.82,
      heightMin: 0.35,
      heightMax: 0.72,
      tipRadius: 0.05,
      baseRadius: 0.15,
      radialTilt: 0.85,
      material: trimMat,
      yOffset: 0.1,
    });
    group.add(vents);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.055, 8, 28), glowMat);
    ring.rotation.x = Math.PI * 0.5;
    group.add(ring);
    anim.spinners.push({ obj: ring, axis: 'z', speed: 0.75 });
  } else if (shape === 'sentinel') {
    // Sculpted Phase-1 Basalt Sentinel (fortified core + 4 heavy beveled shield plates + shockwave ring)
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 0), bodyMat);
    group.add(core);
    const crown = buildCrystalCluster({
      count: 6,
      radius: 0.45,
      heightMin: 0.4,
      heightMax: 0.75,
      tipRadius: 0.04,
      baseRadius: 0.12,
      radialTilt: 0.28,
      material: trimMat,
      yOffset: 0.65,
    });
    group.add(crown);
    const shieldRing = buildSegmentedPlateRing({
      count: 4,
      radius: 1.38,
      plateWidth: 0.72,
      plateHeight: 1.25,
      plateDepth: 0.22,
      tilt: 0.14,
      material: trimMat,
      glowColor: locked ? null : emissiveColor,
    });
    group.add(shieldRing);
    anim.spinners.push({ obj: shieldRing, axis: 'y', speed: 0.72 });
  } else if (shape === 'reaper') {
    // Sculpted Zone-2 Abyssal Reaper (twin articulated curved obsidian scythes + predator spine)
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.74, 1), bodyMat);
    body.scale.set(0.8, 1.15, 1.35);
    group.add(body);
    const crest = buildCrystalCluster({
      count: 5,
      radius: 0.34,
      heightMin: 0.42,
      heightMax: 0.82,
      tipRadius: 0.03,
      baseRadius: 0.1,
      radialTilt: 0.48,
      material: trimMat,
      yOffset: 0.48,
    });
    group.add(crest);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(sx * 0.78, 0.12, -0.15);
      const scythe = buildArticulatedBlade({
        length: 1.95,
        width: 0.24,
        thickness: 0.07,
        bladeMat: trimMat,
        edgeColor: locked ? 0x475569 : 0xe11d48,
        guardMat: bodyMat,
        curved: true,
      });
      scythe.rotation.x = -Math.PI * 0.42;
      scythe.rotation.z = sx * 0.32;
      arm.add(scythe);
      group.add(arm);
      anim.wings.push({ pivot: arm, side: sx, amp: 0.12 });
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.036, 8, 32), glowMat);
    ring.rotation.x = Math.PI * 0.5;
    group.add(ring);
    anim.spinners.push({ obj: ring, axis: 'z', speed: -1.1 });
  } else if (shape === 'lance') {
    // Sculpted Zone-2 Void Spire Lance (elongated sniper rail-barrel + dual targeting gyro rings)
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.44, 2.35, 6), bodyMat);
    barrel.rotation.x = Math.PI * 0.5;
    group.add(barrel);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 4), goldMat);
    tip.rotation.x = -Math.PI * 0.5;
    tip.position.z = -1.45;
    group.add(tip);
    anim.pulses.push(tip);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.042, 8, 32), glowMat);
    ringA.position.z = -0.35;
    group.add(ringA);
    anim.spinners.push({ obj: ringA, axis: 'z', speed: 1.6 });
    const collar = buildSegmentedPlateRing({
      count: 6,
      radius: 0.78,
      plateWidth: 0.24,
      plateHeight: 0.52,
      plateDepth: 0.08,
      tilt: 0.18,
      material: trimMat,
      glowColor: locked ? null : 0xf59e0b,
    });
    collar.rotation.x = Math.PI * 0.5;
    collar.position.z = 0.35;
    group.add(collar);
    anim.spinners.push({ obj: collar, axis: 'z', speed: -0.95 });
  } else if (shape === 'juggernaut') {
    // Sculpted Zone-2 Fracture Juggernaut (armored 6-plate siege colossus + pulsing seismic halo)
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.96, 1), bodyMat);
    core.scale.set(1.12, 1.15, 1.05);
    group.add(core);
    const armor = buildSegmentedPlateRing({
      count: 6,
      radius: 1.42,
      plateWidth: 0.62,
      plateHeight: 1.32,
      plateDepth: 0.24,
      tilt: 0.16,
      material: trimMat,
      glowColor: locked ? null : 0xf97316,
    });
    group.add(armor);
    anim.spinners.push({ obj: armor, axis: 'y', speed: 0.55 });
    const spikes = buildCrystalCluster({
      count: 6,
      radius: 0.58,
      heightMin: 0.52,
      heightMax: 0.92,
      tipRadius: 0.05,
      baseRadius: 0.16,
      radialTilt: 0.32,
      material: bodyMat,
      yOffset: 0.78,
    });
    group.add(spikes);
    const seismicRing = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.05, 8, 36), goldMat);
    seismicRing.rotation.x = Math.PI * 0.5;
    seismicRing.position.y = -0.65;
    group.add(seismicRing);
    anim.spinners.push({ obj: seismicRing, axis: 'z', speed: -0.8 });
  } else if (shape === 'khor-vexis') {
    // Sculpted Zone-2 Final Boss: KHOR-VEXIS, THE ABYSSAL ARBITER (Dual Arbiter Greatswords + Sovereign Crown)
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 1), bodyMat);
    core.scale.set(0.95, 1.48, 0.95);
    group.add(core);
    const mantle = buildSegmentedPlateRing({
      count: 6,
      radius: 1.18,
      plateWidth: 0.44,
      plateHeight: 0.95,
      plateDepth: 0.16,
      tilt: 0.24,
      material: trimMat,
      glowColor: locked ? null : 0xfbbf24,
    });
    group.add(mantle);
    anim.spinners.push({ obj: mantle, axis: 'y', speed: 0.5 });
    const crown = buildCrystalCluster({
      count: 7,
      radius: 0.52,
      heightMin: 0.55,
      heightMax: 1.05,
      tipRadius: 0.04,
      baseRadius: 0.14,
      radialTilt: 0.36,
      material: goldMat,
      yOffset: 1.05,
    });
    group.add(crown);
    for (const sx of [-1, 1]) {
      const bladePivot = new THREE.Group();
      bladePivot.position.set(sx * 1.18, 0.05, 0.0);
      const greatsword = buildArticulatedBlade({
        length: 2.45,
        width: 0.32,
        thickness: 0.09,
        bladeMat: trimMat,
        edgeColor: locked ? 0x475569 : 0xfde047,
        guardMat: bodyMat,
      });
      greatsword.position.y = -1.1;
      greatsword.rotation.z = -sx * 0.24;
      bladePivot.add(greatsword);
      group.add(bladePivot);
      anim.wings.push({ pivot: bladePivot, side: sx, amp: 0.09 });
    }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.055, 10, 48), goldMat);
    group.add(halo);
    anim.spinners.push({ obj: halo, axis: 'z', speed: 0.65 });
  } else if (shape === 'vex-khar' || shape === 'aether-khar') {
    // Sculpted Boss: VEX-KHAR (Piezo-Conduit Sovereign) / AETHER-KHAR
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.98, 1), bodyMat);
    core.scale.set(0.98, 1.42, 0.98);
    group.add(core);
    const mantle = buildSegmentedPlateRing({
      count: 6,
      radius: 1.24,
      plateWidth: 0.42,
      plateHeight: 0.88,
      plateDepth: 0.16,
      tilt: 0.22,
      material: trimMat,
      glowColor: locked ? null : emissiveColor,
    });
    group.add(mantle);
    anim.spinners.push({ obj: mantle, axis: 'y', speed: -0.6 });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.055, 10, 44), glowMat);
    group.add(outerRing);
    anim.spinners.push({ obj: outerRing, axis: 'x', speed: 0.72 });
    const crown = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 6, shape === 'aether-khar' ? 8 : 6),
      goldMat
    );
    crown.rotation.x = Math.PI * 0.5;
    crown.position.y = 1.62;
    group.add(crown);
    anim.spinners.push({ obj: crown, axis: 'z', speed: 0.95 });
    const spires = buildCrystalCluster({
      count: 6,
      radius: 0.46,
      heightMin: 0.48,
      heightMax: 0.95,
      tipRadius: 0.035,
      baseRadius: 0.12,
      radialTilt: 0.34,
      material: bodyMat,
      yOffset: 0.95,
    });
    group.add(spires);
    if (shape === 'aether-khar') {
      const wMat = new THREE.MeshBasicMaterial({
        color: locked ? 0x475569 : 0xfbbf24,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        wireframe: locked,
      });
      for (const s of [-1, 1]) {
        const piv = new THREE.Group();
        const w = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.85), wMat);
        w.position.set(s * 1.45, 0.15, 0);
        piv.add(w);
        group.add(piv);
        anim.wings.push({ pivot: piv, side: s, amp: 0.12 });
      }
    } else {
      const pylonOrbit = new THREE.Group();
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2;
        const py = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), bodyMat);
        py.scale.set(0.65, 2.0, 0.65);
        py.position.set(Math.cos(a) * 1.56, 0, Math.sin(a) * 1.56);
        pylonOrbit.add(py);
      }
      group.add(pylonOrbit);
      anim.spinners.push({ obj: pylonOrbit, axis: 'y', speed: 0.9 });
    }
  } else if (shape === 'crusher') {
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), bodyMat);
    body.scale.set(1.1, 0.82, 1.35);
    group.add(body);
    for (let i = 0; i < 4; i += 1) {
      const sx = i < 2 ? -1 : 1;
      const sz = i % 2 === 0 ? -0.65 : 0.65;
      const leg = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.05, 4), trimMat);
      leg.rotation.x = Math.PI;
      leg.position.set(sx * 0.85, -0.55, sz);
      group.add(leg);
    }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.045, 8, 32), glowMat);
    halo.rotation.x = Math.PI * 0.5;
    group.add(halo);
    anim.spinners.push({ obj: halo, axis: 'z', speed: 0.8 });
  } else if (shape === 'ray') {
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), bodyMat);
    body.scale.set(0.8, 0.5, 1.55);
    group.add(body);
    for (const s of [-1, 1]) {
      const piv = new THREE.Group();
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.85), bodyMat);
      wing.position.set(s * 0.82, 0, 0);
      piv.add(wing);
      group.add(piv);
      anim.wings.push({ pivot: piv, side: s, amp: 0.14 });
    }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.045, 8, 32), glowMat);
    halo.rotation.x = Math.PI * 0.5;
    group.add(halo);
    anim.spinners.push({ obj: halo, axis: 'z', speed: 0.85 });
  } else {
    // Warden / default elite monolith
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.02, 1), bodyMat);
    core.scale.set(0.95, 1.35, 0.95);
    group.add(core);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.055, 8, 32), glowMat);
    halo.rotation.x = Math.PI * 0.5;
    group.add(halo);
    anim.spinners.push({ obj: halo, axis: 'z', speed: 0.8 });
  }

  group.userData.anim = anim;
  return group;
}

export class CodexModal {
  constructor({ onClose, onToggleRevealAll, onSwitchHub } = {}) {
    this.callbacks = { onClose, onToggleRevealAll, onSwitchHub };
    this.isOpen = false;
    this.activeCategory = 'all';
    this.selectedId = CODEX_ENTRIES[0].id;
    this.codexState = {};
    this.revealAll = false;
    this.includeAct3 = false;
    this.activeDevice = 'kbm';
    this.nexusUnlocked = false;

    // Dedicated lightweight 3D preview turntable (only rendered while open)
    this._previewRenderer = null;
    this._previewScene = null;
    this._previewCamera = null;
    this._previewSpecimen = null;
    this._rafId = null;
    this._drag = false;
    this._lastX = 0;
    this._rotY = 0.5;
    this._rotX = 0.16;

    this._buildDOM();
  }

  _buildDOM() {
    this.root = document.createElement('div');
    this.root.dataset.hudInteractive = 'true';
    this.root.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 70;
      display: none;
      align-items: center;
      justify-content: center;
      background: rgba(2, 10, 20, 0.82);
      backdrop-filter: blur(12px);
      font-family: "JetBrains Mono", ui-monospace, monospace;
      color: #e2e8f0;
      padding: 18px;
      pointer-events: auto;
    `;
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
      e.stopPropagation();
    });
    this.root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    this.card = document.createElement('div');
    this.card.style.cssText = `
      width: min(980px, 96vw);
      height: min(680px, 88vh);
      display: flex;
      flex-direction: column;
      border-radius: 14px;
      border: 1px solid rgba(56, 189, 248, 0.42);
      background: linear-gradient(155deg, rgba(6, 20, 34, 0.97), rgba(10, 16, 30, 0.98));
      box-shadow: 0 28px 80px rgba(0, 0, 0, 0.72);
      overflow: hidden;
    `;
    this.root.appendChild(this.card);
    document.body.appendChild(this.root);
  }

  open({
    codexState = {},
    revealAll = false,
    initialEntryId = null,
    includeAct3 = false,
    activeDevice = 'kbm',
    nexusUnlocked = false,
  } = {}) {
    this.codexState = codexState || {};
    this.revealAll = Boolean(revealAll);
    this.includeAct3 = Boolean(includeAct3);
    this.activeDevice = activeDevice || 'kbm';
    this.nexusUnlocked = Boolean(nexusUnlocked);
    if (initialEntryId && CODEX_ENTRY_MAP[initialEntryId]) {
      this.selectedId = initialEntryId;
    }
    this.isOpen = true;
    this.root.style.display = 'flex';
    this._render();
    this._startPreviewLoop();
  }

  rotateBy(dx) {
    if (!this.isOpen || !Number.isFinite(dx)) return;
    this._rotY += dx;
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.style.display = 'none';
    this._stopPreviewLoop();
    this.callbacks.onClose?.();
  }

  update({ codexState = null, revealAll = null } = {}) {
    if (codexState) this.codexState = codexState;
    if (revealAll !== null) this.revealAll = Boolean(revealAll);
    if (this.isOpen) this._render();
  }

  _getEffectiveStage(entry) {
    if (this.revealAll) return CODEX_STAGES.MASTERED;
    const rec = this.codexState[entry.id];
    return rec ? Math.max(entry.defaultStage, Number(rec.stage || 0)) : entry.defaultStage;
  }

  _mountPreviewCanvas() {
    const mount = this.card.querySelector('[data-el="codex-3d-mount"]');
    if (!mount) return;

    if (!this._previewRenderer) {
      this._previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      this._previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this._previewRenderer.setSize(320, 220);

      this._previewScene = new THREE.Scene();
      this._previewCamera = new THREE.PerspectiveCamera(42, 320 / 220, 0.1, 40);
      this._previewCamera.position.set(0, 0.55, 5.2);
      this._previewCamera.lookAt(0, 0, 0);

      this._previewScene.add(new THREE.AmbientLight(0x93c5fd, 0.85));
      const key = new THREE.DirectionalLight(0xffffff, 1.5);
      key.position.set(4, 6, 5);
      this._previewScene.add(key);
      const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
      rim.position.set(-4, -2, -4);
      this._previewScene.add(rim);
    }

    const canvas = this._previewRenderer.domElement;
    canvas.style.cssText = 'width:100%;height:100%;display:block;cursor:grab;';
    mount.innerHTML = '';
    mount.appendChild(canvas);

    canvas.onpointerdown = (e) => {
      this._drag = true;
      this._lastX = e.clientX;
      canvas.style.cursor = 'grabbing';
    };
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointermove', this._onPointerMove);

    this._rebuildSpecimen();
  }

  _onPointerUp = () => {
    this._drag = false;
    if (this._previewRenderer?.domElement) {
      this._previewRenderer.domElement.style.cursor = 'grab';
    }
  };

  _onPointerMove = (e) => {
    if (!this._drag || !this.isOpen) return;
    const dx = e.clientX - this._lastX;
    this._lastX = e.clientX;
    this._rotY += dx * 0.014;
  };

  _rebuildSpecimen() {
    if (!this._previewScene) return;
    if (this._previewSpecimen) {
      this._previewScene.remove(this._previewSpecimen);
      this._previewSpecimen = null;
    }
    const entry = CODEX_ENTRY_MAP[this.selectedId] || CODEX_ENTRIES[0];
    const stage = this._getEffectiveStage(entry);
    this._previewSpecimen = buildSpecimenMesh(entry, stage === CODEX_STAGES.UNKNOWN);
    if (entry.faction === 'boss') {
      this._previewSpecimen.scale.setScalar(0.8);
      this._previewSpecimen.position.y = -0.22;
    }
    this._previewScene.add(this._previewSpecimen);
  }

  _startPreviewLoop() {
    if (this._rafId) return;
    let lastTs = performance.now();
    let clock = 0;
    const tick = (now = performance.now()) => {
      if (!this.isOpen) {
        this._rafId = null;
        return;
      }
      this._rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) * 0.001));
      lastTs = now;
      clock += dt;

      if (this._previewSpecimen) {
        if (!this._drag) this._rotY += dt * 0.65;
        this._previewSpecimen.rotation.y = this._rotY;
        this._previewSpecimen.rotation.x = this._rotX;

        const anim = this._previewSpecimen.userData?.anim;
        if (anim) {
          for (const sp of anim.spinners) {
            sp.obj.rotation[sp.axis] += dt * sp.speed;
          }
          for (const seg of anim.tailSegments) {
            const ph = clock * 4.2 - seg.index * 0.72;
            seg.pivot.position.x = Math.sin(ph) * (0.045 + seg.index * 0.03);
            seg.pivot.rotation.y = Math.cos(ph) * 0.22;
          }
          for (const w of anim.wings) {
            w.pivot.rotation.z = w.side * Math.sin(clock * 2.8) * w.amp;
          }
          for (let i = 0; i < anim.pulses.length; i += 1) {
            const s = 1 + Math.sin(clock * 3.8 + i) * 0.08;
            anim.pulses[i].scale.setScalar(s);
          }
        }
      }
      if (this._previewRenderer && this._previewScene && this._previewCamera) {
        this._previewRenderer.render(this._previewScene, this._previewCamera);
      }
    };
    tick();
  }

  _stopPreviewLoop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointermove', this._onPointerMove);
  }

  _render() {
    const activeEntries = getActiveCodexEntries({ includeAct3: this.includeAct3 });
    const stats = computeCodexStats(this.codexState, { includeAct3: this.includeAct3 });
    const filtered = activeEntries.filter(
      (e) => this.activeCategory === 'all' || e.category === this.activeCategory
    );
    if (!filtered.some((e) => e.id === this.selectedId) && filtered.length > 0) {
      this.selectedId = filtered[0].id;
    }
    const selected = CODEX_ENTRY_MAP[this.selectedId] || activeEntries[0] || CODEX_ENTRIES[0];
    const stage = this._getEffectiveStage(selected);
    const rec = this.codexState[selected.id] || { encounters: 0, defeats: 0 };
    const isPad = this.activeDevice === 'gamepad';
    const closeLbl = isPad ? 'CLOSE [B]' : 'CLOSE [J / ESC]';

    const factionBadge = (faction) => {
      if (faction === 'ally') return { lbl: 'ALLY', color: '#5eead4', bg: 'rgba(13,148,136,0.22)' };
      if (faction === 'boss') return { lbl: 'BOSS', color: '#fde047', bg: 'rgba(113,63,18,0.34)' };
      return { lbl: 'HOSTILE', color: '#fb7185', bg: 'rgba(159,18,57,0.28)' };
    };

    const listHtml = filtered
      .map((entry) => {
        const st = this._getEffectiveStage(entry);
        const active = entry.id === selected.id;
        const fb = factionBadge(entry.faction);
        const stageTag =
          st === CODEX_STAGES.MASTERED
            ? '★ MASTERED'
            : st === CODEX_STAGES.ENCOUNTERED
            ? '◉ ENCOUNTERED'
            : '??? LOCKED';
        return `
          <button type="button" data-entry="${entry.id}" style="cursor:pointer;text-align:left;width:100%;padding:9px 11px;border-radius:10px;border:1px solid ${
          active ? `${entry.accent}cc` : 'rgba(148,163,184,0.2)'
        };background:${active ? 'rgba(14,42,66,0.72)' : 'rgba(8,20,34,0.58)'};color:#f0fdfa;font-family:inherit;display:flex;flex-direction:column;gap:4px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span style="font-size:11px;font-weight:700;color:${st === 0 ? '#64748b' : '#f0fdfa'};">
                ${st === 0 ? '??? CLASSIFIED SPECIMEN' : entry.name}
              </span>
              <span style="font-size:8px;padding:1px 6px;border-radius:999px;background:${fb.bg};color:${fb.color};font-weight:700;">${fb.lbl}</span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:9px;color:#94a3b8;">
              <span>${st === 0 ? entry.biome.split('(')[0].trim() : entry.subtitle}</span>
              <span style="color:${st === 2 ? '#5eead4' : st === 1 ? '#fde047' : '#475569'};">${stageTag}</span>
            </div>
          </button>
        `;
      })
      .join('');

    const fbSel = factionBadge(selected.faction);
    const statRowsHtml =
      stage >= CODEX_STAGES.MASTERED
        ? Object.entries(selected.stats)
            .map(
              ([k, v]) => `
            <div style="padding:7px 9px;border-radius:8px;border:1px solid rgba(148,163,184,0.18);background:rgba(15,23,42,0.55);">
              <div style="font-size:8px;letter-spacing:0.12em;color:#7dd3fc;text-transform:uppercase;">${k}</div>
              <div style="font-size:11px;color:#f0fdfa;font-weight:600;margin-top:2px;">${v}</div>
            </div>
          `
            )
            .join('')
        : `<div style="grid-column:1/-1;padding:10px;border-radius:8px;border:1px dashed rgba(148,163,184,0.3);font-size:10px;color:#94a3b8;">
            Defeat this specimen once to decrypt full biometric stats &amp; loot drop tables.
          </div>`;

    this.card.innerHTML = `
      <!-- Expedition Hub Top Switcher -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 18px;border-bottom:1px solid rgba(56,189,248,0.2);background:rgba(2,10,18,0.94);flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span style="font-size:9px;letter-spacing:0.14em;color:#64748b;margin-right:4px;">EXPEDITION HUB</span>
          <button type="button" data-hub-switch="map" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(192,132,252,0.35);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#9678; 3D MAP</button>
          <button type="button" data-hub-switch="objectives" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(250,204,21,0.4);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#10022; OBJECTIVES</button>
          <button type="button" data-hub-switch="codex" data-active="true" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(56,189,248,0.85);background:rgba(14,116,144,0.38);color:#f0fdfa;font-family:inherit;font-size:9px;font-weight:700;">&#9672; CODEX</button>
          <button type="button" data-hub-switch="loadout" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(52,211,153,0.35);background:rgba(15,23,42,0.65);color:#cbd5e1;font-family:inherit;font-size:9px;font-weight:700;">&#11041; LOADOUT</button>
          ${
            this.nexusUnlocked
              ? `<button type="button" data-hub-switch="nexus" style="cursor:pointer;padding:4px 10px;border-radius:999px;border:1px solid rgba(94,234,212,0.52);background:rgba(6,78,59,0.55);color:#a7f3d0;font-family:inherit;font-size:9px;font-weight:700;">&#10022; ENTER NEXUS</button>`
              : ''
          }
        </div>
        <span style="font-size:9px;color:#64748b;">${isPad ? 'D-Pad Navigate · LB/RB Categories · RS Rotate 3D · B Close' : 'Click Tabs · Drag to Rotate 3D · Esc Close'}</span>
      </div>

      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 18px;border-bottom:1px solid rgba(56,189,248,0.22);background:rgba(4,14,24,0.85);">
        <div>
          <div style="font-size:10px;letter-spacing:0.16em;color:#38bdf8;">FIELD CODEX // PROGRESSIVE ENCYCLOPEDIA</div>
          <div style="display:flex;align-items:center;gap:10px;margin-top:3px;font-size:12px;">
            <strong style="color:#f0fdfa;">${stats.discovered}/${stats.total} DISCOVERED</strong>
            <span style="color:#5eead4;">&middot; ${stats.mastered}/${stats.total} MASTERED</span>
            ${this.revealAll ? '<span style="font-size:9px;padding:2px 7px;border-radius:999px;background:rgba(250,204,21,0.2);border:1px solid rgba(250,204,21,0.65);color:#fef08a;">PREVIEW ALL ACTIVE</span>' : ''}
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button type="button" data-action="toggle-reveal" style="cursor:pointer;padding:6px 11px;border-radius:8px;border:1px solid ${
            this.revealAll ? 'rgba(250,204,21,0.75)' : 'rgba(148,163,184,0.38)'
          };background:${this.revealAll ? 'rgba(113,63,18,0.35)' : 'rgba(15,23,42,0.75)'};color:${
      this.revealAll ? '#fef08a' : '#cbd5e1'
    };font-family:inherit;font-size:10px;font-weight:700;">
            ${this.revealAll ? 'HIDE LOCKED' : 'PREVIEW ALL (DEMO)'}
          </button>
          <button type="button" data-action="close" style="cursor:pointer;padding:6px 13px;border-radius:8px;border:1px solid rgba(94,234,212,0.68);background:rgba(13,148,136,0.28);color:#f0fdfa;font-family:inherit;font-size:10px;font-weight:700;">
            ${closeLbl}
          </button>
        </div>
      </div>

      <!-- Category Tabs -->
      <div style="display:flex;gap:6px;padding:9px 18px;border-bottom:1px solid rgba(148,163,184,0.16);overflow-x:auto;background:rgba(6,16,28,0.62);">
        ${CODEX_CATEGORIES.map(
          (c) => `
          <button type="button" data-cat="${c.id}" data-active="${this.activeCategory === c.id ? 'true' : 'false'}" style="cursor:pointer;padding:5px 12px;border-radius:999px;border:1px solid ${
            this.activeCategory === c.id ? 'rgba(56,189,248,0.85)' : 'rgba(148,163,184,0.28)'
          };background:${
            this.activeCategory === c.id ? 'rgba(14,116,144,0.35)' : 'rgba(15,23,42,0.55)'
          };color:${this.activeCategory === c.id ? '#f0fdfa' : '#94a3b8'};font-family:inherit;font-size:10px;font-weight:700;letter-spacing:0.08em;">
            ${c.label}
          </button>
        `
        ).join('')}
      </div>

      <!-- Split Body -->
      <div style="display:grid;grid-template-columns:minmax(240px,0.9fr) minmax(300px,1.35fr);flex:1;min-height:0;overflow:hidden;">
        <!-- Roster Column -->
        <div style="padding:12px 14px;overflow-y:auto;border-right:1px solid rgba(148,163,184,0.16);display:flex;flex-direction:column;gap:7px;">
          ${listHtml}
        </div>

        <!-- Specimen Dossier Column -->
        <div style="padding:14px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;">
          <div style="position:relative;height:210px;border-radius:12px;border:1px solid ${
            stage === 0 ? 'rgba(148,163,184,0.28)' : `${selected.accent}66`
          };background:radial-gradient(circle at 50% 42%, rgba(15,40,64,0.72), rgba(4,12,22,0.95));overflow:hidden;">
            <div data-el="codex-3d-mount" style="width:100%;height:100%;"></div>
            <div style="position:absolute;top:10px;left:12px;display:flex;gap:6px;align-items:center;pointer-events:none;">
              <span style="font-size:9px;padding:2px 7px;border-radius:999px;background:${fbSel.bg};border:1px solid ${fbSel.color}88;color:${fbSel.color};font-weight:700;">${fbSel.lbl}</span>
              <span style="font-size:9px;color:#94a3b8;">${selected.biome}</span>
            </div>
            <div style="position:absolute;bottom:8px;right:10px;font-size:9px;color:#64748b;pointer-events:none;">
              ${isPad ? 'RIGHT STICK TO ROTATE 3D SPECIMEN' : 'DRAG TO ROTATE 3D SPECIMEN'}
            </div>
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;">
              <h2 style="margin:0;font-size:18px;color:${stage === 0 ? '#64748b' : '#f0fdfa'};">
                ${stage === 0 ? '??? CLASSIFIED SPECIMEN' : selected.name}
              </h2>
              <span style="font-size:10px;color:#94a3b8;">
                ${selected.faction === 'ally' ? 'SQUAD UNIT' : `Encounters: ${rec.encounters || 0} · Defeats: ${rec.defeats || 0}`}
              </span>
            </div>
            <div style="font-size:11px;color:${stage === 0 ? '#475569' : selected.accent};margin-top:2px;">
              ${stage === 0 ? 'Encounter this organism in the Tri-Biome Basin to decrypt.' : selected.subtitle}
            </div>
          </div>

          ${
            stage >= CODEX_STAGES.ENCOUNTERED
              ? `
            <div style="padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.18);background:rgba(15,23,42,0.52);font-size:11px;line-height:1.5;color:#cbd5e1;">
              ${selected.lore}
            </div>
            <div style="padding:10px 12px;border-radius:10px;border:1px solid rgba(94,234,212,0.3);background:rgba(8,34,42,0.5);font-size:11px;line-height:1.45;color:#99f6e4;">
              <strong style="color:#5eead4;letter-spacing:0.08em;">TACTICAL COUNTER:</strong> ${formatTacticsForDevice(selected.tactics, this.activeDevice)}
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;">
              ${statRowsHtml}
            </div>
            ${
              stage >= CODEX_STAGES.MASTERED
                ? `<div style="font-size:10px;color:#fde047;"><strong>REWARDS / UPGRADES:</strong> ${selected.drops}</div>`
                : ''
            }
          `
              : `
            <div style="padding:14px;border-radius:10px;border:1px dashed rgba(148,163,184,0.3);background:rgba(15,23,42,0.4);font-size:11px;line-height:1.55;color:#94a3b8;">
              Approach this organism in <strong>${selected.biome}</strong> to record an Encounter entry, or defeat it to unlock complete stats and illuminated 3D inspection.
            </div>
          `
          }
        </div>
      </div>
    `;

    this.card.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.card.querySelectorAll('[data-hub-switch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dest = btn.dataset.hubSwitch;
        if (dest !== 'codex') this.callbacks.onSwitchHub?.(dest);
      });
    });
    this.card.querySelector('[data-action="toggle-reveal"]')?.addEventListener('click', () => {
      this.callbacks.onToggleRevealAll?.();
    });
    this.card.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCategory = btn.dataset.cat;
        this._render();
      });
    });
    this.card.querySelectorAll('[data-entry]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedId = btn.dataset.entry;
        this._render();
      });
    });

    this._mountPreviewCanvas();
  }

  dispose() {
    this._stopPreviewLoop();
    this._previewRenderer?.dispose();
    this._previewRenderer = null;
    this.root?.remove();
  }
}

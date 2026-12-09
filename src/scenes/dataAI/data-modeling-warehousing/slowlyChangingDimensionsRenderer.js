/**
 * Bespoke 3D Topic Renderer: Slowly Changing Dimensions (SCD 1–6)
 * (`data-modeling-warehousing/slowly-changing-dimensions`)
 *
 * 3D Temporal Timeline Ribbon showing stacked [valid_from, valid_to) dimension
 * crystal slabs, Type 4 floating Mini-Dimension, Type 6 live current conduit,
 * and historical fact order orbs dropping emerald (PIT) vs crimson (leaked) rays.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

const TIER_COLORS = {
  Basic: 0x38bdf8,
  Pro: 0xa78bfa,
  Enterprise: 0x34d399,
};

export function createScdRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { factOrbs: [], miniMesh: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'join' };
    const phase = step.visualPhase || 'join';
    const events = sim.events || [];
    const versions = sim.versions || [];
    const factOrbs = [];

    // Temporal X-Axis Base Track
    const trackW = Math.max(3.6, events.length * 1.15);
    const track = new THREE.Mesh(
      new THREE.BoxGeometry(trackW, 0.08, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.16,
        roughness: 0.4,
      })
    );
    track.position.set(0, -0.95, 0);
    dynamicGroup.add(track);

    const xForT = (t) => ((t - 1) - (events.length - 1) / 2) * 1.08;

    // Render Version Slabs along the timeline
    versions.forEach((v, idx) => {
      const spanEnd = Math.min(events.length + 0.5, v.validTo >= 9999 ? events.length + 0.35 : v.validTo);
      const x0 = xForT(v.validFrom) - 0.38;
      const x1 = xForT(spanEnd) - 0.12;
      const w = Math.max(0.74, x1 - x0);
      const y = -0.58 + (versions.length > 1 ? idx * 0.28 : 0.15);
      const col = v.overwritten ? 0xfb7185 : TIER_COLORS[v.tier] || 0x38bdf8;

      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.22, 0.52),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: v.isCurrent ? 0.65 : 0.34,
          roughness: 0.28,
        })
      );
      slab.position.set((x0 + x1) * 0.5, y, 0);
      dynamicGroup.add(slab);

      const lblText =
        sim.scdType === 2 && v.prevTier
          ? `curr:${v.tier} / prev:${v.prevTier}`
          : sim.scdType === 4
            ? `SK${v.sk}: ${v.tier} | as-is:${v.currentTier}`
            : `SK${v.sk}: ${v.tier} [${v.validFrom}..${v.validTo >= 9999 ? '∞' : v.validTo})`;

      const vLbl = createSubBloomLabelSprite(lblText, {
        accent: v.overwritten ? '#fb7185' : '#e2e8f0',
        scale: 0.44,
        maxWidth: 260,
      });
      vLbl.position.set((x0 + x1) * 0.5, y + 0.22, 0.42);
      dynamicGroup.add(vLbl);
    });

    // Type 4 Mini-Dimension Floating Prism
    let miniMesh = null;
    if (sim.scdType === 3) {
      miniMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 0.68,
          roughness: 0.25,
        })
      );
      miniMesh.position.set(trackW * 0.5 + 0.65, 0.15, 0);
      dynamicGroup.add(miniMesh);
      const mLbl = createSubBloomLabelSprite('Mini-Dim (Type 4)', {
        subtext: `${sim.storageOverheadX}x Compact`,
        accent: '#34d399',
        scale: 0.52,
        maxWidth: 210,
      });
      mLbl.position.set(trackW * 0.5 + 0.65, 0.74, 0);
      dynamicGroup.add(mLbl);
    }

    // Fact Order Orbs floating above the timeline dropping join beams
    const latestVersion = versions[versions.length - 1];
    events.forEach((ev, idx) => {
      const fx = xForT(ev.t);
      const fy = 1.05;
      const matched =
        sim.pitJoinEnabled === 1 && (sim.scdType === 1 || sim.scdType === 3 || sim.scdType === 4)
          ? versions[Math.min(idx, versions.length - 1)]
          : latestVersion;
      const isLeaked = matched.tier !== ev.tier;

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 16, 16),
        new THREE.MeshStandardMaterial({
          color: isLeaked ? 0xfb7185 : 0xfbbf24,
          emissive: isLeaked ? 0xf43f5e : 0xf59e0b,
          emissiveIntensity: phase === 'join' || phase === 'emit' ? 0.85 : 0.45,
        })
      );
      orb.position.set(fx, fy, 0);
      dynamicGroup.add(orb);
      factOrbs.push({ orb, baseY: fy, idx });

      // Join ray from fact order down to its resolved dimension row
      const targetIdx = versions.indexOf(matched);
      const ty = -0.58 + (versions.length > 1 ? targetIdx * 0.28 : 0.15);
      const tx = versions.length > 1 ? xForT(matched.validFrom) : 0;
      const rayGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(fx, fy - 0.16, 0),
        new THREE.Vector3(tx, ty + 0.12, 0),
      ]);
      const ray = new THREE.Line(
        rayGeo,
        new THREE.LineBasicMaterial({
          color: isLeaked ? 0xfb7185 : 0x34d399,
          transparent: true,
          opacity: 0.88,
        })
      );
      dynamicGroup.add(ray);
    });

    const header = createSubBloomLabelSprite(`${sim.scdName}`, {
      subtext:
        sim.leakedFacts > 0
          ? `⚠ ${sim.leakedFacts} Fact(s) Leaked · PIT ${sim.pitAccuracyPct}%`
          : `100% Point-in-Time Accurate · Storage ${sim.storageOverheadX}x`,
      accent: sim.leakedFacts > 0 ? '#fb7185' : '#34d399',
      scale: 0.9,
      maxWidth: 440,
    });
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { factOrbs, miniMesh };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      state.factOrbs.forEach((f) => {
        f.orb.position.y = f.baseY + Math.sin(elapsed * 2.2 + f.idx) * 0.05;
      });
      if (state.miniMesh) {
        state.miniMesh.rotation.y = elapsed * 0.9;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}

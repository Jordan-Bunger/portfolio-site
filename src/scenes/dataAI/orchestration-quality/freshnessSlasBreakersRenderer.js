/**
 * Bespoke 3D Topic Renderer: Freshness SLAs & Circuit Breakers
 * (`orchestration-quality/freshness-slas-breakers`)
 *
 * 3D Telemetry Gauge Pillars (Null Rate, Row Drop, Freshness Lag) against a
 * translucent SLA threshold plane + physical pivoting High-Voltage Circuit
 * Breaker arm diverting traffic onto a golden Last-Known-Good Snapshot Bypass!
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createFreshnessBreakersRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { mlNode: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    // Left: 3 Telemetry Gauge Pillars (Nulls, Volume Drop, Freshness Lag)
    const gauges = [
      { x: -2.45, frac: sim.nullRatePct / 25, bad: sim.nullAnomaly, lbl: `Null ${sim.nullRatePct}%` },
      { x: -1.85, frac: sim.rowDropPct / 60, bad: sim.volumeAnomaly, lbl: `Drop ${sim.rowDropPct}%` },
      { x: -1.25, frac: sim.delayMins / 90, bad: sim.freshnessBreached, lbl: `Lag ${sim.delayMins}m` },
    ];

    gauges.forEach((g) => {
      const h = Math.max(0.18, g.frac * 1.75);
      const col = g.bad ? 0xfb7185 : 0x34d399;
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, h, 0.36),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: g.bad ? 0.78 : 0.4 })
      );
      bar.position.set(g.x, -0.9 + h * 0.5, 0);
      dynamicGroup.add(bar);

      const lbl = createSubBloomLabelSprite(g.lbl, { accent: g.bad ? '#fb7185' : '#94a3b8', scale: 0.36, maxWidth: 130 });
      lbl.position.set(g.x, -1.22, 0.25);
      dynamicGroup.add(lbl);
    });

    // Translucent Cyan Threshold Plane across the 3 gauges
    const threshLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-2.75, -0.35, 0.24),
        new THREE.Vector3(-0.95, -0.35, 0.24),
      ]),
      new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9 })
    );
    dynamicGroup.add(threshLine);

    // Center: Physical High-Voltage Circuit Breaker Arm (pivots open when tripped!)
    const armCol = sim.breakerTripped ? 0xfbbf24 : sim.mlPoisoned ? 0xfb7185 : 0x34d399;
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.14, 0.18),
      new THREE.MeshStandardMaterial({ color: armCol, emissive: armCol, emissiveIntensity: 0.75 })
    );
    arm.position.set(0.2, sim.breakerTripped ? 0.28 : 0, 0);
    arm.rotation.z = sim.breakerTripped ? 0.65 : 0;
    dynamicGroup.add(arm);

    const bLbl = createSubBloomLabelSprite(sim.breakerTripped ? 'BREAKER OPEN!' : 'Breaker Closed', {
      accent: `#${armCol.toString(16).padStart(6, '0')}`,
      scale: 0.46,
      maxWidth: 190,
    });
    bLbl.position.set(0.2, 0.9, 0);
    dynamicGroup.add(bLbl);

    // Golden Last-Known-Good Snapshot Fallback Bypass below the breaker
    const lkgCol = sim.breakerTripped && sim.fallbackSnapshotOn ? 0xfbbf24 : 0x475569;
    const lkg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.36, 16),
      new THREE.MeshStandardMaterial({
        color: lkgCol,
        emissive: lkgCol,
        emissiveIntensity: sim.breakerTripped && sim.fallbackSnapshotOn ? 0.78 : 0.15,
      })
    );
    lkg.position.set(0.75, -0.95, 0);
    dynamicGroup.add(lkg);

    const lkgLbl = createSubBloomLabelSprite('LKG Snapshot', {
      accent: sim.fallbackSnapshotOn ? '#fbbf24' : '#64748b',
      scale: 0.42,
      maxWidth: 160,
    });
    lkgLbl.position.set(0.75, -1.38, 0);
    dynamicGroup.add(lkgLbl);

    if (sim.breakerTripped && sim.fallbackSnapshotOn) {
      const bypass = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.LineCurve3(new THREE.Vector3(1.1, -0.92, 0), new THREE.Vector3(2.1, -0.15, 0)),
          4,
          0.045,
          8,
          false
        ),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.75 })
      );
      dynamicGroup.add(bypass);
    }

    // Right: ML Serving Endpoint Core
    const mlCol = sim.mlPoisoned ? 0xfb7185 : sim.servingOutage ? 0x64748b : 0x34d399;
    const mlNode = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.5, 1),
      new THREE.MeshStandardMaterial({
        color: mlCol,
        emissive: mlCol,
        emissiveIntensity: sim.mlPoisoned ? 0.92 : 0.52,
      })
    );
    mlNode.position.set(2.35, 0, 0);
    dynamicGroup.add(mlNode);

    const mlLbl = createSubBloomLabelSprite(sim.mlPoisoned ? '⚠ ML POISONED!' : `ML (${sim.servingStatus})`, {
      accent: sim.mlPoisoned ? '#fb7185' : sim.servingOutage ? '#94a3b8' : '#34d399',
      scale: 0.48,
      maxWidth: 230,
    });
    mlLbl.position.set(2.35, 0.82, 0);
    dynamicGroup.add(mlLbl);

    const header = createSubBloomLabelSprite(
      `Serving: ${sim.servingStatus} · Uptime ${sim.uptimePct}%`,
      {
        subtext: `Null ${sim.nullRatePct}% · Drop ${sim.rowDropPct}% · Lag ${sim.delayMins}m`,
        accent: !sim.mlPoisoned && !sim.servingOutage ? '#34d399' : '#fb7185',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { mlNode };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.mlNode) {
        state.mlNode.rotation.y = elapsed * 0.65;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
